import OpenAI from "openai";
import type { Env } from "../../../config/env.js";
import { AiProviderError } from "../provider.js";

/**
 * The only file in the application allowed to construct an OpenAI SDK client.
 * Nothing outside ai/providers/openai/** may import "openai" directly
 * (mirrors the Gemini boundary in geminiClient.ts) - this keeps the SDK
 * swap/upgrade blast radius contained.
 */
export function createOpenAiClient(env: Env): OpenAI {
  if (!env.OPENAI_API_KEY) {
    throw new AiProviderError(
      "OpenAI is not configured on this server (missing OPENAI_API_KEY).",
      "provider-configuration",
      false
    );
  }
  return new OpenAI({ apiKey: env.OPENAI_API_KEY });
}
