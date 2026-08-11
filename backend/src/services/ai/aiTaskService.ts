import { AppError } from "../../utils/AppError.js";
import { AI_TASK_TYPES, type AiTaskRequest } from "../../ai/taskTypes.js";
import type { AiTasksRepository } from "../../repositories/aiTasksRepository.js";
import type { RevisionsRepository } from "../../repositories/revisionsRepository.js";
import type { Env } from "../../config/env.js";
import type { CatalogService } from "../catalog/catalogService.js";

export class AiTaskService {
  constructor(
    private readonly env: Env,
    private readonly aiTasks: AiTasksRepository,
    private readonly revisions: RevisionsRepository,
    private readonly catalog: CatalogService
  ) {}

  /**
   * Validates and enqueues an AI task (Section 33-34). Generation itself
   * happens asynchronously in the worker - this only ever returns "queued"
   * or reuses an existing task for the same idempotency key, never a fake
   * completed state.
   */
  async enqueue(projectId: number, request: AiTaskRequest) {
    if (!AI_TASK_TYPES.includes(request.taskType)) {
      throw AppError.validation(`Unknown task type: ${request.taskType}`);
    }
    if ((request.instruction?.length ?? 0) > 800) {
      throw AppError.validation("Instruction is too long (maximum 800 characters).");
    }

    const sourceRevision = await this.revisions.findById(request.sourceRevisionId);
    if (!sourceRevision || sourceRevision.project_id !== projectId) {
      throw AppError.notFound("Source revision", request.sourceRevisionId);
    }

    if (request.surfaceColors && Object.keys(request.surfaceColors).length > 0) {
      // Throws AppError.validation if any paint_id does not exist - this is
      // the cost-protection + correctness gate before any Gemini call is queued.
      await this.catalog.resolveSurfaceColors(request.surfaceColors);
    } else if (request.taskType === "visualize-paint" || request.taskType === "change-color") {
      throw AppError.validation("At least one surface color selection is required for this task type.");
    }

    if (request.idempotencyKey) {
      const existing = await this.aiTasks.findExistingByIdempotencyKey(projectId, request.idempotencyKey);
      if (existing) return existing;
    }

    const recentCount = await this.aiTasks.countRecentByProject(projectId, 60);
    if (recentCount >= this.env.AI_TASK_RATE_LIMIT_PER_HOUR) {
      throw AppError.rateLimited(
        `This project has reached the AI task rate limit (${this.env.AI_TASK_RATE_LIMIT_PER_HOUR}/hour). Try again later.`
      );
    }

    return this.aiTasks.create({
      project_id: projectId,
      source_revision_id: request.sourceRevisionId,
      task_type: request.taskType,
      instruction: request.instruction ?? null,
      surface_colors: request.surfaceColors ?? null,
      idempotency_key: request.idempotencyKey ?? null,
    });
  }

  async getOrThrow(taskId: string) {
    const task = await this.aiTasks.findById(taskId);
    if (!task) throw AppError.notFound("AI task", taskId);
    return task;
  }

  listByProject(projectId: number) {
    return this.aiTasks.listByProject(projectId);
  }
}
