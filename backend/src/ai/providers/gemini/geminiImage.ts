import type { GoogleGenAI } from "@google/genai";
import { AiProviderError, type GenerateVisualizationInput, type GenerateVisualizationResult } from "../provider.js";
import { mapTransportError } from "./geminiVision.js";

/**
 * Sends the source image + the controlled prompt to Gemini's image
 * generation model and validates the response before returning (Section 25).
 * A 200 OK is never treated as success on its own - we require an actual
 * inline image part with real bytes.
 */
export async function generateVisualizationWithGemini(
  client: GoogleGenAI,
  model: string,
  input: GenerateVisualizationInput
): Promise<GenerateVisualizationResult> {
  let response;
  try {
    response = await client.models.generateContent({
      model,
      contents: [
        {
          role: "user",
          parts: [
            { text: input.promptText },
            { inlineData: { mimeType: input.mimeType, data: input.imageBytes.toString("base64") } },
          ],
        },
      ],
    });
  } catch (err) {
    throw mapTransportError(err);
  }

  const candidate = response.candidates?.[0];
  if (!candidate) {
    throw new AiProviderError(
      "Gemini returned no candidates for the visualization request.",
      "gemini-no-candidate",
      true
    );
  }

  if (candidate.finishReason && candidate.finishReason !== "STOP") {
    throw new AiProviderError(
      `Gemini declined to complete the visualization (finishReason: ${candidate.finishReason}).`,
      "gemini-refusal",
      candidate.finishReason !== "SAFETY"
    );
  }

  const imagePart = candidate.content?.parts?.find((part) => !!part.inlineData);
  const inlineData = imagePart?.inlineData;

  if (!inlineData || inlineData.data === undefined || !inlineData.mimeType) {
    throw new AiProviderError(
      "Gemini returned text instead of an image, or the image was missing. " +
        "The task cannot be completed automatically.",
      "gemini-no-image",
      true
    );
  }

  const imageBytes = Buffer.from(inlineData.data, "base64");
  if (imageBytes.length === 0) {
    throw new AiProviderError("Gemini returned an empty image payload.", "gemini-empty-image", true);
  }
  if (!inlineData.mimeType.startsWith("image/")) {
    throw new AiProviderError(
      `Gemini returned an unexpected content type: ${inlineData.mimeType}`,
      "gemini-invalid-mime",
      true
    );
  }

  return {
    imageBytes,
    mimeType: inlineData.mimeType,
    raw: { finishReason: candidate.finishReason, model },
  };
}
