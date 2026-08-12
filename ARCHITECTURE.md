# Architecture

## Guiding principle

**AI understands intent. The application controls business rules.** Gemini never becomes the database, the paint catalog, the editor, or the source of truth. Every color that ends up on a canvas traces back to a row in `paints`; every AI result is a *revision*, never a silent mutation of prior work; every AI failure is surfaced explicitly, never hidden behind a fake success.

## System overview

```
                         PAINT AI STUDIO
                                │
             ┌──────────────────┴──────────────────┐
             │                                     │
       CONVERSATIONAL AI                     EDITOR WORKSPACE
     (ConversationPanel, AI Task API)      (Canvas, Toolbar, Layers)
             │                                     │
       User intent + surface colors             react-konva canvas
             │                                  Zoom / pan / masks
       AiTaskService.enqueue()                  Deterministic recolor
             │                                     │
             ▼                                     │
     ai_tasks (DB-backed queue)                    │
             │                                     │
             ▼                                     │
       processNextAiTask() worker                  │
       ┌─────┴────────┐                            │
       │              │                            │
   CatalogService   RevisionsRepository             │
   (resolve colors)  (persist revision)             │
       │              │                            │
       └──────┬───────┘                            │
              ▼                                    │
   buildVisualizationPrompt()                       │
   (pure, deterministic, unit-tested)                │
              ▼                                    │
        Gemini Provider                              │
   (backend/src/ai/providers/gemini/**)               │
              ▼                                    │
   Response validation (never fake success)           │
              │                                    │
              ├──────────────► new Revision ────────┤
              │                                    │
              ▼                                    ▼
       detected_surfaces JSON            layers (mask + paint_id + opacity)
       (Stage B structured understanding)          │
                                                     ▼
                                          deterministicRenderer.ts
                                          (luminance-preserving blend,
                                           same algorithm client + server)
                                                     │
                                                     ▼
                                             Export (PNG / JPG)
```

## Backend layout

```
backend/src/
  config/env.ts              typed environment loader (single source of truth)
  db/pool.ts, migrate.ts     mysql2 pool + a minimal forward-only migration runner
  db/migrations/*.sql        one file per table, applied in filename order
  storage/storageService.ts  narrow interface (save/read/absoluteUrl/delete);
                              local-disk implementation today, S3-compatible
                              implementation later without touching a single caller
  repositories/              one class per table, no business logic
  services/
    catalog/                 the only place a paint_id is resolved to a color
    projects/, images/       project + upload lifecycle
    revisions/, layers/, history/
    render/deterministicRenderer.ts   Gemini-independent recoloring
    export/                  composes layers into a final PNG/JPG
    ai/
      aiTaskService.ts       validates + enqueues (never runs Gemini synchronously)
      aiWorker.ts            polls ai_tasks, calls the provider, persists a revision
                              on success, marks the task failed (with stage +
                              retryable) on any failure - never fabricates a revision
  ai/
    taskTypes.ts             the finite AI task vocabulary (Section 16)
    prompts/
      surfaceCategories.ts   the finite surface vocabulary (Section 38)
      sanitizeInstruction.ts treats user text as intent, flags override attempts
      buildVisualizationPrompt.ts   pure function: same inputs -> same prompt
    providers/
      provider.ts             AiProvider interface - the ONLY thing the rest of
                               the app is allowed to depend on
      gemini/                 the only place "@google/genai" may be imported
        geminiClient.ts       constructs the SDK client from GEMINI_API_KEY
        geminiVision.ts       image understanding + Gemini transport-error mapping
        geminiImage.ts        image generation + response validation
        geminiSchemas.ts      zod schema Gemini's JSON output must satisfy
        geminiProvider.ts     wires the three into the AiProvider interface
  controllers/, routes/       thin HTTP layer; all real logic lives in services
  middleware/                 validation (zod), centralized error mapping, async wrapper
```

### Why the Gemini boundary is isolated

Nothing outside `ai/providers/gemini/**` imports `@google/genai`, knows Gemini's endpoint shape, or parses a Gemini-specific response field. `aiWorker.ts` and `aiTaskService.ts` depend only on `AiProvider` (`understandImage`, `generateVisualization`). Swapping or adding a provider later means implementing that interface once - it does not touch routes, the database schema, the prompt builder, or the frontend. The spec is explicit that a second provider should **not** be built preemptively (Section 19/50), so only Gemini existed at first - but the seam has since been proven for real, not just in theory: a second provider (`ai/providers/local/**`, backed by Ollama + a local diffusion service, selected via `AI_PROVIDER=gemini|local`) was added later without touching `aiTaskService.ts`, `aiWorker.ts`, any route, the database schema, or the frontend beyond an optional convenience feature. See `LOCAL_AI_INTEGRATION.md`.

