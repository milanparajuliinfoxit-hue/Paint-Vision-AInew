# Paint AI Studio

An AI-first paint visualization workspace for paint dealers and sales reps: upload a house photo, describe the desired look in plain language, pick exact colors from your company's real paint catalog, and let AI generate a realistic visualization — which then becomes a fully editable canvas (masks, layers, manual recoloring, undo/redo) rather than a flat, locked-in image. The AI backend is pluggable: **Google Gemini** (cloud) or a **self-hosted local stack** (Ollama + Kimi K2 + a local diffusion service, no API key, no cloud cost) via `AI_PROVIDER=gemini|local`.

This is a greenfield project built from [`PAINT_AI_STUDIO_IMPLEMENTATION_REQUIREMENTS.md`](./PAINT_AI_STUDIO_IMPLEMENTATION_REQUIREMENTS.md). See that document for the full product/architecture spec this implementation follows.

## What's implemented

| Area | Status |
|---|---|
| Project creation, image upload, storage | ✅ Working, tested against a real MySQL-compatible database |
| Paint catalog (exact schema from spec) | ✅ Working — `paints.id` is the only valid color identity everywhere |
| Professional canvas (zoom/pan, rectangle/brush/eraser masks, eyedropper) | ✅ Working |
| Deterministic, catalog-driven recoloring (client preview + server export) | ✅ Working, same algorithm on both sides |
| Layers, undo/redo, revision history | ✅ Working |
| AI task orchestration (async, DB-backed queue) | ✅ Working |
| Gemini provider (image understanding + image generation) | ✅ Implemented against the real `@google/genai` SDK contract, with 8 mocked-HTTP-boundary contract tests | ⚠️ **Not yet exercised against the live Gemini API in this environment — no `GEMINI_API_KEY` was available.** See [GEMINI_INTEGRATION.md](./GEMINI_INTEGRATION.md). |
| Local provider (Ollama vision + local diffusion service + Kimi K2 intent parsing) | ✅ Implemented against real APIs, with 25 mocked-HTTP-boundary contract tests | ⚠️ **Not yet exercised on real hardware — no GPU in this environment.** See [LOCAL_AI_INTEGRATION.md](./LOCAL_AI_INTEGRATION.md). |
| Compare mode, export (PNG/JPG) | ✅ Working |
| Conversational iteration, object removal task types | ✅ Task types and prompt builder implemented; end-to-end AI generation quality unverified (same Gemini-key gap) |
| Production hardening (rate limiting, retries beyond one attempt, structured metrics/dashboards, backups) | ⚠️ Partial — see [PRODUCTION_READINESS.md](./PRODUCTION_READINESS.md) |

Nothing here is a mock standing in for a real feature. Where something is genuinely unverified (only the live Gemini call), it's called out explicitly instead of being presented as done — per the project's own rule: never claim AI capability from mocked tests alone.

## Repository layout

```
backend/               Node.js + TypeScript + Express API, MySQL, Gemini + local AI providers
  storage/             Local disk storage root for uploaded/generated images (dev default,
                        gitignored except a .gitkeep placeholder)
frontend/              React + TypeScript + Vite workspace UI (Konva canvas, Zustand, TanStack Query)
local-image-service/   Reference local diffusion (Stable Diffusion + ControlNet) microservice,
                        used when AI_PROVIDER=local
docker-compose.yml     MySQL 8 for local development
```

See [ARCHITECTURE.md](./ARCHITECTURE.md), [DATABASE.md](./DATABASE.md), [API.md](./API.md), [AI_PIPELINE.md](./AI_PIPELINE.md), [GEMINI_INTEGRATION.md](./GEMINI_INTEGRATION.md), [LOCAL_AI_INTEGRATION.md](./LOCAL_AI_INTEGRATION.md), [TESTING.md](./TESTING.md), [IMPLEMENTATION_PLAN.md](./IMPLEMENTATION_PLAN.md), and [PRODUCTION_READINESS.md](./PRODUCTION_READINESS.md) for details.

## Prerequisites

- Node.js 20+
- A MySQL 8-compatible database (MySQL 8, or MariaDB 10.11+ — this was developed and tested against MariaDB 10.11 in the sandboxed dev environment; both support the generated `hex_value` column and JSON columns the schema relies on)
- Either a Gemini API key (`AI_PROVIDER=gemini`, cloud) or Ollama + the local image service (`AI_PROVIDER=local`, self-hosted, see [LOCAL_AI_INTEGRATION.md](./LOCAL_AI_INTEGRATION.md)) — for AI features only, everything else works without either

## Getting started

### 1. Install dependencies

```bash
npm install
```

This installs both workspaces (`backend`, `frontend`) via npm workspaces.

### 2. Start a database

Using Docker (recommended if Docker is available in your environment):

```bash
docker compose up -d mysql
```

Or point `backend/.env` at any MySQL 8 / MariaDB 10.11+ instance you already have running.

### 3. Configure environment variables

```bash
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env
```

Edit `backend/.env` — at minimum confirm the `DB_*` values match your database. For AI features, either set `AI_PROVIDER=gemini` + `GEMINI_API_KEY`, or `AI_PROVIDER=local` + start Ollama and `local-image-service/` (see [LOCAL_AI_INTEGRATION.md](./LOCAL_AI_INTEGRATION.md)). Everything degrades gracefully without either configured — see below.

### 4. Run migrations and seed the catalog

```bash
npm run migrate
npm run seed   # optional: loads ~15 representative paint colors for local development
```

In production, `npm run seed` should be skipped or replaced with your real catalog import — the seed data is for local development convenience only, not a substitute for the dealer's actual `paints` table.

### 5. Run the app

```bash
npm run dev:backend    # http://localhost:4000
npm run dev:frontend   # http://localhost:5173
```

Open http://localhost:5173, create a project, and upload a house photo.

### What happens without any AI provider configured

The application is fully usable either way: project creation, upload, manual masking, catalog-driven recoloring, layers, undo/redo, revisions, compare, and export all work with zero dependency on any AI provider (this is a hard product requirement — see Section 27/48 of the spec: *AI is an accelerator, not the only editing mechanism*). AI tasks can still be submitted through the UI; they will queue and stay `queued` (never silently fail or fake a result) until a provider is configured and the worker picks them up.

## Running tests

```bash
npm run test:backend
```

74 tests: prompt-builder determinism, catalog resolution/rejection, the deterministic recolor engine, instruction sanitization, and a full integration suite (upload → project → revision → layers → catalog → history → AI task validation → export) run against a **real** database — not mocks. Two further suites mock only the transport boundary (the Gemini SDK client / `fetch`) to verify explicit failure handling for each provider (malformed responses, refusals, 401/403/429/500/timeout, unreachable service). See [TESTING.md](./TESTING.md).

## License

Internal project — no license file included; add one appropriate to your organization before distributing.
