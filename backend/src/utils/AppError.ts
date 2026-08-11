export type ErrorCode =
  | "VALIDATION_ERROR"
  | "NOT_FOUND"
  | "CONFLICT"
  | "RATE_LIMITED"
  | "UPSTREAM_UNAVAILABLE"
  | "UPSTREAM_INVALID_RESPONSE"
  | "INTERNAL_ERROR";

/**
 * Application-level error carrying an HTTP status and a stable machine-readable
 * code, so the frontend can render useful failure UI (Section 47) instead of a
 * generic "something went wrong".
 */
export class AppError extends Error {
  readonly status: number;
  readonly code: ErrorCode;
  readonly details?: unknown;
  readonly retryable: boolean;

  constructor(
    status: number,
    code: ErrorCode,
    message: string,
    options?: { details?: unknown; retryable?: boolean }
  ) {
    super(message);
    this.name = "AppError";
    this.status = status;
    this.code = code;
    this.details = options?.details;
    this.retryable = options?.retryable ?? false;
  }

  static notFound(resource: string, id?: string | number): AppError {
    return new AppError(
      404,
      "NOT_FOUND",
      id === undefined ? `${resource} not found` : `${resource} ${id} not found`
    );
  }

  static validation(message: string, details?: unknown): AppError {
    return new AppError(400, "VALIDATION_ERROR", message, { details });
  }

  static conflict(message: string): AppError {
    return new AppError(409, "CONFLICT", message);
  }

  static rateLimited(message: string): AppError {
    return new AppError(429, "RATE_LIMITED", message, { retryable: true });
  }
}
