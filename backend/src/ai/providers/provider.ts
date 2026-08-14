import type { AiTaskType } from "../taskTypes.js";
import type { ResolvedSurfaceColorInput } from "../prompts/buildVisualizationPrompt.js";

/**
 * Provider-agnostic contract (Section 19). AiTaskService only talks to this
 * interface. Gemini and the local (Ollama + diffusion service) provider
 * both implement it; a future provider plugs in here without touching the
 * task service, routes, or database contracts.
 */
export interface UnderstandImageInput {
  imageBytes: Buffer;
  mimeType: string;
}

export interface DetectedSurface {
  key: string;
  label: string;
  confidence: number;
}

export interface UnderstandImageResult {
  surfaces: DetectedSurface[];
  summary: string;
  raw: unknown;
}

export interface GenerateVisualizationInput {
  imageBytes: Buffer;
  mimeType: string;
  /** Full text prompt built by buildVisualizationPrompt.ts - what
   * text-based providers (Gemini/OpenAI) send as-is. */
  promptText: string;
  /** Same underlying data promptText was built from, kept structured for
   * providers that can't/shouldn't consume a catalog-heavy text block (the
   * local provider builds its own short prompt from this instead of
   * promptText - see ai/providers/local/localPrompt.ts). */
  taskType: AiTaskType;
  resolvedColors: ResolvedSurfaceColorInput[];
}

export interface GenerateVisualizationResult {
  imageBytes: Buffer;
  mimeType: string;
  raw: unknown;
}

export class AiProviderError extends Error {
  constructor(
    message: string,
    readonly stage: string,
    readonly retryable: boolean
  ) {
    super(message);
    this.name = "AiProviderError";
  }
}

export interface AiProvider {
  readonly name: string;
  understandImage(input: UnderstandImageInput): Promise<UnderstandImageResult>;
  generateVisualization(input: GenerateVisualizationInput): Promise<GenerateVisualizationResult>;
}
