# API Reference

Base URL: `http://localhost:4000/api` (configurable via `VITE_API_BASE_URL` on the frontend, `PORT`/`CORS_ORIGIN` on the backend).

All responses are JSON of the shape `{ "data": ... }` on success, or `{ "error": { "code", "message", "retryable", "details"? } }` on failure. File uploads use `multipart/form-data`. Generated/uploaded images are served statically from `/files/<relative-path>` (the same relative path stored in `original_path` / `result_path` / `mask_path` columns).

## Error codes

| Code | HTTP | Meaning |
|---|---|---|
| `VALIDATION_ERROR` | 400 | Request failed schema validation, or referenced a paint ID / surface key that doesn't resolve |
| `NOT_FOUND` | 404 | Project / revision / paint / layer / task doesn't exist |
| `CONFLICT` | 409 | e.g. attempting to recolor a locked layer |
| `RATE_LIMITED` | 429 | AI task rate limit exceeded (project-level and IP-level) |
| `UPSTREAM_UNAVAILABLE` / `UPSTREAM_INVALID_RESPONSE` | varies | Reserved for upstream (Gemini) failure surfacing at the HTTP layer |
| `INTERNAL_ERROR` | 500 | Unexpected server error |

## Projects

```
POST   /projects                  { name }                          -> Project
GET    /projects                                                    -> Project[]
GET    /projects/:id                                                -> Project
PATCH  /projects/:id              { name?, status? }                -> Project
DELETE /projects/:id                                                -> 204
```

## Assets

```
POST /projects/:id/assets         multipart, field "image"          -> { asset, initialRevision }
GET  /projects/:id/assets                                           -> Asset[]
```
Upload validates MIME type (`image/jpeg`, `image/png`, `image/webp` only), size (`MAX_UPLOAD_BYTES`, default 15MB), and max dimension (`MAX_IMAGE_DIMENSION`, default 4096px), and always creates the project's initial revision (`task_type: "upload"`, label "Original upload") in the same request.

## Catalog

```
GET /paints                       ?productLine=jotashield           -> Paint[]
GET /paints/search                ?q=adagio                         -> Paint[]
GET /paints/:id                                                     -> Paint
```
`productLine` filters on the corresponding boolean column (`jotashield`, `majestic`, `brightshine`, `colorfuleco`, `tenprotect`, `sevenprotect`, `surprised`).

## Revisions

```
GET /projects/:id/revisions                                         -> Revision[]
GET /projects/:id/revisions/:revisionId                             -> Revision & { surfaceColors }
```

## AI tasks

```
POST /projects/:id/ai/tasks
  { taskType, sourceRevisionId, instruction?, surfaceColors?, idempotencyKey? }
  -> 202 { taskId, status: "queued" }

GET  /projects/:id/ai/tasks/:taskId                                  -> AiTask
GET  /projects/:id/ai/tasks                                          -> AiTask[]
```

`taskType` is one of the finite vocabulary in `backend/src/ai/taskTypes.ts`: `understand`, `prepare`, `remove-objects`, `visualize-paint`, `change-color`, `restore`. `surfaceColors` maps surface keys (see below) to `paints.id` — any ID that doesn't resolve to a real, non-deleted catalog row is rejected with `VALIDATION_ERROR` **before** a task is even queued, so an invalid color never reaches Gemini. `visualize-paint` and `change-color` require at least one surface color.

This endpoint never runs Gemini synchronously — it validates, rate-limits (`AI_TASK_RATE_LIMIT_PER_HOUR` per project, plus a `10 req/min` transport-level limiter), checks `idempotencyKey` for an existing task to avoid duplicate double-click submissions, and returns immediately. Poll `GET .../ai/tasks/:taskId` for `status: "queued" | "processing" | "succeeded" | "failed"`. On `"failed"`, `failure_stage`, `error_message`, and `retryable` are always populated — the client is expected to show the real reason, not a generic error (Section 47).

### Surface keys
`primary_wall`, `trim`, `door`, `window`, `roof`, `balcony`, `railing`, `column`, `ceiling`, `gate`, `compound_wall`, `other`.

## Layers

```
GET    /projects/:id/layers                                          -> Layer[]
POST   /projects/:id/layers      { revision_id, surface_key, paint_id, mask_path?, opacity?, ... } -> Layer
PATCH  /projects/:id/layers/:layerId  { projectId, paint_id?, visible?, mask_path? }                -> Layer
DELETE /projects/:id/layers/:layerId  { projectId }                                                 -> 204
```
`paint_id` (when provided, on create or via PATCH) must resolve through the catalog or the request is rejected with 404 — the same enforcement point as AI tasks.

## Masks

```
POST /projects/:id/masks         multipart, field "mask" (PNG)       -> { maskPath, url }
```
Masks are greyscale PNGs: black background, white = fully painted, matching exactly how `deterministicRenderer.ts` interprets mask pixel values. Upload a mask first, then `PATCH` a layer's `mask_path` to attach it.

## History

```
GET  /projects/:id/history                                           -> HistoryEntry[]
POST /projects/:id/history        { actionType, payload }             -> HistoryEntry
```
Layer/mask mutations append to this log automatically server-side; the `POST` endpoint exists for the rare case of client-only actions that still need a durable audit trail.

## Export

```
POST /projects/:id/export         { revisionId, format: "png"|"jpg" } -> binary image
```
Composites the given revision's base image with every visible layer's mask/color/opacity via the deterministic renderer — this is always the **current editable state**, never a cached/stale AI image (Section 41).

## Not yet implemented

- PDF / branded-proposal export (spec explicitly defers this past the core workflow — Section 41, Section 50).
- Authentication/authorization endpoints — the spec explicitly says not to build this before the core workflow works (Section 50); every endpoint above is currently unauthenticated and assumes a trusted single-tenant deployment or a reverse-proxy auth layer in front of it. **Do not deploy this publicly without adding an auth layer first** — see PRODUCTION_READINESS.md.
