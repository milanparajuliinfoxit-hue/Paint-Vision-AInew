# Gemini Integration

## Status: implemented against the real SDK contract, not yet exercised live

This is the single most important caveat in the whole project, stated as directly as possible: **no request in this codebase's history has ever reached the real Gemini API.** The sandboxed environment this was built in had no `GEMINI_API_KEY` available and no path to obtain one. Everything below this line was built to the real, documented `@google/genai` contract and verified as thoroughly as possible *without* a live key — but "thoroughly tested against a mocked SDK boundary" and "confirmed working against the live API" are different claims, and only the first one is true right now.

Per the project's own rules (Section 45, Section 54): *"At least one controlled real call must be run before claiming Gemini integration works,"* and *"never call a feature 'working' because a mocked test passes."* This document exists so that gate is visibly still open, not quietly assumed closed.

### What *is* verified

- **Package**: `@google/genai` (the current official Google Gen AI SDK), installed and type-checked against the real published type definitions — not a hand-rolled interface.
- **Client construction** (`geminiClient.ts`): `new GoogleGenAI({ apiKey })`, isolated to a single file.
- **Request shape** (`geminiVision.ts`, `geminiImage.ts`): `client.models.generateContent({ model, contents: [{ role: "user", parts: [{ text }, { inlineData: { mimeType, data: base64 } }] }], config: { responseMimeType, responseSchema } })` — this matches the documented multimodal content + structured-output contract.
- **Response parsing and validation**: 8 contract tests (`backend/tests/gemini/geminiContract.test.ts`) construct a fake object shaped exactly like the real SDK's return value (`{ text }` for `generateContent` text responses; `{ candidates: [{ finishReason, content: { parts: [{ inlineData }] } }] }` for image responses) and confirm the code correctly accepts valid shapes and explicitly rejects every failure shape: empty response, malformed JSON, schema mismatch, no candidates, text-only refusal, safety refusal, empty image payload, and HTTP-style 401/403/429/500/timeout errors mapped to the right `failure_stage` and `retryable` flag.
- **End-to-end task lifecycle without a key**: the integration test suite and a live manual browser session (see TESTING.md) both confirm that submitting an AI task with no `GEMINI_API_KEY` configured correctly leaves the task in `status: "queued"` forever rather than crashing, hanging the request, or fabricating a result — because `index.ts` only starts the worker loop when a key is present.

### What is *not* verified

- Whether `gemini-2.5-flash` (configured as `GEMINI_VISION_MODEL`) actually returns useful, schema-conforming structured surface data for a real house photo.
- Whether `gemini-2.5-flash-image` (configured as `GEMINI_IMAGE_MODEL`) actually returns an image at all for a real visualization prompt, and if so, whether that image preserves architecture/geometry/lighting as instructed.
- Real latency, real token/image cost, real rate-limit behavior, and whether the exact model IDs above are still the correct/current ones by the time this is read — Gemini model availability changes over time and must be reconfirmed against Google's current documentation before relying on these defaults.
- The Section 45 "real-image acceptance tests" (simple front-facing house, angled house, multi-story, balcony-heavy, railings, compound wall/gate, cluttered environment, partially constructed) have not been run even once, because none of them can run without a key.

## How to close this gap

1. Obtain a Gemini API key from Google AI Studio / Vertex AI.
2. Set `GEMINI_API_KEY` in `backend/.env` (never commit it, never send it to the frontend — it is read only in `backend/src/config/env.ts` and used only inside `backend/src/ai/providers/gemini/**`).
3. Restart the backend — `index.ts` will log `"AI worker started (Gemini provider configured)."` instead of the warning about a missing key.
4. Run the **Gate 3 check**: create a project, upload a real house photo, submit an `understand` task, and confirm a revision is created with a non-empty, plausible `detected_surfaces` array. If it fails, `ai_tasks.error_message` and `failure_stage` will say exactly why (auth, quota, malformed response, etc.) — that's the point of the validation layer in `AI_PIPELINE.md`.
5. Run the **Gate 4 check**: submit a `visualize-paint` task with 1-2 real catalog colors and a short instruction, and confirm a real image comes back and renders correctly in the canvas.
6. Only after both of those succeed with a real photo should this document's top section be updated to say the integration is confirmed working — and even then, run the broader real-image acceptance matrix from Section 45 before trusting the visualization *quality*, not just its plumbing.
7. If the currently configured model IDs (`gemini-2.5-flash`, `gemini-2.5-flash-image`) return `404`/`model not found` errors, check Google's current model list — these were the correct identifiers as of this project's build time but Gemini model names and availability change.

## Model configuration

| Env var | Default | Purpose |
|---|---|---|
| `GEMINI_API_KEY` | *(unset)* | Required for any AI feature to run; backend-only |
| `GEMINI_VISION_MODEL` | `gemini-2.5-flash` | Used for `understand` tasks (structured JSON output) |
| `GEMINI_IMAGE_MODEL` | `gemini-2.5-flash-image` | Used for `prepare`, `remove-objects`, `visualize-paint`, `change-color` |

Both are overridable per-deployment without a code change.

## Provider isolation reminder

If you ever find yourself importing `@google/genai` outside `backend/src/ai/providers/gemini/**`, that's a violation of the architecture described in ARCHITECTURE.md and Section 20 of the spec — stop and route the change through the `AiProvider` interface instead.
