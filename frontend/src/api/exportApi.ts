import { api } from "./client";

export const exportApi = {
  exportRevision: (projectId: number, revisionId: number, format: "png" | "jpg") =>
    api.postForBlob(`/projects/${projectId}/export`, { revisionId, format }),
};
