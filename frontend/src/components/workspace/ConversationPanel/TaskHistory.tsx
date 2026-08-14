import type { AiTask } from "../../../api/types";

const STATUS_LABEL: Record<string, string> = {
  queued: "Queued",
  processing: "Processing",
  succeeded: "Done",
  failed: "Failed",
  canceled: "Canceled",
};

const TASK_TYPE_LABEL: Record<string, string> = {
  understand: "Understand the house",
  prepare: "Prepare / clean image",
  "remove-objects": "Remove objects",
  "visualize-paint": "Visualize paint",
  "change-color": "Change color",
  restore: "Restore revision",
};

interface TaskHistoryProps {
  tasks: AiTask[];
  onViewResult: (task: AiTask) => void;
  onRetry: (task: AiTask) => void;
}

export default function TaskHistory({ tasks, onViewResult, onRetry }: TaskHistoryProps) {
  if (tasks.length === 0) {
    return (
      <p className="text-muted" style={{ fontSize: 13 }}>
        Pick a surface in the Surfaces tab, assign it a catalog color, then generate a visualization — background
        cleanup and photo enhancement happen automatically. Notes are optional.
      </p>
    );
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      {[...tasks].reverse().map((task) => (
        <div key={task.id} className="panel" style={{ padding: 10 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 4 }}>
            <span style={{ fontWeight: 600, fontSize: 13 }}>{TASK_TYPE_LABEL[task.task_type] ?? task.task_type}</span>
            <span className={`badge badge-${task.status}`}>{STATUS_LABEL[task.status] ?? task.status}</span>
          </div>
          {task.instruction ? (
            <p style={{ margin: "0 0 8px", fontSize: 12 }} className="text-muted">
              "{task.instruction}"
            </p>
          ) : null}

          {task.status === "failed" && (
            <div>
              <p className="error-banner" style={{ marginBottom: 8 }}>
                {task.error_message ?? "This task failed."}
              </p>
              <div style={{ display: "flex", gap: 6 }}>
                {task.retryable ? (
                  <button className="btn btn-sm" onClick={() => onRetry(task)}>
                    Retry
                  </button>
                ) : null}
              </div>
            </div>
          )}

          {task.status === "succeeded" && task.result_revision_id ? (
            <button className="btn btn-sm btn-primary" onClick={() => onViewResult(task)}>
              View result
            </button>
          ) : null}
        </div>
      ))}
    </div>
  );
}
