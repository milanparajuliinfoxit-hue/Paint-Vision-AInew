import { Agent, fetch as undiciFetch } from "undici";
import sharp from "sharp";
import { AiProviderError, type GenerateVisualizationInput, type GenerateVisualizationResult } from "../provider.js";
import { buildLocalPromptSummary } from "./localPrompt.js";

/**
 * generateVisualization() for the local provider. Ollama does not do image
 * generation/editing, so this talks to a separate small HTTP service (see
 * local-image-service/ for a reference FastAPI + diffusers implementation)
 * over a deliberately simple, provider-owned contract:
 *
 *   POST {LOCAL_IMAGE_SERVICE_URL}/generate
 *   { "image": "<base64>", "mimeType": "image/png", "prompt": "<text>" }
 *   -> 200 { "image": "<base64>", "mimeType": "image/png" }
 *   -> 4xx/5xx { "error": "<message>" }
 *
 * Same validation discipline as geminiImage.ts: a 200 with a missing/empty
 * image is treated as a failure, never a fabricated success.
 */

/**
 * Node's global fetch (undici) defaults to a 5-minute headers/body timeout.
 * The image service's *first* /generate call lazily downloads several GB of
 * model weights from Hugging Face before it can respond at all (see
 * local-image-service/README.md) - on a slow/flaky connection that alone can
 * exceed 5 minutes, well before any actual inference happens. A dedicated
 * long-timeout dispatcher avoids treating that one-time cold start as a
 * transport failure; every call after the weights are cached is fast.
 *
 * This must be paired with undici's own `fetch` export, not the ambient
 * global one: Node's global fetch validates `dispatcher` against its own
 * internally-bundled undici Dispatcher class, and a dispatcher constructed
 * from the separately-installed "undici" package fails that instanceof
 * check across module realms, making the global fetch throw a generic
 * "fetch failed" immediately without ever attempting the connection.
 */
const longTimeoutDispatcher = new Agent({ headersTimeout: 30 * 60 * 1000, bodyTimeout: 30 * 60 * 1000 });

/**
 * Blank/black output detection thresholds, mirrored from
 * local-image-service/config.py's BLANK_MEAN_THRESHOLD/BLANK_STD_THRESHOLD.
 * The Python service already rejects blank output before returning 200 -
 * this is defense in depth (Section 25/47: a 200 is never trusted on its
 * own), catching the case where the service has a bug, a different
 * failure mode, or is a non-reference implementation swapped in later.
 */
const BLANK_MEAN_THRESHOLD = 5;
const BLANK_STD_THRESHOLD = 2;

export async function generateVisualizationWithLocalService(
  serviceUrl: string,
  input: GenerateVisualizationInput
): Promise<GenerateVisualizationResult> {
  const localPrompt = buildLocalPromptSummary({ taskType: input.taskType, resolvedColors: input.resolvedColors });

  let res: Awaited<ReturnType<typeof undiciFetch>>;
  try {
    res = await undiciFetch(`${serviceUrl.replace(/\/$/, "")}/generate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        image: input.imageBytes.toString("base64"),
        mimeType: input.mimeType,
        prompt: localPrompt,
      }),
      dispatcher: longTimeoutDispatcher,
    });
  } catch (err) {
    throw new AiProviderError(
      `Could not reach the local image generation service at ${serviceUrl}. Is it running? ` +
        `(${err instanceof Error ? err.message : String(err)})`,
      "local-image-service-unavailable",
      true
    );
  }

  if (res.status === 429) {
    throw new AiProviderError("The local image generation service is busy.", "local-image-rate-limited", true);
  }
  if (res.status >= 500) {
    throw new AiProviderError(
      `The local image generation service returned a server error (${res.status}).`,
      "local-image-service-error",
      true
    );
  }
  if (!res.ok) {
    let message = `Local image generation failed with status ${res.status}.`;
    try {
      const body = (await res.json()) as { error?: string };
      if (body?.error) message = body.error;
    } catch {
      // ignore - use the generic message
    }
    throw new AiProviderError(message, "local-image-rejected", false);
  }

  let body: unknown;
  try {
    body = await res.json();
  } catch {
    throw new AiProviderError(
      "The local image generation service returned a non-JSON response.",
      "local-image-malformed-response",
      true
    );
  }

  const parsed = body as { image?: string; mimeType?: string };
  if (!parsed.image || !parsed.mimeType) {
    throw new AiProviderError(
      "The local image generation service did not return an image.",
      "local-image-no-image",
      true
    );
  }

  const imageBytes = Buffer.from(parsed.image, "base64");
  if (imageBytes.length === 0) {
    throw new AiProviderError(
      "The local image generation service returned an empty image payload.",
      "local-image-empty-image",
      true
    );
  }
  if (!parsed.mimeType.startsWith("image/")) {
    throw new AiProviderError(
      `The local image generation service returned an unexpected content type: ${parsed.mimeType}`,
      "local-image-invalid-mime",
      true
    );
  }

  // A 200 with a plausible-looking JSON body is still not success on its
  // own (Section 25/47): decode the bytes and check they're a real,
  // readable, non-trivial image before accepting them as a result.
  let metadata: Awaited<ReturnType<ReturnType<typeof sharp>["metadata"]>>;
  let stats: Awaited<ReturnType<ReturnType<typeof sharp>["stats"]>>;
  try {
    const image = sharp(imageBytes);
    metadata = await image.metadata();
    stats = await image.stats();
  } catch (err) {
    throw new AiProviderError(
      `The local image generation service's output could not be read as an image: ${err instanceof Error ? err.message : String(err)}`,
      "local-image-unreadable",
      true
    );
  }

  if (!metadata.width || !metadata.height) {
    throw new AiProviderError(
      "The local image generation service's output has no valid dimensions.",
      "local-image-invalid-dimensions",
      true
    );
  }

  const isBlank = stats.channels.every(
    (channel) => channel.mean < BLANK_MEAN_THRESHOLD && channel.stdev < BLANK_STD_THRESHOLD
  );
  if (isBlank) {
    throw new AiProviderError(
      "The local image generation service returned a blank/black image " +
        `(mean=${stats.channels.map((c) => c.mean.toFixed(1)).join(",")}, ` +
        `stdev=${stats.channels.map((c) => c.stdev.toFixed(1)).join(",")}).`,
      "local-image-blank-output",
      true
    );
  }

  return { imageBytes, mimeType: parsed.mimeType, raw: { service: serviceUrl, promptUsed: localPrompt } };
}
