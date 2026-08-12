/**
 * Finite AI task vocabulary (Section 16). The frontend never invents a task
 * type string - it picks from this list, and the backend rejects anything
 * else at the validation boundary.
 */
export const AI_TASK_TYPES = [
  "understand",
  "prepare",
  "remove-objects",
  "visualize-paint",
  "change-color",
  "restore",
] as const;

export type AiTaskType = (typeof AI_TASK_TYPES)[number];

export interface AiTaskRequest {
  taskType: AiTaskType;
  sourceRevisionId: number;
  instruction?: string;
  surfaceColors?: Record<string, number>;
  idempotencyKey?: string;
}
