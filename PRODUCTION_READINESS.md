# Production Readiness

Honest gate-by-gate status (Section 46) plus what remains before a public production deployment.

## Quality gates

### Gate 1 — Foundation: ✅ Met
Project creation, upload, storage, catalog, canvas all work, verified against a real database and a real browser session.

### Gate 2 — Manual editing: ✅ Met
Masks, layers, catalog recoloring, undo/redo, export all work and were verified to work **with zero Gemini dependency**, per the spec's explicit requirement that this phase must work standalone.

### Gate 3 — Gemini understanding: ⚠️ Partially met
Real, non-mocked `@google/genai` SDK integration exists and its response-handling is contract-tested against every failure mode. **Not met**: a real API call has not been made (no key available in this environment). See GEMINI_INTEGRATION.md.

### Gate 4 — Gemini visualization: ⚠️ Partially met
Same status as Gate 3 — real integration code, contract-tested failure handling, catalog-controlled prompt construction, but no live-API confirmation.

### Gate 5 — Editable AI result: ✅ Met
Because AI-generated revisions and manually created revisions flow through the exact same `layers`/`masks`/`recolor` pipeline (there is no separate "AI result viewer" that bypasses the editor), this gate is met by construction rather than by a feature built specifically to satisfy it. Verified with a manually-created revision in the browser session; would apply identically to a Gemini-produced revision once Gate 3/4 are closed.

### Gate 3b / 4b — Local provider (Ollama + Kimi K2 + local diffusion): ⚠️ Partially met
Same shape as Gates 3/4, for the alternative self-hosted path added later (`AI_PROVIDER=local`): real HTTP contracts against Ollama and a real `diffusers` reference service, 25 contract tests covering every failure mode identified so far (unreachable service, model not pulled, malformed/schema-mismatched responses, service errors). **Not met**: no real GPU in this environment, so nothing here has been run against real hardware or a real house photo. See LOCAL_AI_INTEGRATION.md. One real bug was caught and fixed while wiring this up even without a live model: `AiProviderError` thrown from a synchronous route (the new intent-parser endpoint) wasn't handled by the Express error middleware and degraded to a generic 500 - fixed in `middleware/errorHandler.ts`, now returns a proper `502` with the real message and `retryable` flag, and confirmed live in a real browser session against an intentionally-unreachable Ollama instance.

### Gate 6 — Production hardening: ⚠️ Partially met — see below

## What's already in place

- **Rate limiting**: per-project hourly cap (`AI_TASK_RATE_LIMIT_PER_HOUR`, default 30) checked in `AiTaskService`, plus a transport-level `10 req/min` limiter (`express-rate-limit`) on the AI task creation route.
- **Idempotency**: `idempotencyKey` on AI task creation — a duplicate key within the same project returns the existing task instead of creating a second one, directly preventing the "accidental repeated generation from double-clicks" failure mode called out in Section 43.
- **Input validation everywhere**: every route validates params/body with `zod` before the controller runs; every paint/surface/revision reference is existence-checked; upload MIME type, size, and dimensions are all enforced server-side.
- **Explicit failure handling**: no code path in the AI pipeline can produce a `succeeded` task/revision from a failed or malformed Gemini response — verified by 14 contract tests (see TESTING.md).
- **Structured logging**: `pino` with request logging (`pino-http`) and a redaction list covering API keys and raw image bytes (`backend/src/utils/logger.ts`) — satisfies Section 44's "never log API keys / full image payloads" rule.
- **Secrets isolation**: `GEMINI_API_KEY` is read once in `config/env.ts`, used only inside the Gemini provider files, and never serialized into any HTTP response reachable by the frontend.
- **Image size protection**: `MAX_UPLOAD_BYTES` and `MAX_IMAGE_DIMENSION` are enforced before any processing happens, bounding both storage and (once live) Gemini request cost.
- **Async processing**: AI generation never blocks an HTTP request thread; a `202 Accepted` + polling pattern is used throughout.
- **Dependency hygiene**: `npm audit` was run and acted on during development — `multer` was upgraded from the vulnerable 1.x line to 2.x, `sharp` pinned to a patched libvips version, and a transitive `uuid` vulnerability in a Google SDK dependency (`gaxios`) was resolved via a root-level `overrides` entry. `npm audit` reports 0 vulnerabilities as of this writing.

