import sharp from "sharp";

export interface RgbColor {
  r: number;
  g: number;
  b: number;
}

/**
 * Deterministic, Gemini-independent recoloring (Section 28).
 *
 * For every masked pixel we keep the pixel's original luminance (so
 * highlights/shadows/texture survive) and replace only its hue/chroma with
 * the target catalog color, blended by the mask's alpha and the requested
 * opacity. This is a standard "recolor by luminosity" technique:
 *
 *   result = targetColor scaled by (originalLuminance / 255), then
 *   alpha-blended with the original pixel using maskAlpha * opacity.
 *
 * It is intentionally simple and fully deterministic: the same
 * (image, mask, color, opacity) triple always produces the same output,
 * which is required for predictable manual editing and export.
 */
export async function recolorRegion(params: {
  baseImage: Buffer;
  maskImage: Buffer | null;
  color: RgbColor;
  opacity: number;
}): Promise<Buffer> {
  const { baseImage, maskImage, color, opacity } = params;

  const base = sharp(baseImage).ensureAlpha();
  const { width, height } = await base.metadata();
  if (!width || !height) {
    throw new Error("Unable to read base image dimensions");
  }

  const baseRaw = await base.raw().toBuffer();

  let maskRaw: Buffer | null = null;
  if (maskImage) {
    maskRaw = await sharp(maskImage)
      .resize(width, height, { fit: "fill" })
      .greyscale()
      .raw()
      .toBuffer();
  }

  const out = Buffer.from(baseRaw);
  const clampedOpacity = Math.max(0, Math.min(1, opacity));

  for (let pixel = 0; pixel < width * height; pixel++) {
    const base4 = pixel * 4;
    const maskAlpha = maskRaw ? maskRaw[pixel] / 255 : 1;
    const blend = maskAlpha * clampedOpacity;
    if (blend <= 0) continue;

    const r = out[base4];
    const g = out[base4 + 1];
    const b = out[base4 + 2];
    const luminance = 0.299 * r + 0.587 * g + 0.114 * b;
    const luminanceFactor = luminance / 255;

    const targetR = Math.min(255, color.r * luminanceFactor * 1.15);
    const targetG = Math.min(255, color.g * luminanceFactor * 1.15);
    const targetB = Math.min(255, color.b * luminanceFactor * 1.15);

    out[base4] = Math.round(r * (1 - blend) + targetR * blend);
    out[base4 + 1] = Math.round(g * (1 - blend) + targetG * blend);
    out[base4 + 2] = Math.round(b * (1 - blend) + targetB * blend);
  }

  return sharp(out, { raw: { width, height, channels: 4 } }).png().toBuffer();
}

/** Applies multiple surface layers (mask + catalog color + opacity) in z-order onto a base image. */
export async function composeLayers(params: {
  baseImage: Buffer;
  layers: Array<{ maskImage: Buffer | null; color: RgbColor; opacity: number; visible: boolean }>;
}): Promise<Buffer> {
  let current = params.baseImage;
  for (const layer of params.layers) {
    if (!layer.visible || layer.opacity <= 0) continue;
    current = await recolorRegion({
      baseImage: current,
      maskImage: layer.maskImage,
      color: layer.color,
      opacity: layer.opacity,
    });
  }
  return current;
}
