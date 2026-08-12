import { api } from "./client";
import type { Paint } from "./types";

export const paintsApi = {
  list: (productLine?: string) => api.get<Paint[]>(`/paints${productLine ? `?productLine=${productLine}` : ""}`),
  search: (term: string) => api.get<Paint[]>(`/paints/search?q=${encodeURIComponent(term)}`),
  get: (id: number) => api.get<Paint>(`/paints/${id}`),
};
