import { afterEach, describe, expect, it, vi } from "vitest";
import { createOllamaClient } from "../../src/ai/providers/local/ollamaClient.js";
import { AiProviderError } from "../../src/ai/providers/provider.js";

/**
 * Mocks only the HTTP boundary (global fetch) - the same seam the real
 * Ollama HTTP call sits behind, mirroring the Gemini SDK-boundary contract
 * tests (Section 45).
 */
function mockFetchOnce(response: Partial<Response> & { json?: () => Promise<unknown> }) {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue({
      ok: response.ok ?? true,
      status: response.status ?? 200,
      json: response.json ?? (async () => ({})),
    })
  );
}

describe("ollamaClient.generate", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("returns the response text on success", async () => {
    mockFetchOnce({ ok: true, status: 200, json: async () => ({ model: "llava", response: "hello", done: true }) });
    const client = createOllamaClient("http://127.0.0.1:11434");
    const result = await client.generate({ model: "llava", prompt: "hi" });
    expect(result.response).toBe("hello");
  });

  it("fails explicitly with a non-retryable error when the model is missing (404)", async () => {
    mockFetchOnce({ ok: false, status: 404 });
    const client = createOllamaClient("http://127.0.0.1:11434");
    await expect(client.generate({ model: "missing-model", prompt: "hi" })).rejects.toMatchObject({
      stage: "ollama-model-not-found",
      retryable: false,
    });
  });

  it("maps 429 to a retryable rate-limit failure", async () => {
    mockFetchOnce({ ok: false, status: 429 });
    const client = createOllamaClient("http://127.0.0.1:11434");
    await expect(client.generate({ model: "llava", prompt: "hi" })).rejects.toMatchObject({
      stage: "ollama-rate-limited",
      retryable: true,
    });
  });

  it("maps a 500 to a retryable server error", async () => {
    mockFetchOnce({ ok: false, status: 500 });
    const client = createOllamaClient("http://127.0.0.1:11434");
    await expect(client.generate({ model: "llava", prompt: "hi" })).rejects.toMatchObject({
      stage: "ollama-error",
      retryable: true,
    });
  });

  it("fails explicitly when the connection itself fails (Ollama not running)", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockRejectedValue(new Error("ECONNREFUSED"))
    );
    const client = createOllamaClient("http://127.0.0.1:11434");
    await expect(client.generate({ model: "llava", prompt: "hi" })).rejects.toMatchObject({
      stage: "ollama-unavailable",
      retryable: true,
    });
  });

  it("fails explicitly on a non-JSON response body", async () => {
    mockFetchOnce({
      ok: true,
      status: 200,
      json: async () => {
        throw new Error("not json");
      },
    });
    const client = createOllamaClient("http://127.0.0.1:11434");
    await expect(client.generate({ model: "llava", prompt: "hi" })).rejects.toMatchObject({
      stage: "ollama-malformed-response",
    });
  });

  it("fails explicitly when the 'response' field is missing", async () => {
    mockFetchOnce({ ok: true, status: 200, json: async () => ({ model: "llava", done: true }) });
    const client = createOllamaClient("http://127.0.0.1:11434");
    await expect(client.generate({ model: "llava", prompt: "hi" })).rejects.toBeInstanceOf(AiProviderError);
  });
});
