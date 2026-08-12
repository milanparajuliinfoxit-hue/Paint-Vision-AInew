import { api } from "./client";
import type { AiTask, AiTaskType } from "./types";

export interface CreateAiTaskInput {
  taskType: AiTaskType;
  sourceRevisionId: number;
  instruction?: string;
  surfaceColors?: Record<string, number>;
  idempotencyKey?: string;
}

export interface ParsedIntent {
  taskType: "visualize-paint" | "change-color" | "prepare" | "remove-objects";
  surfaceColors: Record<string, number>;
  unresolvedMentions: string[];
}

export const aiTasksApi = {
  create: (projectId: number, input: CreateAiTaskInput) =>
    api.post<{ taskId: string; status: string }>(`/projects/${projectId}/ai/tasks`, input),
  get: (projectId: number, taskId: string) => api.get<AiTask>(`/projects/${projectId}/ai/tasks/${taskId}`),
  listByProject: (projectId: number) => api.get<AiTask[]>(`/projects/${projectId}/ai/tasks`),

  /** Kimi K2-powered free-text -> structured task parser (local provider only). */
  parseIntent: (projectId: number, text: string) =>
    api.post<ParsedIntent>(`/projects/${projectId}/ai/parse-intent`, { text }),
};
