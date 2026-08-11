/**
 * Masks are authored as greyscale PNGs: black background, white = fully
 * painted. This matches the backend's mask interpretation exactly
 * (sharp(...).greyscale() -> pixel value 0-255 used directly as blend
 * alpha), so a mask exported here means the same thing to the server.
 */
export function createBlankMask(width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#000000";
  ctx.fillRect(0, 0, width, height);
  return canvas;
}

export function cloneCanvas(source: HTMLCanvasElement): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = source.width;
  canvas.height = source.height;
  canvas.getContext("2d")!.drawImage(source, 0, 0);
  return canvas;
}

export function paintStroke(
  canvas: HTMLCanvasElement,
  points: Array<{ x: number; y: number }>,
  brushSize: number,
  mode: "add" | "erase"
) {
  const ctx = canvas.getContext("2d")!;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.lineWidth = brushSize;
  ctx.strokeStyle = mode === "add" ? "#ffffff" : "#000000";
  ctx.beginPath();
  points.forEach((point, index) => {
    if (index === 0) ctx.moveTo(point.x, point.y);
    else ctx.lineTo(point.x, point.y);
  });
  ctx.stroke();

  if (points.length === 1) {
    ctx.beginPath();
    ctx.arc(points[0].x, points[0].y, brushSize / 2, 0, Math.PI * 2);
    ctx.fillStyle = mode === "add" ? "#ffffff" : "#000000";
    ctx.fill();
  }
}

export function paintRectangle(
  canvas: HTMLCanvasElement,
  rect: { x: number; y: number; width: number; height: number }
) {
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(rect.x, rect.y, rect.width, rect.height);
}

export function canvasToPngBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("Failed to encode mask"))), "image/png");
  });
}
