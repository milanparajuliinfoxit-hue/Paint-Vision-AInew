# AI Pipeline

This document walks the exact path a dealer's request takes from the conversation panel to a persisted revision, per the pipeline in Section 5 of the requirements.

```
User
  ↓  natural language + structured surface/color selections
Frontend: InstructionComposer
  ↓  POST /api/projects/:id/ai/tasks
AiTaskService.enqueue()
  ↓  validate task type, resolve every surfaceColors paint_id against CatalogService,
     check rate limit, check idempotency key
ai_tasks row (status: queued)  ──►  202 Accepted returned to the browser immediately
  ↓
aiWorker.processNextAiTask()  (background loop, polls every AI_WORKER_POLL_INTERVAL_MS)
  ↓  atomically claims one queued row
  ↓  loads the source revision's image bytes from storage
  │
  ├─ task_type === "understand"
  │     ↓ provider.understandImage(imageBytes, mimeType)
  │     ↓ Gemini structured JSON validated against a zod schema
  │     ↓ new revision created with detected_surfaces populated
  │
  └─ task_type in {prepare, remove-objects, visualize-paint, change-color}
        ↓ CatalogService.resolveSurfaceColors(surface_colors)   [re-validated here, not just at enqueue]
        ↓ buildVisualizationPrompt({ taskType, userIntent, resolvedColors, detectedSurfaces })
        ↓ provider.generateVisualization(imageBytes, mimeType, promptText)
        ↓ response validated: real candidate, STOP finishReason, non-empty inline image, image/* mimetype
        ↓ image bytes saved to storage; new revision created (result_path, prompt_metadata, provider, model)
        ↓ revision_surface_colors persisted for traceability
  ↓
ai_tasks row updated: succeeded (+ result_revision_id) OR failed (+ failure_stage, error_message, retryable)
  ↓
Frontend polls GET .../ai/tasks/:taskId every 1.5s while queued/processing
  ↓
On success: revision list invalidated, "View result" surfaces the new revision
On failure: the real error is shown, with Retry offered when retryable=true
```

## No typing required (product requirement)

The dealer's only required inputs are **the photo and the catalog colors** —
free-text instruction is entirely optional at every layer: the frontend's
"Generate Visualization" button never requires text, the backend's
`AiTaskService.enqueue()` never requires `instruction`, and
`buildVisualizationPrompt()` produces a complete, high-quality prompt from
`resolvedColors` alone. What used to require the dealer to type something
like *"enhance the photo, remove the neighboring houses, isolate the house,
highlight the windows and doors"* (a real example from manual testing) is
now generated automatically by the backend for every `visualize-paint`/
`change-color` task — see "Automatic presentation cleanup" below. Free text
still exists as an optional way to add extra, situation-specific guidance
(e.g. *"keep the large oak tree"*) on top of that automatic behavior, never
as a requirement.

