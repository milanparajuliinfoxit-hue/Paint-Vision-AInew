import type { Env } from "../../../config/env.js";
import type {
  AiProvider,
  GenerateVisualizationInput,
  GenerateVisualizationResult,
  UnderstandImageInput,
  UnderstandImageResult,
} from "../provider.js";
import { createOpenAiClient } from "./openaiClient.js";
import { understandImageWithOpenAi } from "./openaiVision.js";
import { generateVisualizationWithOpenAi } from "./openaiImage.js";

export function createOpenAiProvider(env: Env): AiProvider {
  const client = createOpenAiClient(env);

  return {
    name: "openai",

    understandImage(input: UnderstandImageInput): Promise<UnderstandImageResult> {
      return understandImageWithOpenAi(client, env.OPENAI_VISION_MODEL, input);
    },

    generateVisualization(input: GenerateVisualizationInput): Promise<GenerateVisualizationResult> {
      return generateVisualizationWithOpenAi(client, env.OPENAI_IMAGE_MODEL, input);
    },
  };
}
