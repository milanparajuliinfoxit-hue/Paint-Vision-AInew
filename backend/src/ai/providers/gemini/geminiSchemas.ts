import { z } from "zod";

/**
 * Validates Gemini's structured JSON output for image understanding
 * (Section 8, Stage B). We never trust the model's output shape blindly -
 * if it doesn't match this schema, the task fails explicitly rather than
 * silently propagating malformed data (Section 25, Section 47).
 */
export const GeminiSurfaceUnderstandingSchema = z.object({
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

export type GeminiSurfaceUnderstanding = z.infer<typeof GeminiSurfaceUnderstandingSchema>;

export const GEMINI_UNDERSTANDING_RESPONSE_SCHEMA = {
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
      },
    },
  },
  required: ["summary", "surfaces"],
} as const;