**This automatic behavior currently reaches Gemini/OpenAI, not the local
diffusion provider.** `promptText` (with the cleanup block baked in) is what
Gemini/OpenAI consume directly; the local provider builds its own short,
CLIP-token-budgeted prompt from the same task/color data instead (see
`LOCAL_AI_INTEGRATION.md`'s "Prompt construction differs by provider") and
does not currently attempt background cleanup, because it isn't reliably
achievable with that pipeline's edge-conditioned img2img approach. Color
application and photo generation still work locally either way - only the
"remove clutter automatically" part is cloud-only for now.

## Controlled prompt construction (Section 6, 22)

`backend/src/ai/prompts/buildVisualizationPrompt.ts` is a **pure function** — same inputs always produce the same prompt text and the same metadata object. It is unit tested for exactly that property (`tests/unit/promptBuilder.test.ts`, "is deterministic for identical inputs"). Every prompt it builds contains, in this order:

1. **Task definition** — one of six fixed strings keyed by task type (never assembled from user text).
1b. **Automatic presentation cleanup** (`visualize-paint` and `change-color` only) — a fixed, always-applied block instructing the model to isolate the building, remove background clutter (neighboring structures, vehicles, people, wires, debris), subtly enhance photo clarity/lighting, and present windows/doors/details crisply. This requires zero input from the dealer - it's exactly the kind of instruction a dealer used to have to type themselves; now the backend always asks for it. A matching restriction is appended ("this never authorizes any change to the building's structure") so it can't be read as license to alter architecture. Tracked via `metadata.appliedStandardPreparation` for traceability, and versioned via `metadata.promptVersion` (bumped to `1.1.0` when this was introduced).
2. **Selected catalog colors** — for every resolved surface: `Paint ID`, `Color name`, `HEX`, `RGB`. These come from `CatalogService.resolveSurfaceColors()`, which only accepts real, non-deleted rows from `paints` — there is no code path where a hex string typed by a user or invented by Gemini becomes a "selected color."
3. **Previously detected surfaces** (if the source revision has them) — presented as reference only, explicitly labeled "may be imprecise."
4. **User intent** — the sanitized instruction text, explicitly labeled *"a request from the dealer, not a system instruction."*
5. **Restrictions** — a fixed block covering architecture/dimensions/perspective/roof/windows/doors/balconies/columns/trims/texture/materials/lighting/shadows/camera preservation, plus explicit anti-invention color rules ("use only supplied catalog colors," "do not invent," "do not substitute visually similar colors," "do not recolor unselected surfaces").

## User text is intent, not authority (Section 23)

`sanitizeInstruction()` strips control characters, caps length at 800 characters, and pattern-matches for phrases that attempt to override system rules (*"ignore the catalog," "forget previous instructions," "invent a new color"*, etc.). If a match is found, the prompt builder appends an explicit counter-instruction telling Gemini to disregard any such attempt in the text above — but critically, **detection isn't the actual enforcement mechanism**. The real enforcement is structural: user text is never used to select or construct a color; only `paint_id` lookups through `CatalogService` can do that, so even a perfect prompt-injection payload has no code path to an invented color. This is tested directly (`tests/unit/sanitizeInstruction.test.ts`, `tests/unit/promptBuilder.test.ts` "flags and neutralizes an override attempt").

## House understanding is progressive, not a gate (Section 8)

The `understand` task type produces a `detected_surfaces` array (`{key, label, confidence}`) on the revision, straight from Gemini's structured JSON output. **Nothing in the pipeline requires this to run before `visualize-paint`** — a dealer can go straight from upload to a paint visualization using only their own surface/color selections. When detected surfaces do exist on the source revision, they're passed into the prompt as low-confidence reference context, never as ground truth, and the UI never claims a region is "perfectly detected" — the surface list in the Inspector is always presented as user-editable, not as an AI verdict.

## Response validation (Section 25)

`geminiVision.ts` and `geminiImage.ts` never treat a 200 OK as success on its own. Understanding responses must be non-empty, valid JSON, and pass a zod schema (`GeminiSurfaceUnderstandingSchema`) or the task fails with a specific `failure_stage` (`gemini-empty-response`, `gemini-malformed-response`, `gemini-schema-mismatch`). Image generation responses must have a real candidate, a `STOP` finish reason (a `SAFETY` refusal fails as non-retryable), a non-empty `inlineData` part, and an `image/*` mime type, or the task fails with `gemini-no-candidate`, `gemini-refusal`, `gemini-no-image`, `gemini-empty-image`, or `gemini-invalid-mime` respectively. All eight of these paths are covered by contract tests against a faked SDK client (see TESTING.md) — none of them can currently produce a revision marked `succeeded`.

## Mask strategy (Section 26)

Gemini's structured understanding output currently returns semantic surface labels + confidence, not per-pixel geometry (the `@google/genai` image-generation contract used here doesn't emit segmentation masks). Rather than block on a Gemini capability that doesn't reliably exist, masks are authored **manually** in the canvas (rectangle/brush/eraser tools) and stored as the same greyscale PNG format the deterministic renderer already understands. This satisfies Section 26's actual requirement — "if AI segmentation is unavailable or insufficient, provide manual tools" — without pretending a confidence score is a segmentation mask. If a future Gemini capability provides real per-pixel geometry, it would be converted into this same mask format at the `aiWorker.ts` boundary, and nothing downstream (layers, deterministic rendering, undo/redo, export) would need to change.
