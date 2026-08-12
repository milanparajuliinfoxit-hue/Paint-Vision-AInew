import type { Env } from "../../../config/env.js";
import type {
  AiProvider,
  GenerateVisualizationInput,
  GenerateVisualizationResult,
  UnderstandImageInput,
  UnderstandImageResult,
} from "../provider.js";
import { createOllamaClient } from "./ollamaClient.js";
import { understandImageWithOllama } from "./localVision.js";
import { generateVisualizationWithLocalService } from "./localImage.js";

/**
 * Self-hosted alternative to the Gemini provider (see LOCAL_AI_INTEGRATION.md).
 * Vision understanding runs on a small local vision model via Ollama;
 * image generation runs on a separate local diffusion service, since Ollama
 * itself does not generate/edit images. Kimi K2 (also served via Ollama) is
 * NOT used here - it has no vision input, so it can't do understandImage,
 * and it can't do generateVisualization at all. Its role is the separate,
 * additive free-text intent parser (see services/ai/intentParserService.ts).
 */
export function createLocalProvider(env: Env): AiProvider {
  const ollama = createOllamaClient(env.OLLAMA_BASE_URL);

  return {
    name: "local",

    understandImage(input: UnderstandImageInput): Promise<UnderstandImageResult> {
      return understandImageWithOllama(ollama, env.OLLAMA_VISION_MODEL, input);
    },

    generateVisualization(input: GenerateVisualizationInput): Promise<GenerateVisualizationResult> {
      return generateVisualizationWithLocalService(env.LOCAL_IMAGE_SERVICE_URL, input);
    },
  };
}
