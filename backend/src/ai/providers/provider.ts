/**
 * Provider-agnostic contract (Section 19). AiTaskService only talks to this
 * interface. Gemini and OpenAI both implement it (see ai/providers/gemini
 * and ai/providers/openai); AI_PROVIDER selects which one the worker uses.
 * Any future provider plugs in here without touching the task service,
 * routes, or database contracts.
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
  promptText: string;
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
