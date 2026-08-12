import type OpenAI from "openai";
import { AiProviderError, type UnderstandImageInput, type UnderstandImageResult } from "../provider.js";
import { OPENAI_UNDERSTANDING_JSON_SCHEMA, OpenAiSurfaceUnderstandingSchema } from "./openaiSchemas.js";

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

export async function understandImageWithOpenAi(
  client: OpenAI,
  model: string,
  input: UnderstandImageInput
): Promise<UnderstandImageResult> {
  let response;
  try {
    response = await client.chat.completions.create({
      model,
      messages: [
        {
          role: "user",
          content: [
            { type: "text", text: UNDERSTANDING_INSTRUCTION },
            {
              type: "image_url",
              image_url: { url: `data:${input.mimeType};base64,${input.imageBytes.toString("base64")}` },
            },
          ],
        },
      ],
      response_format: { type: "json_schema", json_schema: OPENAI_UNDERSTANDING_JSON_SCHEMA },
    });
  } catch (err) {
    throw mapTransportError(err);
  }

  const text = response.choices?.[0]?.message?.content;
  if (!text) {
    throw new AiProviderError(
      "OpenAI returned no understanding content for this image.",
      "openai-empty-response",
      true
    );
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(text);
  } catch {
    throw new AiProviderError(
      "OpenAI's understanding response was not valid JSON.",
      "openai-malformed-response",
      true
    );
  }

  const parsed = OpenAiSurfaceUnderstandingSchema.safeParse(parsedJson);
  if (!parsed.success) {
    throw new AiProviderError(
      "OpenAI's understanding response did not match the expected schema.",
      "openai-schema-mismatch",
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
  const status = (err as { status?: number })?.status;
  const detail = err instanceof Error ? err.message : String(err);
  if (status === 401 || status === 403) {
    return new AiProviderError(`OpenAI rejected the request credentials: ${detail}`, "openai-auth", false);
  }
  if (status === 429) {
    return new AiProviderError(`OpenAI rate limit or quota exceeded: ${detail}`, "openai-rate-limited", true);
  }
  if (typeof status === "number" && status >= 500) {
    return new AiProviderError(`OpenAI is temporarily unavailable: ${detail}`, "openai-unavailable", true);
  }
  return new AiProviderError(
    `OpenAI request failed: ${err instanceof Error ? err.message : String(err)}`,
    "openai-transport-error",
    true
  );
}
