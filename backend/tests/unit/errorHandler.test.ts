import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { errorHandler } from "../../src/middleware/errorHandler.js";
import { AppError } from "../../src/utils/AppError.js";
import { AiProviderError } from "../../src/ai/providers/provider.js";

function fakeRes() {
  const res: { statusCode?: number; body?: unknown; status: (code: number) => typeof res; json: (body: unknown) => typeof res } = {
    status(code: number) {
      res.statusCode = code;
      return res;
    },
    json(body: unknown) {
      res.body = body;
      return res;
    },
  };
  return res;
}

const fakeReq = { path: "/test" } as never;

describe("errorHandler", () => {
  it("maps AppError to its own status/code/message", () => {
    const res = fakeRes();
    errorHandler(AppError.notFound("Thing", 1), fakeReq, res as never, vi.fn());
    expect(res.statusCode).toBe(404);
    expect((res.body as { error: { code: string } }).error.code).toBe("NOT_FOUND");
  });

  it("maps AiProviderError to a 502 with the real message and retryable flag - never a generic 500", () => {
    const res = fakeRes();
    const err = new AiProviderError("Could not reach Ollama.", "ollama-unavailable", true);
    errorHandler(err, fakeReq, res as never, vi.fn());
    expect(res.statusCode).toBe(502);
    const body = res.body as { error: { code: string; message: string; retryable: boolean; details: { stage: string } } };
    expect(body.error.code).toBe("UPSTREAM_UNAVAILABLE");
    expect(body.error.message).toBe("Could not reach Ollama.");
    expect(body.error.retryable).toBe(true);
    expect(body.error.details.stage).toBe("ollama-unavailable");
  });

  it("maps ZodError to a 400 validation error", () => {
    const res = fakeRes();
    const schema = z.object({ text: z.string() });
    const result = schema.safeParse({ text: 123 });
    errorHandler(result.error!, fakeReq, res as never, vi.fn());
    expect(res.statusCode).toBe(400);
    expect((res.body as { error: { code: string } }).error.code).toBe("VALIDATION_ERROR");
  });

  it("falls back to a generic 500 only for truly unknown errors", () => {
    const res = fakeRes();
    errorHandler(new Error("boom"), fakeReq, res as never, vi.fn());
    expect(res.statusCode).toBe(500);
    expect((res.body as { error: { code: string } }).error.code).toBe("INTERNAL_ERROR");
  });
});
