import { AiProviderError, type UnderstandImageInput, type UnderstandImageResult } from "../provider.js";
import type { OllamaClient } from "./ollamaClient.js";
import { LocalSurfaceUnderstandingSchema, OLLAMA_UNDERSTANDING_FORMAT } from "./localSchemas.js";

const UNDERSTANDING_INSTRUCTION = `
You are analyzing a photograph of a residential building for a paint dealer.
Identify the primary building's paintable architectural surfaces (for example:
primary_wall, trim, door, window, roof, balcony, railing, column, ceiling,
gate, compound_wall) that are visible in this specific photo. For each one
you are confident is present, report a short label and your confidence
(0 to 1). Also give a one-sentence summary of the scene. Only report surfaces
you can actually see - do not guess at surfaces that are not visible.
Respond with JSON only, matching the required schema exactly.
`.trim();

/**
 * understandImage() for the local provider (Section 8 Stage B). Uses a
 * small vision-capable model served by Ollama (llava/moondream/minicpm-v -
 * NOT Kimi K2, which has no vision input). Same validation discipline as the
 * Gemini path: a response that isn't valid, schema-conforming JSON fails
 * the task explicitly rather than being guessed at.
 */
export async function understandImageWithOllama(
  client: OllamaClient,
  model: string,
  input: UnderstandImageInput
): Promise<UnderstandImageResult> {
  const response = await client.generate({
    model,
    prompt: UNDERSTANDING_INSTRUCTION,
    images: [input.imageBytes.toString("base64")],
    format: OLLAMA_UNDERSTANDING_FORMAT,
  });

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(response.response);
  } catch {
    throw new AiProviderError(
      "The local vision model's understanding response was not valid JSON.",
      "ollama-malformed-response",
      true
    );
  }

  const parsed = LocalSurfaceUnderstandingSchema.safeParse(parsedJson);
  if (!parsed.success) {
    throw new AiProviderError(
      "The local vision model's understanding response did not match the expected schema.",
      "ollama-schema-mismatch",
      true
    );
  }

  return { surfaces: parsed.data.surfaces, summary: parsed.data.summary, raw: parsedJson };
}
