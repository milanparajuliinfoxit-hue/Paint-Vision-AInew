import type { NextFunction, Request, Response } from "express";
import { ZodError } from "zod";
import { AppError } from "../utils/AppError.js";
import { AiProviderError } from "../ai/providers/provider.js";
import { logger } from "../utils/logger.js";

export function notFoundHandler(req: Request, res: Response) {
  res.status(404).json({
    error: { code: "NOT_FOUND", message: `Route not found: ${req.method} ${req.path}` },
  });
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function errorHandler(
  err: unknown,
  req: Request,
  res: Response,
  _next: NextFunction
) {
  if (err instanceof AppError) {
    if (err.status >= 500) {
      logger.error({ err, path: req.path }, "request failed");
    } else {
      logger.warn(
        { code: err.code, path: req.path, message: err.message },
        "request rejected"
      );
    }
    res.status(err.status).json({
      error: {
        code: err.code,
        message: err.message,
        retryable: err.retryable,
        details: err.details,
      },
    });
    return;
  }

  if (err instanceof AiProviderError) {
    // Reachable from any route that calls an AiProvider synchronously (today:
    // the intent-parse route). The async AI task worker never lets this reach
    // here - it catches AiProviderError itself and records it on the task
    // (failure_stage/error_message/retryable), per Section 47.
    logger.warn({ stage: err.stage, path: req.path, retryable: err.retryable }, "AI provider request failed");
    res.status(502).json({
      error: {
        code: "UPSTREAM_UNAVAILABLE",
        message: err.message,
        retryable: err.retryable,
        details: { stage: err.stage },
      },
    });
    return;
  }

  if (err instanceof ZodError) {
    res.status(400).json({
      error: {
        code: "VALIDATION_ERROR",
        message: "Request failed validation",
        details: err.flatten(),
      },
    });
    return;
  }

  logger.error({ err, path: req.path }, "unhandled error");
  res.status(500).json({
    error: { code: "INTERNAL_ERROR", message: "An unexpected error occurred" },
  });
}
