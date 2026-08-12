import { AiProviderError } from "../provider.js";

/**
 * Thin fetch wrapper around Ollama's real HTTP API
 * (https://github.com/ollama/ollama/blob/main/docs/api.md). This is the only
 * file allowed to know Ollama's request/response shape - everything else in
 * ai/providers/local/** talks to the small functions exported here, mirroring
 * how ai/providers/gemini/geminiClient.ts isolates the Gemini SDK.
 */
export interface OllamaGenerateRequest {
  model: string;
  prompt: string;
  images?: string[];
  /** A JSON-Schema object to force structured output, or "json" for loose JSON mode. */
  format?: "json" | Record<string, unknown>;
  stream?: false;
  options?: { temperature?: number };
}

export interface OllamaGenerateResponse {
  model: string;
  response: string;
  done: boolean;
}

export function createOllamaClient(baseUrl: string) {
  return {
    async generate(request: OllamaGenerateRequest): Promise<OllamaGenerateResponse> {
      let res: Response;
      try {
        res = await fetch(`${baseUrl.replace(/\/$/, "")}/api/generate`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...request, stream: false }),
        });
      } catch (err) {
        throw new AiProviderError(
          `Could not reach Ollama at ${baseUrl}. Is it running? (${err instanceof Error ? err.message : String(err)})`,
          "ollama-unavailable",
          true
        );
      }

      if (res.status === 404) {
        throw new AiProviderError(
          `Ollama model "${request.model}" is not available. Pull it first: ollama pull ${request.model}`,
          "ollama-model-not-found",
          false
        );
      }
      if (res.status === 429) {
        throw new AiProviderError("Ollama is busy (rate/concurrency limited).", "ollama-rate-limited", true);
      }
      if (res.status >= 500) {
        throw new AiProviderError(`Ollama returned a server error (${res.status}).`, "ollama-error", true);
      }
      if (!res.ok) {
        throw new AiProviderError(`Ollama request failed with status ${res.status}.`, "ollama-error", false);
      }

      let body: unknown;
      try {
        body = await res.json();
      } catch {
        throw new AiProviderError("Ollama returned a non-JSON response.", "ollama-malformed-response", true);
      }

      const parsed = body as Partial<OllamaGenerateResponse>;
      if (typeof parsed.response !== "string") {
        throw new AiProviderError(
          "Ollama's response did not include a 'response' field.",
          "ollama-empty-response",
          true
        );
      }

      return { model: parsed.model ?? request.model, response: parsed.response, done: parsed.done ?? true };
    },
  };
}

export type OllamaClient = ReturnType<typeof createOllamaClient>;
