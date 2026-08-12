import os

# Base SD1.5 + ControlNet-canny is the default because it runs on much more
# modest hardware (~6-8GB VRAM) than SDXL while still handling structure-
# preserving recolor well via edge conditioning. Swap MODEL_ID/CONTROLNET_ID
# for an SDXL pair if you have the VRAM for higher-fidelity output - the
# pipeline selection below picks the right diffusers class automatically
# based on whether "xl" appears in MODEL_ID.
MODEL_ID = os.environ.get("LOCAL_IMAGE_MODEL_ID", "runwayml/stable-diffusion-v1-5")
CONTROLNET_ID = os.environ.get("LOCAL_IMAGE_CONTROLNET_ID", "lllyasviel/sd-controlnet-canny")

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

NEGATIVE_PROMPT = (
    "blurry, distorted architecture, warped windows, extra floors, "
    "different building, low quality, deformed, watermark, text"
)
