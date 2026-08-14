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
import logging
import os
from dataclasses import dataclass

import cv2
import numpy as np
import torch
from PIL import Image

import config

logger = logging.getLogger("local-image-service.pipeline")

_pipeline = None
_DEBUG_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "debug")


@dataclass
class GenerationResult:
    image_bytes: bytes
    mime_type: str = "image/png"


def _make_vae_fp32_safe(vae):
    """
    Runs the VAE's own encode/decode convolutions in float32 (the fragile
    part - see config.VAE_FP32_SAFE) while keeping its public dtype as
    float16, so nothing else in the pipeline needs to change: prepare_latents()
    still casts images to float16 before calling vae.encode(), and the UNet
    still hands vae.decode() float16 latents - both wrappers below just
    upcast on the way in and downcast on the way out.

    vae.to(dtype=torch.float32) alone is not usable here: the pipeline's own
    prepare_latents()/decode call sites hard-cast tensors to the UNet's
    dtype before handing them to the VAE, with no dtype check against the
    VAE's actual dtype, so a plain upcast would crash with a dtype mismatch
    the first time img2img runs. This wraps the two entry points instead of
    touching pipeline internals.
    """
    original_encode = vae.encode
    original_decode = vae.decode

    def encode(x, *args, **kwargs):
        output = original_encode(x.to(torch.float32), *args, **kwargs)
        # encode() returns a DiagonalGaussianDistribution computed in
        # float32; its .sample() (called later by the pipeline, not here)
        # generates noise matching self.parameters.dtype, so every field it
        # reads from needs to be float16 too for the sampled latents to
        # match the rest of the (float16) pipeline.
        dist = output.latent_dist
        for attr in ("parameters", "mean", "logvar", "std", "var"):
            setattr(dist, attr, getattr(dist, attr).to(torch.float16))
        return output

    def decode(z, *args, **kwargs):
        result = original_decode(z.to(torch.float32), *args, **kwargs)
        if isinstance(result, tuple):
            return tuple(t.to(torch.float16) if torch.is_tensor(t) else t for t in result)
        result.sample = result.sample.to(torch.float16)
        return result

    vae.to(dtype=torch.float32)
    vae.encode = encode
    vae.decode = decode


def _load_pipeline():
    global _pipeline
    if _pipeline is not None:
        return _pipeline

    from diffusers import ControlNetModel

    controlnet = ControlNetModel.from_pretrained(
        config.CONTROLNET_ID,
        torch_dtype=torch.float16 if config.DEVICE != "cpu" else torch.float32,
    )

    is_xl = "xl" in config.MODEL_ID.lower()
    if is_xl:
        from diffusers import StableDiffusionXLControlNetImg2ImgPipeline as PipelineClass
    else:
        from diffusers import StableDiffusionControlNetImg2ImgPipeline as PipelineClass

    pipe = PipelineClass.from_pretrained(
        config.MODEL_ID,
        controlnet=controlnet,
        torch_dtype=torch.float16 if config.DEVICE != "cpu" else torch.float32,
        safety_checker=None,
    )

    if not is_xl and config.DEVICE != "cpu" and config.VAE_FP32_SAFE:
        _make_vae_fp32_safe(pipe.vae)
        logger.info("VAE encode/decode wrapped for float32-safe numerics")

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


def _image_stats(image: Image.Image) -> dict:
    array = np.array(image)
    return {
        "size": image.size,
        "mode": image.mode,
        "dtype": str(array.dtype),
        "min": float(array.min()) if array.size else 0.0,
        "max": float(array.max()) if array.size else 0.0,
        "mean": float(array.mean()) if array.size else 0.0,
        "std": float(array.std()) if array.size else 0.0,
    }


def _is_blank(stats: dict) -> bool:
    return stats["std"] < config.BLANK_STD_THRESHOLD and stats["mean"] < config.BLANK_MEAN_THRESHOLD


def _trace(stage: str, image: Image.Image) -> dict:
    """
    Logs size/mode/dtype/min/max/mean/std for one pipeline stage, and - when
    LOCAL_IMAGE_DEBUG=1 - saves the image to debug/<stage>.png. This is what
    lets a black-output report be traced to a specific stage (preprocessing,
    Canny extraction, or the diffusion/VAE step itself) instead of guessed
    at (Section 25/47: diagnose explicitly, never assume).
    """
    stats = _image_stats(image)
    logger.info(
        "[%s] size=%s mode=%s dtype=%s min=%.2f max=%.2f mean=%.2f std=%.2f%s",
        stage,
        stats["size"],
        stats["mode"],
        stats["dtype"],
        stats["min"],
        stats["max"],
        stats["mean"],
        stats["std"],
        " BLANK/BLACK" if _is_blank(stats) else "",
    )
    if config.DEBUG_SAVE_IMAGES:
        os.makedirs(_DEBUG_DIR, exist_ok=True)
        image.save(os.path.join(_DEBUG_DIR, f"{stage}.png"))
    return stats


