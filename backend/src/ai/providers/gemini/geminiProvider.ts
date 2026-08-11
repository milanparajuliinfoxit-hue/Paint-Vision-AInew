import type { Env } from "../../../config/env.js";
import type {
  AiProvider,
  GenerateVisualizationInput,
  GenerateVisualizationResult,
  UnderstandImageInput,
  UnderstandImageResult,
} from "../provider.js";
import { createGeminiClient } from "./geminiClient.js";
import { understandImageWithGemini } from "./geminiVision.js";
import { generateVisualizationWithGemini } from "./geminiImage.js";

export function createGeminiProvider(env: Env): AiProvider {
  const client = createGeminiClient(env);

  return {
    name: "gemini",

    understandImage(input: UnderstandImageInput): Promise<UnderstandImageResult> {
      return understandImageWithGemini(client, env.GEMINI_VISION_MODEL, input);
    },

    generateVisualization(input: GenerateVisualizationInput): Promise<GenerateVisualizationResult> {
      return generateVisualizationWithGemini(client, env.GEMINI_IMAGE_MODEL, input);
    },
  };
}
