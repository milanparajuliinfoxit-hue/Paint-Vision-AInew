import { GoogleGenAI } from "@google/genai";
import type { Env } from "../../../config/env.js";
import { AiProviderError } from "../provider.js";

/**
 * The only file in the application allowed to construct a Gemini SDK client.
 * Nothing outside ai/providers/gemini/** may import "@google/genai" directly
 * (Section 20) - this keeps the SDK swap/upgrade blast radius contained.
 */
export function createGeminiClient(env: Env): GoogleGenAI {
  if (!env.GEMINI_API_KEY) {
    throw new AiProviderError(
      "Gemini is not configured on this server (missing GEMINI_API_KEY).",
      "provider-configuration",
      false
    );
  }
  return new GoogleGenAI({ apiKey: env.GEMINI_API_KEY });
}
