"""
Structure-preserving local image generation.

Recoloring a house from a text prompt while keeping its architecture intact
is fundamentally an image-to-image task with a structural constraint, not a
from-scratch text-to-image task. This module extracts a Canny edge map from
the source photo and uses it as ControlNet conditioning alongside a
moderate-strength img2img pass, so the diffusion model is steered to respect
the building's real edges (walls, window frames, roofline) instead of
inventing new ones - the same "preserve architecture, dimensions, roof
geometry, windows, doors" requirement the Gemini prompt builder encodes in
text (Section 6.3), enforced here structurally instead.

This is a reference implementation. It has not been run against a real GPU
in this project's development environment - see LOCAL_AI_INTEGRATION.md.
"""

import io
from dataclasses import dataclass

import cv2
import numpy as np
import torch
from PIL import Image

import config

_pipeline = None


@dataclass
class GenerationResult:
    image_bytes: bytes
    mime_type: str = "image/png"


def _load_pipeline():
    global _pipeline
    if _pipeline is not None:
        return _pipeline

    from diffusers import ControlNetModel

    controlnet = ControlNetModel.from_pretrained(
        config.CONTROLNET_ID,
        torch_dtype=torch.float16 if config.DEVICE != "cpu" else torch.float32,
    )

    if "xl" in config.MODEL_ID.lower():
        from diffusers import StableDiffusionXLControlNetImg2ImgPipeline as PipelineClass
    else:
        from diffusers import StableDiffusionControlNetImg2ImgPipeline as PipelineClass

    pipe = PipelineClass.from_pretrained(
        config.MODEL_ID,
        controlnet=controlnet,
        torch_dtype=torch.float16 if config.DEVICE != "cpu" else torch.float32,
        safety_checker=None,
    )
    pipe = pipe.to(config.DEVICE)

    if config.DEVICE == "cuda":
        pipe.enable_model_cpu_offload()

    _pipeline = pipe
    return _pipeline


def _resize_within(image: Image.Image, max_dimension: int) -> Image.Image:
    width, height = image.size
    scale = min(1.0, max_dimension / max(width, height))
    if scale >= 1.0:
        return image
    return image.resize((int(width * scale), int(height * scale)), Image.LANCZOS)


def _extract_canny(image: Image.Image) -> Image.Image:
    array = np.array(image.convert("RGB"))
    edges = cv2.Canny(array, config.CANNY_LOW_THRESHOLD, config.CANNY_HIGH_THRESHOLD)
    edges_rgb = np.stack([edges] * 3, axis=-1)
    return Image.fromarray(edges_rgb)


def generate(image_bytes: bytes, prompt_text: str) -> GenerationResult:
    """Runs the structure-preserving recolor pass. Raises on any failure -
    callers must not synthesize a fallback "success"."""
    pipe = _load_pipeline()

    source = Image.open(io.BytesIO(image_bytes)).convert("RGB")
    source = _resize_within(source, config.MAX_DIMENSION)
    control_image = _extract_canny(source)

    generator = torch.Generator(device=config.DEVICE)

    result = pipe(
        prompt=prompt_text,
        negative_prompt=config.NEGATIVE_PROMPT,
        image=source,
        control_image=control_image,
        strength=config.STRENGTH,
        guidance_scale=config.GUIDANCE_SCALE,
        controlnet_conditioning_scale=config.CONTROLNET_CONDITIONING_SCALE,
        num_inference_steps=config.NUM_INFERENCE_STEPS,
        generator=generator,
    )

    output_image = result.images[0]
    buffer = io.BytesIO()
    output_image.save(buffer, format="PNG")
    return GenerationResult(image_bytes=buffer.getvalue())


def is_pipeline_loaded() -> bool:
    return _pipeline is not None
