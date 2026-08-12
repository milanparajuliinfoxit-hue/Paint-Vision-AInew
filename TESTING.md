# Testing

## Summary

```
npm run test:backend
```

**74 tests, 10 files, all passing**, run against a **real MariaDB 10.11 database** (see DATABASE.md for why MariaDB rather than MySQL 8 in this sandbox) — not an in-memory or mocked persistence layer. No test in this suite fabricates a Gemini or local-provider success; the contract test suites exist specifically to prove the opposite (see below).

Frontend: no automated test suite was added (out of scope for this session's budget — see IMPLEMENTATION_PLAN.md), but every core user flow was driven end-to-end through a real Chromium browser via Playwright during development, against the real backend and real database, with the browser's console/page-error stream captured and confirmed empty on each run. That is real verification, not a claim without evidence, but it is manual/scripted-once rather than a checked-in regression suite — a real gap, listed as such in PRODUCTION_READINESS.md.

## Backend test breakdown

### Unit tests (`backend/tests/unit/`)

- **`promptBuilder.test.ts`** (8 tests) — `buildVisualizationPrompt` determinism (identical inputs -> byte-identical output), presence of catalog color IDs/names/hex in the built prompt, presence of preservation + anti-invention restrictions, correct metadata (`resolvedPaintIds`, `surfaceKeys`), override-attempt detection and neutralization, task-type differentiation.
- **`sanitizeInstruction.test.ts`** (5 tests) — length truncation at 800 chars, control-character stripping, override-phrase flagging, normal instructions not flagged, null/undefined safety.
- **`catalogService.test.ts`** (4 tests) — `resolveSurfaceColors` against a mocked repository: resolves real IDs correctly, **rejects a nonexistent paint ID** (proving the "never invent a color" rule is enforced in code, not just documentation), rejects an empty selection, rejects a partially-invalid selection.
- **`deterministicRenderer.test.ts`** (5 tests) — run against the real `sharp` library, not a mock: byte-identical output for identical inputs (determinism), pixels outside a zero-mask are untouched, full-opacity full-mask recoloring shifts the dominant channel correctly, opacity produces a genuine partial blend, a `null` mask applies uniformly.

### Gemini contract tests (`backend/tests/gemini/geminiContract.test.ts`, 14 tests)

These mock **only the SDK transport boundary** (`client.models.generateContent`) — the same seam the real HTTPS call sits behind — exactly as Section 45 specifies ("mock only the HTTP boundary"). They prove the code fails **explicitly and correctly** for every non-success shape Gemini could plausibly return:

| Scenario | Expected outcome |
|---|---|
| Well-formed structured understanding JSON | Parsed successfully |
| Empty/text-only response | `AiProviderError`, stage `gemini-empty-response` |
| Malformed JSON | stage `gemini-malformed-response` |
| JSON that doesn't match the schema | stage `gemini-schema-mismatch` |
| HTTP 401 | stage `gemini-auth`, `retryable: false` |
| HTTP 429 | stage `gemini-rate-limited`, `retryable: true` |
| HTTP 500 | stage `gemini-unavailable`, `retryable: true` |
| Valid inline image candidate | Accepted, bytes returned |
| No candidates | stage `gemini-no-candidate` |
| Text-only (no image part) | stage `gemini-no-image` |
| `SAFETY` finish reason | stage `gemini-refusal`, `retryable: false` |
| Empty image payload (present but zero-length) | stage `gemini-empty-image` |
| Generic transport/timeout error | stage `gemini-transport-error`, `retryable: true` |
| HTTP 403 | stage `gemini-auth`, `retryable: false` |

No test in this file, or anywhere else in the suite, asserts that Gemini returns a *successful* image for a *real* request — that would require the live API key this environment doesn't have (see GEMINI_INTEGRATION.md).

### Local provider contract tests (`backend/tests/local/`, 25 tests)

Same discipline, applied to the local (Ollama + local diffusion service + Kimi K2) provider. These mock only the transport boundary - `global.fetch` via `vi.stubGlobal`, the actual seam `ollamaClient.ts` and `localImage.ts` make real HTTP calls through - not the application logic around them.

- **`ollamaClient.test.ts`** (7 tests) — the raw Ollama HTTP wrapper: success, model-not-found (404 -> non-retryable, tells you the `ollama pull` command), rate-limited (429), server error (500), connection refused (Ollama not running), non-JSON body, missing `response` field.
- **`localVision.test.ts`** (4 tests) — `understandImageWithOllama`: well-formed structured JSON accepted, malformed JSON rejected, schema-mismatched JSON rejected, missing `surfaces` defaults to `[]` rather than failing.
- **`localImage.test.ts`** (7 tests) — `generateVisualizationWithLocalService`: valid image accepted, service unreachable, 500 server error, a 4xx rejection's own `error` message is surfaced verbatim, no image returned, empty image payload, invalid mime type.
- **`intentParserService.test.ts`** (7 tests) — the Kimi K2 free-text parser, and critically **the catalog re-resolution step**: an exact color-name match resolves to the real `paint_id`; an **ambiguous** match (multiple catalog colors could fit "blue") is marked `unresolvedMentions` rather than guessing; a color with no catalog match at all is marked unresolved; an unrecognized surface key never even reaches the catalog search; malformed JSON and schema mismatches from Kimi K2 both fail explicitly; empty instruction text is rejected before Kimi K2 is called at all.

Same rule as the Gemini suite: nothing here asserts a real vision model or a real diffusion service actually produces good output for a real photo - that requires real hardware this environment doesn't have (see LOCAL_AI_INTEGRATION.md).

### Integration tests (`backend/tests/integration/projectFlow.test.ts`, 12 tests)

One continuous scenario against a freshly created, freshly migrated database (`paint_ai_studio_test`, dropped and recreated in `beforeAll`):

1. Catalog lists real seeded paints with correctly derived `hex_value`.
2. Create a project.
3. Upload a real (in-memory-generated, via `sharp`) PNG — asset + initial revision created together.
4. Reject an unsupported file type (`text/plain`) with `VALIDATION_ERROR`.
5. Revisions list contains exactly the initial upload revision.
6. Create a layer bound to a real catalog `paint_id`.
7. **Reject** a layer creation referencing a nonexistent `paint_id` with `404`.
8. Recolor the layer to a different real catalog color; confirm a `layer-recolor` entry appears in `history_entries`.
9. **Reject** an AI task whose `surfaceColors` references a nonexistent `paint_id` with `400` — before it would ever reach a queue, let alone Gemini.
10. Successfully queue a valid AI task; confirm it stays `status: "queued"` (no `GEMINI_API_KEY` in the test environment — this is deliberate, not an oversight: it proves the system degrades correctly rather than crashing or faking success).
11. Export the current revision state as a real PNG (`Content-Type: image/png`, non-empty body).
12. Archive the project.

## Frontend manual/scripted verification

Performed with Playwright driving the pre-installed Chromium against the real dev servers (`npm run dev:backend` + `npm run dev:frontend`) and the real MariaDB instance, with `page.on("console")`/`page.on("pageerror")` asserted empty after each run:

1. Home page loads, title renders, project creation flow works.
2. Upload flow: drag/select a photo, workspace transitions from "Upload a house photo" to the three-pane AI workspace.
3. Catalog tab: real seeded swatches render with correct hex backgrounds, search/product-line filter work, selecting a swatch assigns it to the active surface and creates a layer.
4. **Found and fixed a real bug this way**: the canvas toolbar was initially unclickable because the Konva `<canvas>` element was stacking above it (no `z-index`) — caught by a Playwright click timeout, fixed by adding `zIndex: 10` to `Toolbar.tsx`/`ZoomControls.tsx`, then re-verified.
5. Layers tab: selecting a layer, switching to the Rectangle tool, and dragging on the canvas correctly uploads a real mask PNG (`POST /projects/:id/masks` → `201`), attaches it to the layer, and the composite preview updates to show the recolor confined to the drawn rectangle instead of the full surface — confirmed visually via screenshot, not just via network status codes.
6. Conversation panel: submitting an AI task correctly calls `POST /ai/tasks`, receives `202 { status: "queued" }`, and renders a `QUEUED` badge in the task history — never a fake success.
7. Export: `POST /export` returns `200` with `Content-Type: image/png`.

Screenshots from this session are not checked into the repository (they were verification artifacts, not product assets); re-run the same flow manually or re-create a Playwright script following the steps above to reproduce.

## What to add before this is a durable regression suite

- A frontend component/E2E test suite (Vitest + Testing Library for components; Playwright for the flows above) checked into the repo and wired into CI — currently these flows are verified-but-not-automated.
- A live Gemini contract test, run manually/rarely against the real API (not in CI, to avoid cost/flakiness) as the Section 45 "real API tests" gate, once a key is available.
- The Section 45 real-image acceptance matrix (8 house photo categories) once Gemini visualization is live.