def _chunked_clip_embed(pipe, text: str, execution_device):
    """
    CLIP (SD1.5's text encoder) has a hard 77-token context length. Passing
    `prompt=` directly to the pipeline truncates anything past token 77 -
    for this app's prompts (catalog color listing, then the "preserve
    architecture / never invent colors" restrictions), the restrictions are
    near the *end* and are exactly what gets silently dropped, which is a
    correctness problem, not just a quality one (Section 25/47: never let
    part of the instruction silently vanish).

    This is the standard workaround for CLIP's fixed context length: split
    the token stream into 75-token windows (2 reserved for BOS/EOS), encode
    each window separately, and concatenate the resulting embeddings along
    the sequence dimension. Nothing is truncated; long prompts just produce
    a longer embedding sequence.
    """
    tokenizer = pipe.tokenizer
    text_encoder = pipe.text_encoder
    max_length = tokenizer.model_max_length  # 77 for CLIP
    chunk_size = max_length - 2

    token_ids = tokenizer(text, truncation=False, add_special_tokens=False).input_ids
    chunks = [token_ids[i : i + chunk_size] for i in range(0, len(token_ids), chunk_size)] or [[]]

    embeds = []
    for chunk in chunks:
        ids = [tokenizer.bos_token_id, *chunk, tokenizer.eos_token_id]
        ids += [tokenizer.eos_token_id] * (max_length - len(ids))
        input_tensor = torch.tensor([ids], device=execution_device)
        with torch.no_grad():
            embeds.append(text_encoder(input_tensor)[0])
    return torch.cat(embeds, dim=1)


def _encode_long_prompt(pipe, prompt: str, negative_prompt: str):
    """
    Returns (prompt_embeds, negative_prompt_embeds) with matching sequence
    length, suitable for passing to the pipeline as prompt_embeds= instead
    of prompt= (classifier-free guidance requires both to be the same
    shape - the shorter one is padded with empty-string chunks).
    """
    device = pipe._execution_device  # accounts for enable_model_cpu_offload()
    prompt_embeds = _chunked_clip_embed(pipe, prompt, device)
    negative_embeds = _chunked_clip_embed(pipe, negative_prompt, device)

    target_len = max(prompt_embeds.shape[1], negative_embeds.shape[1])
    if prompt_embeds.shape[1] < target_len:
        pad = _chunked_clip_embed(pipe, "", device)
        while prompt_embeds.shape[1] < target_len:
            prompt_embeds = torch.cat([prompt_embeds, pad], dim=1)
    if negative_embeds.shape[1] < target_len:
        pad = _chunked_clip_embed(pipe, "", device)
        while negative_embeds.shape[1] < target_len:
            negative_embeds = torch.cat([negative_embeds, pad], dim=1)

    return prompt_embeds, negative_embeds


def generate(image_bytes: bytes, prompt_text: str) -> GenerationResult:
    """Runs the structure-preserving recolor pass. Raises on any failure -
    callers must not synthesize a fallback "success"."""
    pipe = _load_pipeline()

    source = Image.open(io.BytesIO(image_bytes)).convert("RGB")
    _trace("01_original", source)

    source = _resize_within(source, config.MAX_DIMENSION)
    _trace("02_resized", source)

    control_image = _extract_canny(source)
    control_stats = _trace("03_control_canny", control_image)
    if _is_blank(control_stats):
        # A genuinely blank control image (no edges detected at all) means
        # ControlNet has nothing to condition on and downstream output
        # quality can't be trusted - fail loudly instead of generating
        # from an uninformative edge map.
        raise RuntimeError(
            f"Canny edge extraction produced a blank/black control image "
            f"(mean={control_stats['mean']:.2f}, std={control_stats['std']:.2f}). "
            "Check LOCAL_IMAGE_CANNY_LOW/LOCAL_IMAGE_CANNY_HIGH and the source image content."
        )

    generator = torch.Generator(device=config.DEVICE)
    if config.SEED is not None:
        generator = generator.manual_seed(config.SEED)

    # SDXL pipelines use a dual-tokenizer setup that this chunking helper
    # doesn't support yet; XL falls back to the pipeline's own (truncating)
    # prompt handling rather than pretending long-prompt support exists
    # there too. SD1.5 (the default) gets the full, untruncated prompt.
    if "xl" in config.MODEL_ID.lower():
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
    else:
        prompt_embeds, negative_prompt_embeds = _encode_long_prompt(pipe, prompt_text, config.NEGATIVE_PROMPT)
        result = pipe(
            prompt_embeds=prompt_embeds,
            negative_prompt_embeds=negative_prompt_embeds,
            image=source,
            control_image=control_image,
            strength=config.STRENGTH,
            guidance_scale=config.GUIDANCE_SCALE,
            controlnet_conditioning_scale=config.CONTROLNET_CONDITIONING_SCALE,
            num_inference_steps=config.NUM_INFERENCE_STEPS,
            generator=generator,
        )

    output_image = result.images[0]
    output_stats = _trace("04_output", output_image)
    if _is_blank(output_stats):
        # Never return a 200 for a blank/black result (Section 25/47) - this
        # is the classic fp16 SD1.5 VAE-NaN failure mode. Fail explicitly so
        # the caller (localImage.ts) marks the task failed with a clear
        # stage instead of silently persisting an unusable "success".
        raise RuntimeError(
            f"Generated image failed validation: output is blank/black "
            f"(mean={output_stats['mean']:.2f}, std={output_stats['std']:.2f}). "
            "See LOCAL_AI_INTEGRATION.md - this is a known fp16 VAE decode failure mode; "
            "try LOCAL_IMAGE_DEVICE with a float32 VAE or reduce guidance_scale."
        )

    buffer = io.BytesIO()
    output_image.save(buffer, format="PNG")
    return GenerationResult(image_bytes=buffer.getvalue())


def is_pipeline_loaded() -> bool:
    return _pipeline is not None
