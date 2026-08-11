import { api } from "./client";
import type { Revision } from "./types";

export const revisionsApi = {
  listByProject: (projectId: number) => api.get<Revision[]>(`/projects/${projectId}/revisions`),
  get: (projectId: number, revisionId: number) =>
    api.get<Revision & { surfaceColors: Record<string, number> }>(`/projects/${projectId}/revisions/${revisionId}`),
};
