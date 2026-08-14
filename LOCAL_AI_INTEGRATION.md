# Local AI Integration (Ollama + Kimi K2 + local diffusion)

An alternative to the cloud-based Gemini provider (see `GEMINI_INTEGRATION.md`)
for dealers/orgs who want everything running on their own hardware, with no
API key and no per-request cloud cost. Set `AI_PROVIDER=local` in
`backend/.env` to switch.

## Status: implemented against real APIs, not yet run end-to-end on real hardware

Same disclosure as the Gemini document, for the same reason: this sandbox has
no GPU and cannot realistically run Kimi K2 or a diffusion model. Everything
below is built against the real, documented HTTP contracts (Ollama's actual
API, a real `diffusers` pipeline) and is contract-tested against a faked
transport boundary (25 tests, see `TESTING.md`) - but "contract-tested" and
"confirmed working on real hardware with a real house photo" are different
claims. Only the first is true right now.

## Why this isn't just "swap Gemini for Kimi K2"

**Kimi K2 (Moonshot AI) is a text/coding LLM. It has no vision input and
cannot generate or edit images.** It cannot do either of the two things the
`AiProvider` interface requires (`understandImage`, `generateVisualization`).
So the local provider is actually three separate pieces, each doing the job
it's actually suited for:

| Pipeline step | Model | Why |
|---|---|---|
| `understandImage` (surface detection from a photo) | A small **vision-capable** model via Ollama (default `llava`; `moondream` or `minicpm-v` are lighter alternatives) | Needs to actually look at the photo - Kimi K2 can't. |
| `generateVisualization` (the repainted photo itself) | A **local Stable Diffusion service** (`local-image-service/`, SD1.5 + ControlNet-canny by default) | Image generation is a diffusion task, not something any LLM (local or cloud-text) does. |
| Free-text intent parsing (**new, additive feature** - not part of `AiProvider`) | **Kimi K2** via Ollama | This is what Kimi K2 is actually good at: turning "make the walls light cream and the door deep blue" into `{taskType, surfaceColors}` by reasoning over the catalog + surface list, no vision required. |

This mirrors the same principle as the rest of the app (Section 2): **AI
understands intent, the application controls business rules.** Kimi K2 never
outputs a hex code or a paint ID - it outputs the color *words* it heard, and
`IntentParserService` re-resolves every one of them against the real `paints`
table (`backend/src/services/ai/intentParserService.ts`), exactly like every
other entry point in the app. If a word doesn't resolve to a real catalog
color unambiguously, it comes back in `unresolvedMentions` for the dealer to
assign manually - never guessed.

## Prompt construction differs by provider

`buildVisualizationPrompt.ts` builds one rich, catalog-heavy prompt (colors,
IDs, preservation rules, and - since this was added - an automatic
background-cleanup/photo-enhancement instruction the dealer never has to
type, see `AI_PIPELINE.md`) that Gemini/OpenAI consume directly via
`promptText`. The local provider ignores `promptText` and instead builds its
own short, CLIP-token-budgeted prompt from the same underlying task/color
data via `ai/providers/local/localPrompt.ts` - SD1.5's text encoder can't
usefully consume the full prompt, and stuffing catalog IDs/hex codes into it
doesn't help anyway (the deterministic renderer is what enforces exact
colors, not the diffusion model's text understanding). One concrete
consequence: **the automatic background-cleanup behavior is currently
Gemini/OpenAI-only** - the local pipeline's `visualize-paint`/`change-color`
prompts do not attempt it, because ControlNet-canny conditioning on the
whole photo makes "remove the neighboring house" unreliable to honor in
practice. See `local-image-service/README.md`'s "Known limitations" for the
full reasoning and what a real fix would require.

## Setup

### 1. Ollama (vision understanding + Kimi K2 intent parsing)

```bash
# Install: https://ollama.com/download
ollama pull llava        # or moondream / minicpm-v for lighter hardware
ollama pull kimi-k2      # see hardware note below before pulling
ollama serve             # usually already running as a service after install
```

