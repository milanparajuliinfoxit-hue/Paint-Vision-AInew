import { z } from "zod";

/**
 * Validates OpenAI's structured JSON output for image understanding.
 * Mirrors geminiSchemas.ts - we never trust the model's output shape
 * blindly; if it doesn't match this schema, the task fails explicitly
 * rather than silently propagating malformed data.
 */
export const OpenAiSurfaceUnderstandingSchema = z.object({
  summary: z.string().min(1),
  surfaces: z
    .array(
      z.object({
        key: z.string().min(1),
        label: z.string().min(1),
        confidence: z.number().min(0).max(1),
      })
    )
    .default([]),
});

export type OpenAiSurfaceUnderstanding = z.infer<typeof OpenAiSurfaceUnderstandingSchema>;

/** OpenAI Structured Outputs (strict mode) require every property required + additionalProperties: false. */
export const OPENAI_UNDERSTANDING_JSON_SCHEMA = {
  name: "surface_understanding",
  strict: true,
  schema: {
    type: "object",
    properties: {
      summary: { type: "string" },
      surfaces: {
        type: "array",
        items: {
          type: "object",
          properties: {
            key: { type: "string" },
            label: { type: "string" },
            confidence: { type: "number" },
          },
          required: ["key", "label", "confidence"],
          additionalProperties: false,
        },
      },
    },
    required: ["summary", "surfaces"],
    additionalProperties: false,
  },
} as const;
