import type { GoogleGenAI } from "@google/genai";
import { AiProviderError, type UnderstandImageInput, type UnderstandImageResult } from "../provider.js";
import { GEMINI_UNDERSTANDING_RESPONSE_SCHEMA, GeminiSurfaceUnderstandingSchema } from "./geminiSchemas.js";

const UNDERSTANDING_INSTRUCTION = `
You are analyzing a photograph of a residential building for a paint dealer.
Identify the primary building's paintable architectural surfaces (for example:
primary_wall, trim, door, window, roof, balcony, railing, column, ceiling,
gate, compound_wall) that are visible in this specific photo. For each one
you are confident is present, report a short label and your confidence
(0 to 1). Also give a one-sentence summary of the scene, including anything
notable in the background or foreground that is not part of the building
(e.g. trees, vehicles, neighboring structures, wires). Only report surfaces
you can actually see - do not guess at surfaces that are not visible in the
photo.
`.trim();

export async function understandImageWithGemini(
  client: GoogleGenAI,
  model: string,
  input: UnderstandImageInput
): Promise<UnderstandImageResult> {
  let response;
  try {
    response = await client.models.generateContent({
      model,
      contents: [
        {
          role: "user",
          parts: [
            { text: UNDERSTANDING_INSTRUCTION },
            { inlineData: { mimeType: input.mimeType, data: input.imageBytes.toString("base64") } },
          ],
        },
      ],
      config: {
        responseMimeType: "application/json",
        responseSchema: GEMINI_UNDERSTANDING_RESPONSE_SCHEMA,
      },
    });
  } catch (err) {
    throw mapTransportError(err);
  }

  const text = response.text;
  if (!text) {
    throw new AiProviderError(
      "Gemini returned no understanding content for this image.",
      "gemini-empty-response",
      true
    );
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(text);
  } catch {
    throw new AiProviderError(
      "Gemini's understanding response was not valid JSON.",
      "gemini-malformed-response",
      true
    );
  }

  const parsed = GeminiSurfaceUnderstandingSchema.safeParse(parsedJson);
  if (!parsed.success) {
    throw new AiProviderError(
      "Gemini's understanding response did not match the expected schema.",
      "gemini-schema-mismatch",
      true
    );
  }

  return {
    surfaces: parsed.data.surfaces,
    summary: parsed.data.summary,
    raw: parsedJson,
  };
}

export function mapTransportError(err: unknown): AiProviderError {
  const status = (err as { status?: number })?.status ?? (err as { code?: number })?.code;
  if (status === 401 || status === 403) {
    return new AiProviderError("Gemini rejected the request credentials.", "gemini-auth", false);
  }
  if (status === 429) {
    return new AiProviderError("Gemini rate limit or quota exceeded.", "gemini-rate-limited", true);
  }
  if (typeof status === "number" && status >= 500) {
    return new AiProviderError("Gemini is temporarily unavailable.", "gemini-unavailable", true);
  }
  return new AiProviderError(
    `Gemini request failed: ${err instanceof Error ? err.message : String(err)}`,
    "gemini-transport-error",
    true
  );
}
