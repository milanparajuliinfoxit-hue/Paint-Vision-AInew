import OpenAI, { toFile } from "openai";
import { AiProviderError, type GenerateVisualizationInput, type GenerateVisualizationResult } from "../provider.js";
import { mapTransportError } from "./openaiVision.js";

/**
 * Sends the source image + the controlled prompt to OpenAI's image edit
 * endpoint (GPT image models) and validates the response before returning -
 * mirrors generateVisualizationWithGemini.ts. A 200 OK is never treated as
 * success on its own: we require an actual base64 image payload back.
 */
export async function generateVisualizationWithOpenAi(
  client: OpenAI,
  model: string,
  input: GenerateVisualizationInput
): Promise<GenerateVisualizationResult> {
  const extension = input.mimeType.split("/")[1] ?? "png";

  let response;
  try {
    const file = await toFile(input.imageBytes, `source.${extension}`, { type: input.mimeType });
    response = await client.images.edit({
      model,
      image: file,
      prompt: input.promptText,
    });
  } catch (err) {
    throw mapTransportError(err);
  }

  const item = response.data?.[0];
  const b64 = item?.b64_json;

  if (!b64) {
    throw new AiProviderError(
      "OpenAI returned no image data for the visualization request.",
      "openai-no-image",
      true
    );
  }

  const imageBytes = Buffer.from(b64, "base64");
  if (imageBytes.length === 0) {
    throw new AiProviderError("OpenAI returned an empty image payload.", "openai-empty-image", true);
  }

  return {
    imageBytes,
    mimeType: "image/png",
    raw: { model },
  };
}