Note that the local provider's "understand" and "generate" steps are backed by *different* local models (a small vision model for understanding, a diffusion service for generation) - no single local LLM does both, which is exactly why the interface only ever assumed "some implementation can do these two things," not "one model does both." A third, self-hosted-text-only-LLM (Kimi K2) also entered the picture, but not through the `AiProvider` interface at all - it powers a separate, additive feature (free-text intent parsing) precisely because it can't satisfy either `AiProvider` method itself. That distinction - "can this model actually do the job this interface method requires" - is the main lesson from wiring up the second provider.

## Frontend layout

```
frontend/src/
  api/            typed fetch wrappers, one module per resource, zero business logic
  store/
    editorStore.ts    Zustand: active tool, brush size, active layer/surface,
                       viewport, compare mode - UI-only state, never server data
    historyStore.ts   client-side undo/redo command stack (redo/undo thunks that
                       call the API and invalidate queries)
  lib/
    deterministicRecolor.ts   client-side mirror of the backend's recolor
                               algorithm, so live editing preview and the final
                               server export produce visually consistent results
    maskCanvas.ts              mask authoring helpers (rectangle/brush/erase),
                               PNG semantics identical to what the backend expects
  components/
    upload/UploadArea.tsx
    catalog/CatalogPanel.tsx           search, product-line filter, favorites,
                                        recently used, keyboard-navigable swatches
    workspace/
      TopBar.tsx, AIWorkspace.tsx      overall three-pane layout (Section 14)
      ConversationPanel/               instruction composer + AI task history,
                                        each entry is an actionable image operation
      CanvasWorkspace/Canvas.tsx       react-konva stage: zoom/pan, rectangle/
                                        brush/eraser mask tools, eyedropper
      Inspector/                       tabbed: Surfaces, Catalog, Layers,
                                        Revisions, Compare
  pages/
    HomePage.tsx, ProjectWorkspacePage.tsx   data loading + orchestration; this
                                              is the only place that wires
                                              TanStack Query results into the
                                              components above
```

### State ownership (Section 35)

- **TanStack Query** owns everything that lives in the database: projects, assets, revisions, layers, the paint catalog, AI tasks.
- **Zustand** owns everything that is purely a UI/editor concern and would be meaningless to persist: selected tool, brush size, current zoom/pan, which surface/layer is "active" in the inspector, compare mode.
- Undo/redo is a **client-side command stack** on top of the database's own append-only `history_entries` audit log — the stack stores small `{redo, undo}` thunks that call the real API (e.g. "recolor layer 4 back to paint 101") so the browser tab is disposable; the durable audit trail lives server-side regardless of what the browser remembers.

## The two representations (Section 9)

1. **AI visualization** — a Gemini-generated image, stored as a revision's `result_path`. Presentation-quality, but not editable pixel-by-pixel by the app.
2. **Editable visualization state** — the `layers` table: each row is `{surface_key, paint_id, mask_path, opacity, visible, locked, z_index}`. The canvas renders the base image plus every visible layer, recolored deterministically. This is what undo/redo, manual recoloring, and export actually operate on.

An AI visualization becomes editable the moment its revision exists: the dealer can immediately create/adjust layers against it exactly as they would against the original upload. Nothing in the data model treats an AI result as more "final" than a manually edited one - both are just revisions.

## Deterministic rendering (Section 28)

`backend/src/services/render/deterministicRenderer.ts` and its client mirror `frontend/src/lib/deterministicRecolor.ts` implement the same algorithm: for every masked pixel, keep the pixel's original luminance and replace its hue/chroma with the target catalog color, blended by `maskAlpha * layerOpacity`. This preserves highlights, shadows, and texture instead of flattening the surface to a solid color, and — critically — it is **pure and deterministic**: the same `(image, mask, color, opacity)` always produces the same output. Manual recoloring never calls Gemini; only AI-task requests do.

## Async AI processing (Section 34)

`POST /api/projects/:id/ai/tasks` never calls Gemini inline. It validates the request (task type, catalog color resolution, rate limit, idempotency key), inserts a `queued` row into `ai_tasks`, and returns `202 Accepted` immediately. A background worker loop (`startAiWorkerLoop`, started from `index.ts` only when `GEMINI_API_KEY` is configured) polls for queued tasks, claims one at a time with an atomic `UPDATE ... WHERE status = 'queued'`, and processes it. This is intentionally a simple DB-backed queue, as the spec directs (Section 34) — a production deployment under real load should swap the queue implementation (e.g. BullMQ/Redis) behind `AiTasksRepository` without changing `AiTaskService` or the worker's processing logic.
