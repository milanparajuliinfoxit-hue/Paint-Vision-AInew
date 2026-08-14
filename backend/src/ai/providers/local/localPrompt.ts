import type { AiTaskType } from "../../taskTypes.js";
import { surfaceLabel, SURFACE_CATEGORIES } from "../../prompts/surfaceCategories.js";
import type { ResolvedSurfaceColorInput } from "../../prompts/buildVisualizationPrompt.js";

/**
 * Stable Diffusion 1.5's CLIP text encoder is built for short, plain
 * descriptive prompts, not the catalog dump (paint IDs, HEX, RGB) and
 * multi-paragraph restriction list that buildVisualizationPrompt.ts builds
 * for Gemini/OpenAI's much larger context windows. Stuffing that same text
 * into the local pipeline either silently truncates the far end of the
 * prompt (see pipeline.py's CLIP chunking - a correctness fix for *that*
 * failure mode) or, even when nothing is dropped, dilutes the handful of
 * tokens SD's small encoder can meaningfully attend to. Catalog IDs/HEX/RGB
 * are deliberately never included here - they are structured data the
 * deterministic recolor pipeline already enforces exactly; a diffusion
 * model asked to "read" a hex code does not reproduce it precisely anyway.
 * Only short, human color names go into the text prompt, capped well under
 * CLIP's 77-token window.
 *
 * There is no per-floor logic anywhere in this function. This app has no
 * floor-segmentation capability, so a free-text "different color per floor"
 * request is never translated into invented floor boundaries here - every
 * surface is addressed only by its real semantic key (primary_wall, trim,
 * door, ...), and primary_wall (first in SURFACE_CATEGORIES, the most
 * visually dominant key) is what carries the "walls" treatment whether or
 * not the dealer's free-text instruction mentioned floors at all.
 */

const TASK_LEAD_IN: Record<AiTaskType, string> = {
  understand: "Photo of a house exterior.",
  prepare: "Clean photo of the house exterior, background clutter removed, architecture unchanged.",
  "remove-objects": "Photo of the house exterior with described objects removed, architecture unchanged.",
  "visualize-paint": "Photorealistic house exterior repainted with these colors:",
  "change-color": "Photorealistic house exterior, updated paint colors:",
  restore: "Photorealistic house exterior, original colors restored.",
};

const TRAILING_DIRECTIVE = "Preserve architecture, windows, doors, roofline, high detail.";

/** Conservative word budget - CLIP/BPE tokens run ~1.3-1.5x word count, so
 * this keeps the built prompt comfortably under the 70-token target even
 * for multi-word color names. */
const WORD_BUDGET = 45;

function countWords(text: string): number {
  return text.trim().length === 0 ? 0 : text.trim().split(/\s+/).length;
}

export interface BuildLocalPromptInput {
  taskType: AiTaskType;
  resolvedColors: ResolvedSurfaceColorInput[];
}

export function buildLocalPromptSummary(input: BuildLocalPromptInput): string {
  const leadIn = TASK_LEAD_IN[input.taskType] ?? TASK_LEAD_IN["visualize-paint"];
  let wordCount = countWords(leadIn) + countWords(TRAILING_DIRECTIVE);

  // SURFACE_CATEGORIES order (primary_wall first) doubles as priority order
  // when the word budget can't fit every assigned surface.
  const bySurfaceKey = new Map(input.resolvedColors.map((c) => [c.surfaceKey, c]));
  const colorClauses: string[] = [];
  for (const { key } of SURFACE_CATEGORIES) {
    const resolved = bySurfaceKey.get(key);
    if (!resolved) continue;
    const clause = `${surfaceLabel(key)} ${resolved.paint.color_name}`;
    const clauseWords = countWords(clause);
    if (wordCount + clauseWords > WORD_BUDGET) break;
    colorClauses.push(clause);
    wordCount += clauseWords;
  }

  const colorSentence = colorClauses.length > 0 ? `${colorClauses.join(", ")}.` : "";
  return [leadIn, colorSentence, TRAILING_DIRECTIVE].filter((s) => s.length > 0).join(" ");
}
