import os

# Base SD1.5 + ControlNet-canny is the default because it runs on much more
# modest hardware (~6-8GB VRAM) than SDXL while still handling structure-
# preserving recolor well via edge conditioning. Swap MODEL_ID/CONTROLNET_ID
# for an SDXL pair if you have the VRAM for higher-fidelity output - the
# pipeline selection below picks the right diffusers class automatically
# based on whether "xl" appears in MODEL_ID.
MODEL_ID = os.environ.get("LOCAL_IMAGE_MODEL_ID", "runwayml/stable-diffusion-v1-5")
CONTROLNET_ID = os.environ.get("LOCAL_IMAGE_CONTROLNET_ID", "lllyasviel/sd-controlnet-canny")

# SD1.5's VAE is well documented to be numerically unstable in float16: its
# encode/decode convolutions can accumulate enough rounding error to produce
# a severely corrupted (not blank - noisy/garbled), non-blank output that
# still returns 200 OK. Confirmed via pipeline.py's diagnostics: a clean
# source always produces a clean result, but re-encoding an *already VAE-
# decoded* image (every "continue editing the previous AI result" chained
# generation) corrupts within 1-2 chained passes - a fp16-finetuned VAE
# checkpoint alone only delays this by one pass, it doesn't eliminate it.
# The robust fix (see pipeline.py's _make_vae_fp32_safe) runs only the
# VAE's own math in float32 - the fragile part - while every other
# component (UNet, ControlNet, text encoder) stays float16 for speed/
# memory; this needs no other dtype-flow changes elsewhere in the pipeline.
VAE_FP32_SAFE = os.environ.get("LOCAL_IMAGE_VAE_FP32_SAFE", "1") == "1"

DEVICE = os.environ.get("LOCAL_IMAGE_DEVICE", "cuda")  # "cuda", "mps", or "cpu" (cpu is impractically slow)

# Image-to-image strength: how much the model is allowed to deviate from the
# input photo. Kept low-ish by default because the whole point is recoloring,
# not redesigning (Section 6.3 preservation constraints) - raise cautiously.
STRENGTH = float(os.environ.get("LOCAL_IMAGE_STRENGTH", "0.45"))
GUIDANCE_SCALE = float(os.environ.get("LOCAL_IMAGE_GUIDANCE_SCALE", "7.5"))
CONTROLNET_CONDITIONING_SCALE = float(os.environ.get("LOCAL_IMAGE_CONTROLNET_SCALE", "0.8"))
NUM_INFERENCE_STEPS = int(os.environ.get("LOCAL_IMAGE_STEPS", "30"))

CANNY_LOW_THRESHOLD = int(os.environ.get("LOCAL_IMAGE_CANNY_LOW", "100"))
CANNY_HIGH_THRESHOLD = int(os.environ.get("LOCAL_IMAGE_CANNY_HIGH", "200"))

MAX_DIMENSION = int(os.environ.get("LOCAL_IMAGE_MAX_DIMENSION", "1024"))

PORT = int(os.environ.get("PORT", "8088"))

# Fixed seed for reproducible diagnostics (unset = random each call, the
# normal production behavior). Needed to A/B test pipeline changes without
# random sampling variance confounding the comparison.
SEED = int(os.environ["LOCAL_IMAGE_SEED"]) if os.environ.get("LOCAL_IMAGE_SEED") else None

# Diagnostics: when enabled, every /generate call logs size/mode/dtype/min/
# max/mean/std for the original, resized, Canny control, and output images,
# and saves each to debug/ (overwritten each request - this is a single-
# request-at-a-time reference service, not a request-scoped debug archive).
DEBUG_SAVE_IMAGES = os.environ.get("LOCAL_IMAGE_DEBUG", "0") == "1"

# Blank/black output detection thresholds (Section 25/47: a 200 response is
# never treated as success on its own). A genuine photo or generation - even
# a dark one - has far more per-channel variance than these thresholds allow;
# a fully or near-fully blank/black image (the classic fp16 SD1.5 VAE-NaN
# failure mode) has both a near-zero mean and near-zero standard deviation.
BLANK_MEAN_THRESHOLD = float(os.environ.get("LOCAL_IMAGE_BLANK_MEAN_THRESHOLD", "5.0"))
BLANK_STD_THRESHOLD = float(os.environ.get("LOCAL_IMAGE_BLANK_STD_THRESHOLD", "2.0"))

NEGATIVE_PROMPT = (
    "blurry, distorted architecture, warped windows, extra floors, "
    "different building, low quality, deformed, watermark, text"
)
