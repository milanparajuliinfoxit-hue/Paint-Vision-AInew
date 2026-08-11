/**
 * Client-side mirror of backend/src/services/render/deterministicRenderer.ts.
 * Same luminance-preserving blend algorithm, so the live canvas preview and
 * the server-authoritative export (Section 28, 41) look the same. This
 * never replaces the backend renderer as the source of truth for exports -
 * it exists purely so manual color edits feel instant while drawing.
 */

export interface RgbColor {
  r: number;
  g: number;
  b: number;
}

export interface PreviewLayer {
  maskCanvas: HTMLCanvasElement | null;
  color: RgbColor;
  opacity: number;
  visible: boolean;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

function drawToCanvas(source: CanvasImageSource, width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;
  ctx.drawImage(source, 0, 0, width, height);
  return canvas;
}

function recolorInPlace(imageData: ImageData, maskData: ImageData | null, color: RgbColor, opacity: number) {
  const { data } = imageData;
  const clampedOpacity = Math.max(0, Math.min(1, opacity));

  for (let i = 0; i < data.length; i += 4) {
    const maskAlpha = maskData ? maskData.data[i] / 255 : 1;
    const blend = maskAlpha * clampedOpacity;
    if (blend <= 0) continue;

    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;

    const targetR = Math.min(255, color.r * luminance * 1.15);
    const targetG = Math.min(255, color.g * luminance * 1.15);
    const targetB = Math.min(255, color.b * luminance * 1.15);

    data[i] = Math.round(r * (1 - blend) + targetR * blend);
    data[i + 1] = Math.round(g * (1 - blend) + targetG * blend);
    data[i + 2] = Math.round(b * (1 - blend) + targetB * blend);
  }
}

/** Builds a composited preview canvas from a base image URL and an ordered list of layers. */
export async function buildPreviewCanvas(baseImageUrl: string, layers: PreviewLayer[]): Promise<HTMLCanvasElement> {
  const baseImg = await loadImage(baseImageUrl);
  const width = baseImg.naturalWidth;
  const height = baseImg.naturalHeight;

  const canvas = drawToCanvas(baseImg, width, height);
  const ctx = canvas.getContext("2d")!;
  const imageData = ctx.getImageData(0, 0, width, height);

  for (const layer of layers) {
    if (!layer.visible || layer.opacity <= 0) continue;

    let maskData: ImageData | null = null;
    if (layer.maskCanvas) {
      const maskCtx = document.createElement("canvas");
      maskCtx.width = width;
      maskCtx.height = height;
      const mctx = maskCtx.getContext("2d")!;
      mctx.drawImage(layer.maskCanvas, 0, 0, width, height);
      maskData = mctx.getImageData(0, 0, width, height);
    }

    recolorInPlace(imageData, maskData, layer.color, layer.opacity);
  }

  ctx.putImageData(imageData, 0, 0);
  return canvas;
}

export async function loadMaskAsCanvas(maskUrl: string): Promise<HTMLCanvasElement> {
  const img = await loadImage(maskUrl);
  return drawToCanvas(img, img.naturalWidth, img.naturalHeight);
}

/** Reads a single pixel's RGB from a canvas, used by the eyedropper tool. */
export function readPixel(canvas: HTMLCanvasElement, x: number, y: number): RgbColor {
  const ctx = canvas.getContext("2d")!;
  const [r, g, b] = ctx.getImageData(Math.round(x), Math.round(y), 1, 1).data;
  return { r, g, b };
}

export function nearestCatalogColor<T extends { r_value: number; g_value: number; b_value: number }>(
  target: RgbColor,
  paints: T[]
): T | null {
  let best: T | null = null;
  let bestDistance = Infinity;
  for (const paint of paints) {
    const dr = paint.r_value - target.r;
    const dg = paint.g_value - target.g;
    const db = paint.b_value - target.b;
    const distance = dr * dr + dg * dg + db * db;
    if (distance < bestDistance) {
      bestDistance = distance;
      best = paint;
    }
  }
  return best;
}
