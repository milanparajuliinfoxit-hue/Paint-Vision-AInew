import { api } from "./client";
import type { HistoryEntry } from "./types";

export const historyApi = {
  listByProject: (projectId: number) => api.get<HistoryEntry[]>(`/projects/${projectId}/history`),
};
