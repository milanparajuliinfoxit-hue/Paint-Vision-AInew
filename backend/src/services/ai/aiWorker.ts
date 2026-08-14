import { logger } from "../../utils/logger.js";
import type { AiTasksRepository } from "../../repositories/aiTasksRepository.js";
import type { RevisionsRepository } from "../../repositories/revisionsRepository.js";
import type { AssetsRepository } from "../../repositories/assetsRepository.js";
import type { StorageService } from "../../storage/storageService.js";
import type { CatalogService } from "../catalog/catalogService.js";
import type { AiProvider } from "../../ai/providers/provider.js";
import { AiProviderError } from "../../ai/providers/provider.js";
import { buildVisualizationPrompt } from "../../ai/prompts/buildVisualizationPrompt.js";
import type { AiTaskType } from "../../ai/taskTypes.js";

export interface AiWorkerDeps {
  aiTasks: AiTasksRepository;
  revisions: RevisionsRepository;
  assets: AssetsRepository;
  storage: StorageService;
  catalog: CatalogService;
  provider: AiProvider;
}

const VISUALIZATION_TASK_TYPES = new Set<AiTaskType>([
  "prepare",
  "remove-objects",
  "visualize-paint",
  "change-color",
]);

/**
 * Processes exactly one queued AI task, if one is available. Returns true if
 * a task was processed (queued or not), so the caller can decide whether to
 * poll again immediately or wait.
 */
export async function processNextAiTask(deps: AiWorkerDeps): Promise<boolean> {
  const task = await deps.aiTasks.claimNextQueued();
  if (!task) return false;

  const log = logger.child({ taskId: task.id, projectId: task.project_id, taskType: task.task_type });
  const startedAt = Date.now();
  log.info("ai task started");

  try {
    const sourceRevision = await deps.revisions.findById(task.source_revision_id);
    if (!sourceRevision) {
      throw new AiProviderError("Source revision no longer exists.", "source-revision-missing", false);
    }

    const asset = await deps.assets.findById(sourceRevision.asset_id);
    if (!asset) {
      throw new AiProviderError("Source asset no longer exists.", "source-asset-missing", false);
    }

    const sourcePath = sourceRevision.result_path ?? asset.original_path;
    const imageBytes = await deps.storage.read(sourcePath);
    const mimeType = asset.mime_type;

    if (task.task_type === "understand") {
      const result = await deps.provider.understandImage({ imageBytes, mimeType });

      const revision = await deps.revisions.create({
        project_id: task.project_id,
        asset_id: asset.id,
        parent_revision_id: sourceRevision.id,
        task_type: "understand",
        source_path: sourcePath,
        result_path: sourcePath,
        user_instruction: task.instruction,
        prompt_metadata: { summary: result.summary },
        detected_surfaces: result.surfaces,
        status: "succeeded",
        provider: deps.provider.name,
        model: "vision",
        label: "AI understanding",
      });

      await deps.aiTasks.markSucceeded(task.id, revision.id, deps.provider.name, "vision");
      log.info({ durationMs: Date.now() - startedAt }, "ai task succeeded");
      return true;
    }

    if (VISUALIZATION_TASK_TYPES.has(task.task_type as AiTaskType)) {
      const resolvedColors = task.surface_colors
        ? await deps.catalog.resolveSurfaceColors(task.surface_colors)
        : [];
      const resolvedColorInputs = resolvedColors.map((c) => ({ surfaceKey: c.surfaceKey, paint: c.paint }));

      const prompt = buildVisualizationPrompt({
        taskType: task.task_type as AiTaskType,
        userIntent: task.instruction ?? undefined,
        resolvedColors: resolvedColorInputs,
        detectedSurfaces: (sourceRevision.detected_surfaces as Array<{ key: string; label: string; confidence: number }>) ?? undefined,
      });

      const generated = await deps.provider.generateVisualization({
        imageBytes,
        mimeType,
        promptText: prompt.text,
        taskType: task.task_type as AiTaskType,
        resolvedColors: resolvedColorInputs,
      });

      const extension = generated.mimeType.split("/")[1] ?? "png";
      const resultPath = await deps.storage.save(
        `projects/${task.project_id}/generated`,
        generated.imageBytes,
        extension
      );

      const revision = await deps.revisions.create({
        project_id: task.project_id,
        asset_id: asset.id,
        parent_revision_id: sourceRevision.id,
        task_type: task.task_type,
        source_path: sourcePath,
        result_path: resultPath,
        user_instruction: task.instruction,
        prompt_metadata: { ...prompt.metadata, promptText: prompt.text },
        status: "succeeded",
        provider: deps.provider.name,
        model: "image",
        label: describeTask(task.task_type as AiTaskType),
      });

      if (task.surface_colors) {
        await deps.revisions.saveSurfaceColors(revision.id, task.surface_colors);
      }

      await deps.aiTasks.markSucceeded(task.id, revision.id, deps.provider.name, "image");
      log.info({ durationMs: Date.now() - startedAt }, "ai task succeeded");
      return true;
    }

    throw new AiProviderError(`Unsupported task type for processing: ${task.task_type}`, "unsupported-task-type", false);
  } catch (err) {
    const providerError =
      err instanceof AiProviderError
        ? err
        : new AiProviderError(err instanceof Error ? err.message : String(err), "unexpected-error", false);

    await deps.aiTasks.markFailed(task.id, providerError.stage, providerError.message, providerError.retryable);
    log.warn(
      { stage: providerError.stage, retryable: providerError.retryable, durationMs: Date.now() - startedAt },
      "ai task failed"
    );
    return true;
  }
}

function describeTask(taskType: AiTaskType): string {
  switch (taskType) {
    case "visualize-paint":
      return "Paint visualization";
    case "change-color":
      return "Color change";
    case "remove-objects":
      return "Object removal";
    case "prepare":
      return "Prepared house image";
    default:
      return taskType;
  }
}

/** Simple in-process polling loop; swap for a real queue consumer under load (Section 34). */
export function startAiWorkerLoop(deps: AiWorkerDeps, pollIntervalMs: number): () => void {
  let stopped = false;

  async function loop() {
    while (!stopped) {
      let processed = false;
      try {
        processed = await processNextAiTask(deps);
      } catch (err) {
        logger.error({ err }, "ai worker loop error");
      }
      await new Promise((resolve) => setTimeout(resolve, processed ? 50 : pollIntervalMs));
    }
  }

  loop();
  return () => {
    stopped = true;
  };
}
