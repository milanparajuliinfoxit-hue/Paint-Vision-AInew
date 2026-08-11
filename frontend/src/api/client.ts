const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? "http://localhost:4000/api";
const FILES_BASE_URL = API_BASE_URL.replace(/\/api\/?$/, "");

export class ApiError extends Error {
  status: number;
  code: string;
  retryable: boolean;

  constructor(status: number, code: string, message: string, retryable: boolean = false) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.retryable = retryable;
  }
}

async function handleResponse<T>(res: Response): Promise<T> {
  if (res.status === 204) return undefined as T;

  const isJson = res.headers.get("content-type")?.includes("application/json");
  const body = isJson ? await res.json() : undefined;

  if (!res.ok) {
    const message = body?.error?.message ?? `Request failed with status ${res.status}`;
    throw new ApiError(res.status, body?.error?.code ?? "UNKNOWN_ERROR", message, body?.error?.retryable ?? false);
  }

  return (body?.data ?? body) as T;
}

export const api = {
  get<T>(path: string): Promise<T> {
    return fetch(`${API_BASE_URL}${path}`).then((r) => handleResponse<T>(r));
  },

  post<T>(path: string, body?: unknown): Promise<T> {
    return fetch(`${API_BASE_URL}${path}`, {
      method: "POST",
      headers: body !== undefined ? { "Content-Type": "application/json" } : undefined,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    }).then((r) => handleResponse<T>(r));
  },

  patch<T>(path: string, body?: unknown): Promise<T> {
    return fetch(`${API_BASE_URL}${path}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body ?? {}),
    }).then((r) => handleResponse<T>(r));
  },

  delete<T>(path: string, body?: unknown): Promise<T> {
    return fetch(`${API_BASE_URL}${path}`, {
      method: "DELETE",
      headers: body !== undefined ? { "Content-Type": "application/json" } : undefined,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    }).then((r) => handleResponse<T>(r));
  },

  upload<T>(path: string, fieldName: string, file: Blob, filename: string): Promise<T> {
    const form = new FormData();
    form.append(fieldName, file, filename);
    return fetch(`${API_BASE_URL}${path}`, { method: "POST", body: form }).then((r) => handleResponse<T>(r));
  },

  async postForBlob(path: string, body: unknown): Promise<Blob> {
    const res = await fetch(`${API_BASE_URL}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      const errBody = await res.json().catch(() => null);
      throw new ApiError(res.status, errBody?.error?.code ?? "UNKNOWN_ERROR", errBody?.error?.message ?? "Export failed");
    }
    return res.blob();
  },
};

/** Resolves a backend-relative storage path (e.g. "projects/1/originals/x.png") to a loadable URL. */
export function fileUrl(relativePath: string | null | undefined): string | undefined {
  if (!relativePath) return undefined;
  return `${FILES_BASE_URL}/files/${relativePath}`;
}
