# Local Image Service (reference implementation)

A small FastAPI service that does the one thing Ollama can't: generate/edit
images. It implements the exact HTTP contract `backend/src/ai/providers/local/localImage.ts`
expects, so the Node backend never needs to know it's talking to a Python
diffusers pipeline underneath - see `LOCAL_AI_INTEGRATION.md` at the repo root
for how this fits into the overall architecture.

**Status: reference implementation, not run against a real GPU in this
project's development environment.** The code is a real, complete diffusers
pipeline (Stable Diffusion 1.5 + ControlNet-canny by default), not a stub -
but it has not been executed end-to-end here. Treat the first real run as a
verification step, not an assumption.

## What it does

1. Receives the source house photo + a short text prompt. This is **not**
   the same rich prompt `buildVisualizationPrompt.ts` builds for Gemini/
   OpenAI - Stable Diffusion 1.5's CLIP text encoder has a hard 77-token
   context and doesn't benefit from a catalog dump or a multi-paragraph
   restriction list, so `backend/src/ai/providers/local/localPrompt.ts`
   builds a separate, tightly word-budgeted summary (task + surface/color
   names + a short "preserve architecture" directive) from the same
   underlying data instead. See that file's comment for the full reasoning.
2. Extracts a Canny edge map from the photo.
3. Runs Stable Diffusion img2img, conditioned on that edge map via
   ControlNet, at a moderate `strength` (default `0.45`) - this is what keeps
   the building's architecture, window/door positions, and roofline intact
   instead of letting the model redesign the house (Section 6.3).
4. Returns the recolored PNG.

## Hardware requirements

- **GPU strongly recommended.** SD1.5 + ControlNet on CPU is realistically
  minutes-to-tens-of-minutes per image - workable for testing, not for a
  responsive product.
- Default model pair (SD1.5 + `sd-controlnet-canny`) needs roughly **6-8GB
  VRAM**. Set `LOCAL_IMAGE_MODEL_ID`/`LOCAL_IMAGE_CONTROLNET_ID` to an SDXL
  pair (e.g. `stabilityai/stable-diffusion-xl-base-1.0` +
  `diffusers/controlnet-canny-sdxl-1.0`) for higher fidelity if you have
  12GB+ VRAM - `pipeline.py` picks the right diffusers pipeline class
  automatically based on whether `"xl"` appears in the model ID.
- Apple Silicon: set `LOCAL_IMAGE_DEVICE=mps`. Expect it to be slower than a
  discrete NVIDIA GPU but faster than CPU.

## Setup

```bash
cd local-image-service
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
```

The first request will download the model weights from Hugging Face
(several GB) and cache them - expect the first `/generate` call to be slow
purely from that download, independent of inference time.

## Run

```bash
LOCAL_IMAGE_DEVICE=cuda python app.py
# or: uvicorn app:app --host 0.0.0.0 --port 8088
```

Then point the Node backend at it via `backend/.env`:

```
AI_PROVIDER=local
LOCAL_IMAGE_SERVICE_URL=http://127.0.0.1:8088
```

## Verify it's alive

```bash
curl http://127.0.0.1:8088/health
# {"status":"ok","modelLoaded":false,"modelId":"runwayml/stable-diffusion-v1-5"}
```

`modelLoaded` stays `false` until the first `/generate` call (lazy loading,
so `/health` responds instantly even before the model is warm).

## Known limitations (be honest with yourself before relying on this)

- **No request queueing.** A second `/generate` call while one is running
  will contend for the same GPU - fine for local single-user testing, not
  for concurrent production traffic. Put a queue (or just a mutex) in front
  of this for anything beyond a demo.
- **No auth.** This service should never be exposed outside a trusted
  network - anyone who can reach it can burn your GPU time.
- **Quality is untuned.** `strength`, `guidance_scale`, and the ControlNet
  conditioning scale in `config.py` are reasonable starting points, not
  values validated against real house photos - expect to tune them once you
  can actually look at output quality.
- **No mask-aware inpainting yet.** This generates a full-image recolor
  guided by edges, not a per-surface masked inpaint. The app's own
  deterministic renderer already does precise per-surface masking for manual
  edits (Section 28) - a future improvement here would accept the app's
  existing surface masks and inpaint only those regions, which should
  improve both quality and controllability over the current whole-image
  approach.
- **Background clutter removal is not realistically achievable with this
  pipeline as it stands, unlike the Gemini/OpenAI path.** The cloud
  providers get an explicit instruction to isolate the house and remove
  neighboring structures/vehicles/people/wires automatically (see
  `buildVisualizationPrompt.ts`'s "standard presentation preparation" -
  Section: dealers never have to type this themselves). This service's
  ControlNet-canny conditioning locks in *every* edge in the source photo,
  including the very background clutter you'd want removed, so asking the
  short local prompt to "remove the neighboring house" while simultaneously
  edge-conditioning on its outline produces inconsistent, artifact-prone
  results rather than a clean removal. `localPrompt.ts` deliberately does
  not claim this capability for `visualize-paint`/`change-color` right now.
  A real fix would need a genuinely different approach - e.g. a background
  segmentation mask that suppresses ControlNet conditioning strength outside
  the building, or a dedicated inpainting pass - not just a longer prompt.
  Until that exists, background cleanup is a Gemini/OpenAI-only capability;
  don't rely on the local pipeline for it.