**Hardware reality check on Kimi K2**: the full Kimi K2 model is a ~1
trillion-parameter MoE model. Even aggressively quantized GGUF builds
(search Ollama's library / Hugging Face for community quantizations) need
serious RAM/VRAM - this is not "runs on a laptop" territory for the full
model. If that's not realistic for your hardware, two honest alternatives:

- Use a much smaller instruction-following model for the intent-parsing role
  instead (e.g. `qwen2.5:7b`, `llama3.1:8b`) - the `IntentParserService`
  code doesn't care which model is behind `OLLAMA_TEXT_MODEL`, it just needs
  something that can follow a JSON-schema instruction reasonably well.
- Skip local intent parsing entirely and keep using the manual catalog UI
  (it was always the primary path - the parser is a convenience add-on, not
  a requirement, per Section 27/48's "manual editing is first-class" rule).

### 2. Local image generation service

```bash
cd local-image-service
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
python app.py   # see local-image-service/README.md for GPU/model config
```

### 3. Backend configuration

```
AI_PROVIDER=local
OLLAMA_BASE_URL=http://127.0.0.1:11434
OLLAMA_VISION_MODEL=llava
OLLAMA_TEXT_MODEL=kimi-k2
LOCAL_IMAGE_SERVICE_URL=http://127.0.0.1:8088
```

Restart the backend. You should see:
```
AI worker starting with the LOCAL provider (Ollama at http://127.0.0.1:11434, vision model "llava", image service at http://127.0.0.1:8088).
```

## What to verify once you have real hardware

Same two-gate structure as the Gemini document:

1. **Understanding gate**: submit an `understand` task against a real house
   photo, confirm a revision comes back with a plausible, non-empty
   `detected_surfaces` array. If `llava` (or whichever vision model) produces
   inconsistent JSON, check `failure_stage` - `ollama-malformed-response` or
   `ollama-schema-mismatch` will tell you whether it's a formatting problem
   (try `format: "json"` loose mode instead of the strict schema, or a
   different vision model) or a genuine model-capability problem.
2. **Visualization gate**: submit a `visualize-paint` task, confirm a real
   recolored image comes back and that the architecture (windows, doors,
   roofline) is actually preserved, not redesigned. This is the part most
   likely to need tuning - see `local-image-service/README.md`'s notes on
   `strength`/`guidance_scale`/ControlNet conditioning scale.
3. **Intent parsing** (optional feature): type a free-text instruction into
   "Auto-fill colors from text (local AI)" in the conversation panel, confirm
   the resolved colors match what you meant, and that anything ambiguous
   shows up under "Couldn't confidently match" instead of silently picking
   the wrong color.

## Failure modes this path handles explicitly (never fakes success)

Same discipline as `geminiVision.ts`/`geminiImage.ts`, applied to the local
transport:

- Ollama unreachable (not running) -> `ollama-unavailable`, retryable
- Requested Ollama model not pulled -> `ollama-model-not-found`, not retryable (tells you the exact `ollama pull` command)
- Ollama returns malformed JSON / doesn't match the expected schema -> `ollama-malformed-response` / `ollama-schema-mismatch`
- Local image service unreachable -> `local-image-service-unavailable`, retryable
- Local image service errors (e.g. GPU OOM) -> `local-image-service-error`, retryable
- Local image service returns no/empty/wrong-mimetype image -> `local-image-no-image` / `local-image-empty-image` / `local-image-invalid-mime`

All of the above are covered by contract tests in `backend/tests/local/`
that mock only the HTTP boundary (`vi.stubGlobal("fetch", ...)`), same
pattern as the Gemini contract tests.

## Known gaps vs. the Gemini path

- **No mask-aware inpainting yet** - the local image service recolors the
  whole photo (edge-conditioned, not masked), while Gemini gets an explicit
  text list of which surfaces got which color. Quality/precision may differ;
  see `local-image-service/README.md`'s "Known limitations."
- **Not verified on real hardware**, as stated above - this is the honest
  state, not a hedge to be quietly forgotten.
- **No cost/latency data** - cloud Gemini has predictable API latency; local
  generation latency depends entirely on your GPU and is unmeasured here.
