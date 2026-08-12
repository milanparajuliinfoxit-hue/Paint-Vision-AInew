import { z } from "zod";

/**
 * Local-vision-model equivalent of geminiSchemas.ts's understanding schema.
 * Deliberately not shared with the Gemini provider (Section 20 isolation) -
 * each provider owns its own contract with the model it talks to, even when
 * the shapes happen to look similar today.
 */
export const LocalSurfaceUnderstandingSchema = z.object({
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

export type LocalSurfaceUnderstanding = z.infer<typeof LocalSurfaceUnderstandingSchema>;

export const OLLAMA_UNDERSTANDING_FORMAT = {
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

/** Structured output contract for the Kimi K2 free-text intent parser. */
export const IntentParseResultSchema = z.object({
  taskType: z.enum(["visualize-paint", "change-color", "prepare", "remove-objects"]),
  surfaceColors: z.record(z.string(), z.string()).default({}),
  unresolvedMentions: z.array(z.string()).default([]),
});

export type IntentParseResult = z.infer<typeof IntentParseResultSchema>;

export const OLLAMA_INTENT_PARSE_FORMAT = {
  type: "object",
  properties: {
    taskType: {
      type: "string",
      enum: ["visualize-paint", "change-color", "prepare", "remove-objects"],
    },
    surfaceColors: {
      type: "object",
      description: "Map of surface key (e.g. primary_wall, trim, door) to the color NAME mentioned by the user.",
      additionalProperties: { type: "string" },
    },
    unresolvedMentions: {
      type: "array",
      items: { type: "string" },
      description: "Color or surface words the model could not confidently map.",
    },
  },
  required: ["taskType", "surfaceColors", "unresolvedMentions"],
} as const;
