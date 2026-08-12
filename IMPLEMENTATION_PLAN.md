# Implementation Plan & Status

This tracks the spec's own phase breakdown (Section 49) and immediate implementation order (Section 53) against what actually exists in this repository, so status can be checked against the plan rather than taken on faith.

## Phases (Section 49)

| Phase | Scope | Status |
|---|---|---|
| 1. Foundation | Repo, React/Vite app, backend, MySQL, migrations, projects, upload, catalog integration, storage | ✅ Done, tested against a real database |
| 2. Professional canvas | Zoom/pan, image rendering, layers, masks, manual selection, catalog color application, undo/redo, save — **works without Gemini** | ✅ Done, verified in a real browser session |
| 3. AI workspace | Task composer, task model, revision model, conversation history, task status, Gemini provider boundary | ✅ Done |
| 4. Gemini house understanding | Image understanding, semantic surface extraction, structured response validation, surface grouping; editor not blocked on this | ✅ Code complete, response validation unit-tested against a faked SDK boundary; ⚠️ never run against the live API (no key available — see GEMINI_INTEGRATION.md) |
| 5. Gemini visualization | Catalog-aware prompt builder, image generation, revision persistence, result viewer, compare mode | ✅ Code complete and unit/contract tested; ⚠️ same live-API gap as Phase 4 |
| 6. AI → editable workspace | Generated result import, surface mapping, masks, editable layers, catalog recoloring, manual refinement | ✅ Done — every AI-generated revision is immediately editable through the same layer/mask/recolor pipeline as a manual edit, by construction (Section 9's two representations share one editor) |
| 7. Conversational iteration | Multi-turn refinement ("change only the trim," parent-revision chaining) | ✅ Data model and task types fully support it (`parent_revision_id`, `change-color` task type, `sourceRevisionId` on every AI task); ⚠️ the *quality* of Gemini honoring "keep everything else unchanged" is unverified without a live key |
| 8. Object removal | `remove-objects` task type, instruction-driven object selection, AI cleanup, comparison | ✅ Task type, prompt builder branch, and revision plumbing implemented; ⚠️ unverified against live Gemini |
| 9. Production hardening | Rate limiting, retries, idempotency, size limits, security, logging, metrics, job recovery, storage cleanup, backups, comprehensive tests | ⚠️ Partial — see PRODUCTION_READINESS.md for the honest breakdown |

## Immediate implementation order (Section 53) — what was actually done, in order

1. ✅ New project structure (`backend/`, `frontend/` npm workspaces)
2. ✅ Database + migrations (8 tables, applied and verified against a live MariaDB instance)
3. ✅ `paints` catalog integration (exact schema from spec, generated `hex_value` verified live)
4. ✅ Project + image upload (validated MIME/size/dimensions, initial revision auto-created)
5. ✅ Canvas (react-konva, zoom/pan/fit-to-screen, verified in a real browser)
6. ✅ Masks and manual tools (rectangle, brush, eraser, eyedropper — verified end-to-end including a real bug found and fixed during manual testing, see TESTING.md)
7. ✅ Deterministic catalog recoloring (luminance-preserving blend, identical algorithm client + server, unit tested)
8. ✅ Undo/redo and persistence (client command stack + server `history_entries` audit log)
9. ✅ Revision model (parent chains, task type, status, failure metadata)
10. ✅ AI task orchestration (DB-backed queue, async worker, rate limiting, idempotency)
11. ✅ Gemini provider (real `@google/genai` SDK, isolated to `ai/providers/gemini/**`)
12. ✅ Controlled prompt generation (pure, deterministic, unit tested)
13. ⚠️ Real Gemini understanding test — **not run**, no API key available in this environment
14. ⚠️ Real Gemini image-generation test — **not run**, same reason
15. ✅ AI result → editable workspace (by construction — see Phase 6 above)
16. ✅ Conversational iteration (data model + task types; quality unverified per #13/#14)
17. ✅ Object removal (task type + prompt branch; unverified per #13/#14)
18. ✅ Compare/export (slider, side-by-side, PNG/JPG export)
19. ❌ Real-image quality evaluation — blocked entirely on #13/#14
20. ⚠️ Production hardening — partial, see PRODUCTION_READINESS.md

## What was deliberately not built (Section 50 compliance check)

- No second AI provider was implemented — only Gemini, with a real (not aspirational) interface seam. ✅ compliant
- Segmentation was **not** made a prerequisite for visualization — `visualize-paint` works from upload + intent + catalog selections alone. ✅ compliant
- Gemini cannot introduce a business color — every color reference is a `paint_id` FK-checked against `paints`, enforced in `CatalogService`, tested directly. ✅ compliant
- The Gemini API key is never sent to or reachable from the frontend — read only in `backend/src/config/env.ts`, used only inside `backend/src/ai/providers/gemini/**`. ✅ compliant
- Nothing is flattened into a single JPEG as the only representation — the `layers` table is the durable editable state; export is a read-time composite, not the stored truth. ✅ compliant
- The canvas and manual editing are not optional/secondary — Phase 2 was built and fully verified to work with zero Gemini dependency, per the spec's Section 27/48 rule. ✅ compliant
- No PDF/branded-proposal export was built. ✅ compliant (explicitly deferred by spec)
- No authentication/authorization system was built. ✅ compliant with Section 50 ("don't build complex... authentication before the primary workflow works") — but this means the current build is **not production-deployable as-is on a public network**; see PRODUCTION_READINESS.md.
- No AI capability is claimed based only on mocked tests — this document and GEMINI_INTEGRATION.md say explicitly, in multiple places, that live Gemini verification has not happened.

## Honest gaps vs. the full spec

- **Lasso, polygon, and magic-wand selection tools** (Section 11) were not implemented — only rectangle and brush/eraser masks. The mask *data format* is identical regardless of which tool draws it, so adding these later is additive, not a redesign.
- **Multiple assets per project** in the UI — the backend supports it (`assets` is a one-to-many table), but `ProjectWorkspacePage.tsx` currently always works with the first uploaded asset.
- **Frontend automated tests** were not written this session (see TESTING.md) — flows were verified live via a real browser instead, which is real evidence but not a regression safety net.
- **PDF/branded export, multi-tenant auth, and the full observability/backup story** are Phase 9 items intentionally left for a dedicated hardening pass — see PRODUCTION_READINESS.md rather than treating their absence as an oversight.