## What's genuinely missing before a public production deployment

Listed plainly rather than glossed over:

1. **No authentication or authorization.** Every endpoint is open. This was a deliberate Section 50 compliance decision ("don't build complex... authentication before the primary workflow works"), not an oversight — but it is a hard blocker for any deployment reachable outside a trusted network. Add an auth layer (session/JWT + project ownership checks in every service method) before exposing this beyond localhost/an internal network.
2. **Retry policy is single-attempt.** A failed AI task (e.g. a transient 500 or rate-limit from Gemini) is marked `failed` with `retryable: true` and the *user* can retry from the UI, but there is no automatic backoff-retry inside the worker itself. For a production deployment, consider adding N automatic retries with exponential backoff for `retryable: true` failures before surfacing to the user.
3. **Single-process, single-worker queue.** `ai_tasks` claiming uses an atomic `UPDATE ... WHERE status='queued'`, which is safe for concurrent workers, but there's no supervisor restarting the worker loop if the Node process crashes mid-task — a task claimed as `processing` when the process dies would need a manual/cron-based sweep to requeue it. For real load, migrate `AiTasksRepository`'s queue semantics to BullMQ/Redis (the interface was deliberately kept narrow enough to support this — see ARCHITECTURE.md).
4. **No storage lifecycle management.** Uploaded originals and every AI-generated image are kept forever on local disk with no cleanup policy, no S3-compatible backend, and no CDN. `StorageService` is an interface specifically so this can change without touching callers, but the actual S3 implementation doesn't exist yet.
5. **No backup strategy** for the database or the local storage directory has been configured — this is infrastructure/ops work outside this codebase's scope, but it's a real prerequisite for production.
6. **No metrics/dashboards.** Structured logs exist (task_id, project_id, task_type, provider, duration, status, failure_stage, retryable — matching Section 44's field list exactly), but nothing currently ships them to Prometheus/Datadog/etc. or renders a dashboard.
7. **No cost tracking.** Section 43 asks for "task cost metadata" exposure; the plumbing to record it (provider/model are stored per revision and per task) exists, but actual token/image cost accounting from Gemini's response is not implemented, since no live response has ever been observed to know its exact shape.
8. **Frontend has no automated regression suite** (see TESTING.md) — a CI pipeline currently can't catch a UI regression the way it catches a backend one.
9. **CORS is currently permissive by config** (`CORS_ORIGIN`, single origin, defaults to the local dev server) — fine for one deployment target, should be reviewed for your actual production origin(s).
10. **Multi-tenancy / ownership** is not modeled — there's no `user_id` or `organization_id` anywhere in the schema. Every project is visible to every caller. This is the same gap as #1 and should be solved together.
11. **Local provider has no request queue or auth of its own.** `local-image-service/` processes one `/generate` call at a time against a single GPU with no concurrency control and no authentication - fine for one dealer testing locally, not for concurrent production traffic or any network-reachable deployment. See that service's README "Known limitations" section before relying on it beyond a demo.

## Recommended order to close these before going live

1. Add authentication + per-project ownership checks (closes #1 and #10 together).
2. Point `StorageService` at S3-compatible storage and add a retention/cleanup policy (#4).
3. Add automatic retry-with-backoff for `retryable` AI task failures (#2).
4. Stand up metrics shipping from the existing structured logs (#6), plus a stale-`processing`-task sweep (#3).
5. Run the Section 45 real-image acceptance matrix once a Gemini key is available, and only then treat Gates 3/4 as fully closed.
6. Add a frontend test suite and wire both suites into CI (#8).
7. Confirm a database + storage backup policy is in place at the infrastructure layer (#5).
