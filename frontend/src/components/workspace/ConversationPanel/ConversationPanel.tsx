import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { aiTasksApi } from "../../../api/aiTasks";
import { ApiError } from "../../../api/client";
import type { AiTask, AiTaskType, Layer, Paint } from "../../../api/types";
import InstructionComposer from "./InstructionComposer";
import TaskHistory from "./TaskHistory";

interface ConversationPanelProps {
  projectId: number;
  sourceRevisionId: number;
  layers: Layer[];
  paints: Paint[];
  onResultReady: (revisionId: number) => void;
  onApplyParsedColors: (surfaceColors: Record<string, number>) => void;
}

const ACTIVE_STATUSES = new Set(["queued", "processing"]);

export default function ConversationPanel({
  projectId,
  sourceRevisionId,
  layers,
  paints,
  onResultReady,
  onApplyParsedColors,
}: ConversationPanelProps) {
  const queryClient = useQueryClient();
  const [submitError, setSubmitError] = useState<string | undefined>();
  const [parseError, setParseError] = useState<string | undefined>();
  const [unresolvedMentions, setUnresolvedMentions] = useState<string[]>([]);

  const tasksQuery = useQuery({
    queryKey: ["ai-tasks", projectId],
    queryFn: () => aiTasksApi.listByProject(projectId),
    refetchInterval: (query) => {
      const tasks = query.state.data as AiTask[] | undefined;
      return tasks?.some((t) => ACTIVE_STATUSES.has(t.status)) ? 1500 : false;
    },
  });

  /**
   * Auto-select the latest AI result as soon as it's ready, instead of
   * requiring the dealer to notice and click "View result" themselves.
   * Previously nothing watched this already-polling query for a task
   * flipping to "succeeded" - the revisions list only ever refetched, and
   * the canvas only ever switched to the new revision, from that manual
   * click (handleViewResult below). seenSucceededTaskIds prevents this from
   * re-firing (and yanking the view back) if the dealer has since selected
   * a different, older revision on purpose.
   */
  const seenSucceededTaskIds = useRef<Set<string>>(new Set());
  useEffect(() => {
    const tasks = tasksQuery.data;
    if (!tasks) return;
    for (const task of tasks) {
      if (task.status !== "succeeded" || !task.result_revision_id) continue;
      if (seenSucceededTaskIds.current.has(task.id)) continue;
      seenSucceededTaskIds.current.add(task.id);
      onResultReady(task.result_revision_id);
      queryClient.invalidateQueries({ queryKey: ["revisions", projectId] });
    }
  }, [tasksQuery.data, onResultReady, queryClient, projectId]);

  const createTask = useMutation({
    mutationFn: (input: { taskType: AiTaskType; instruction: string; surfaceColors: Record<string, number> }) =>
      aiTasksApi.create(projectId, {
        taskType: input.taskType,
        sourceRevisionId,
        instruction: input.instruction || undefined,
        surfaceColors: Object.keys(input.surfaceColors).length > 0 ? input.surfaceColors : undefined,
      }),
    onSuccess: () => {
      setSubmitError(undefined);
      queryClient.invalidateQueries({ queryKey: ["ai-tasks", projectId] });
    },
    onError: (err) => {
      setSubmitError(err instanceof ApiError ? err.message : "Failed to submit AI task.");
    },
  });

  function handleViewResult(task: AiTask) {
    if (task.result_revision_id) {
      onResultReady(task.result_revision_id);
      queryClient.invalidateQueries({ queryKey: ["revisions", projectId] });
    }
  }

  function handleRetry(task: AiTask) {
    createTask.mutate({
      taskType: task.task_type,
      instruction: task.instruction ?? "",
      surfaceColors: {},
    });
  }

  const parseIntent = useMutation({
    mutationFn: (text: string) => aiTasksApi.parseIntent(projectId, text),
    onSuccess: (result) => {
      setParseError(undefined);
      setUnresolvedMentions(result.unresolvedMentions);
      if (Object.keys(result.surfaceColors).length > 0) {
        onApplyParsedColors(result.surfaceColors);
      }
    },
    onError: (err) => {
      setUnresolvedMentions([]);
      setParseError(
        err instanceof ApiError
          ? err.message
          : "Could not parse this text locally. Is Ollama running with the configured Kimi K2 model?"
      );
    },
  });

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100%" }}>
      <div className="scroll-y" style={{ flex: 1, padding: 14 }}>
        <TaskHistory tasks={tasksQuery.data ?? []} onViewResult={handleViewResult} onRetry={handleRetry} />
      </div>
      <div style={{ padding: 14, borderTop: "1px solid var(--color-border)" }}>
        <InstructionComposer
          layers={layers}
          paints={paints}
          isSubmitting={createTask.isPending}
          errorMessage={submitError}
          onSubmit={(input) => createTask.mutate(input)}
          onParseIntent={(text) => parseIntent.mutate(text)}
          isParsing={parseIntent.isPending}
          parseError={parseError}
          unresolvedMentions={unresolvedMentions}
        />
      </div>
    </div>
  );
}
