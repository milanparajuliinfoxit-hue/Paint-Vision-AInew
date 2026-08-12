import { AppError } from "../../utils/AppError.js";
import { SURFACE_CATEGORIES } from "../../ai/prompts/surfaceCategories.js";
import {
  IntentParseResultSchema,
  OLLAMA_INTENT_PARSE_FORMAT,
} from "../../ai/providers/local/localSchemas.js";
import type { OllamaClient } from "../../ai/providers/local/ollamaClient.js";
import type { PaintsRepository } from "../../repositories/paintsRepository.js";
import { AiProviderError } from "../../ai/providers/provider.js";

export interface ParsedIntent {
  taskType: "visualize-paint" | "change-color" | "prepare" | "remove-objects";
  /** surface_key -> resolved real catalog paint_id (never a guessed/invented color). */
  surfaceColors: Record<string, number>;
  /** Color or surface words Kimi K2 heard but that couldn't be confidently matched to a catalog color. */
  unresolvedMentions: string[];
}

const SYSTEM_PROMPT_HEADER = `
You help a paint dealer turn a free-text request into a structured task.
You do NOT choose real paint colors - you only report which color WORDS the
dealer used for which surface, using your best understanding of English
color/material language. The application resolves those words against its
own catalog; you must never output a hex code or a paint ID.

Known surface keys: ${SURFACE_CATEGORIES.map((s) => `${s.key} (${s.label})`).join(", ")}.

Decide the single best taskType:
- "visualize-paint": a first-time recolor request with colors mentioned.
- "change-color": explicitly changing/adjusting an existing visualization's color(s).
- "prepare": cleaning up the photo, no colors mentioned.
- "remove-objects": removing something from the photo, no colors mentioned.

For every surface the dealer mentions a color for, add an entry to
surfaceColors mapping the surface key to the color word/phrase they used
(e.g. "light cream", "dark blue", "abyss"). If a mention doesn't clearly map
to one of the known surface keys, put the raw phrase in unresolvedMentions
instead of guessing a surface. Respond with JSON only.
`.trim();

/**
 * Kimi K2's actual job in this pipeline (see LOCAL_AI_INTEGRATION.md): pure
 * text reasoning over the dealer's free-text instruction, turning it into a
 * structured task type + surface->color-word map. It never gets to pick a
 * final catalog color - every color word it extracts is re-resolved against
 * the real `paints` table below, exactly like every other entry point in
 * this application (Section 12.1). Anything that doesn't resolve to a real,
 * unambiguous catalog color is surfaced back as unresolved rather than
 * guessed.
 */
export class IntentParserService {
  constructor(
    private readonly ollama: OllamaClient,
    private readonly textModel: string,
    private readonly paints: PaintsRepository
  ) {}

  async parseIntent(freeText: string): Promise<ParsedIntent> {
    const trimmed = freeText.trim();
    if (trimmed.length === 0) {
      throw AppError.validation("Instruction text is required.");
    }

    const response = await this.ollama.generate({
      model: this.textModel,
      prompt: `${SYSTEM_PROMPT_HEADER}\n\nDealer's request:\n"""${trimmed}"""`,
      format: OLLAMA_INTENT_PARSE_FORMAT,
      options: { temperature: 0.1 },
    });

    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(response.response);
    } catch {
      throw new AiProviderError("Kimi K2's response was not valid JSON.", "ollama-malformed-response", true);
    }

    const parsed = IntentParseResultSchema.safeParse(parsedJson);
    if (!parsed.success) {
      throw new AiProviderError(
        "Kimi K2's response did not match the expected schema.",
        "ollama-schema-mismatch",
        true
      );
    }

    const surfaceColors: Record<string, number> = {};
    const unresolvedMentions = [...parsed.data.unresolvedMentions];

    for (const [surfaceKey, colorWord] of Object.entries(parsed.data.surfaceColors)) {
      const isKnownSurface = SURFACE_CATEGORIES.some((s) => s.key === surfaceKey);
      if (!isKnownSurface) {
        unresolvedMentions.push(`${surfaceKey}: ${colorWord}`);
        continue;
      }

      const resolvedPaintId = await this.resolveColorWord(colorWord);
      if (resolvedPaintId === null) {
        unresolvedMentions.push(`${surfaceKey}: ${colorWord}`);
        continue;
      }

      surfaceColors[surfaceKey] = resolvedPaintId;
    }

    return { taskType: parsed.data.taskType, surfaceColors, unresolvedMentions };
  }

  /** Exact name match first; falls back to a search only if it's unambiguous. Never guesses among multiple candidates. */
  private async resolveColorWord(colorWord: string): Promise<number | null> {
    const candidates = await this.paints.search(colorWord, 5);
    if (candidates.length === 0) return null;

    const exact = candidates.find((p) => p.color_name.toLowerCase() === colorWord.trim().toLowerCase());
    if (exact) return exact.id;

    return candidates.length === 1 ? candidates[0].id : null;
  }
}
