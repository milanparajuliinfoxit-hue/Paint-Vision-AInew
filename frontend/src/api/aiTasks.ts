import { api } from "./client";
import type { AiTask, AiTaskType } from "./types";

export interface CreateAiTaskInput {
  taskType: AiTaskType;
  sourceRevisionId: number;
  instruction?: string;
  surfaceColors?: Record<string, number>;
  idempotencyKey?: string;
}

export const aiTasksApi = {
  create: (projectId: number, input: CreateAiTaskInput) =>
    api.post<{ taskId: string; status: string }>(`/projects/${projectId}/ai/tasks`, input),
  get: (projectId: number, taskId: string) => api.get<AiTask>(`/projects/${projectId}/ai/tasks/${taskId}`),
  listByProject: (projectId: number) => api.get<AiTask[]>(`/projects/${projectId}/ai/tasks`),
};
