import { AiProviderError, type GenerateVisualizationInput, type GenerateVisualizationResult } from "../provider.js";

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
export async function generateVisualizationWithLocalService(
  serviceUrl: string,
  input: GenerateVisualizationInput
): Promise<GenerateVisualizationResult> {
  let res: Response;
  try {
    res = await fetch(`${serviceUrl.replace(/\/$/, "")}/generate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        image: input.imageBytes.toString("base64"),
        mimeType: input.mimeType,
        prompt: input.promptText,
      }),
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

  return { imageBytes, mimeType: parsed.mimeType, raw: { service: serviceUrl } };
}
