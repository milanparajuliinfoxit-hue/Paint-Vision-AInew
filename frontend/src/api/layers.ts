import { api } from "./client";
import type { Layer } from "./types";

export const layersApi = {
  listByProject: (projectId: number) => api.get<Layer[]>(`/projects/${projectId}/layers`),

  create: (
    projectId: number,
    input: { revision_id: number; surface_key: string; paint_id: number | null; mask_path?: string | null }
  ) => api.post<Layer>(`/projects/${projectId}/layers`, input),

  recolor: (projectId: number, layerId: number, paintId: number) =>
    api.patch<Layer>(`/projects/${projectId}/layers/${layerId}`, { projectId, paint_id: paintId }),

  setVisibility: (projectId: number, layerId: number, visible: boolean) =>
    api.patch<Layer>(`/projects/${projectId}/layers/${layerId}`, { projectId, visible }),

  setMask: (projectId: number, layerId: number, maskPath: string | null) =>
    api.patch<Layer>(`/projects/${projectId}/layers/${layerId}`, { projectId, mask_path: maskPath }),

  remove: (projectId: number, layerId: number) =>
    api.delete<void>(`/projects/${projectId}/layers/${layerId}`, { projectId }),

  uploadMask: (projectId: number, blob: Blob) =>
    api.upload<{ maskPath: string; url: string }>(`/projects/${projectId}/masks`, "mask", blob, "mask.png"),
};
