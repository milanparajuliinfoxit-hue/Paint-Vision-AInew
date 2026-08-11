import { api } from "./client";
import type { Asset, Project, Revision } from "./types";

export const projectsApi = {
  list: () => api.get<Project[]>("/projects"),
  get: (id: number) => api.get<Project>(`/projects/${id}`),
  create: (name: string) => api.post<Project>("/projects", { name }),
  update: (id: number, patch: Partial<Pick<Project, "name" | "status">>) =>
    api.patch<Project>(`/projects/${id}`, patch),
  remove: (id: number) => api.delete<void>(`/projects/${id}`),

  uploadAsset: (projectId: number, file: File) =>
    api.upload<{ asset: Asset; initialRevision: Revision }>(`/projects/${projectId}/assets`, "image", file, file.name),
  listAssets: (projectId: number) => api.get<Asset[]>(`/projects/${projectId}/assets`),
};
