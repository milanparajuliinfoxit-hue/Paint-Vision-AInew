import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Stage, Layer as KonvaLayer, Image as KonvaImage, Line, Rect } from "react-konva";
import type Konva from "konva";
import { useEditorStore } from "../../../store/editorStore";
import { useHistoryStore } from "../../../store/historyStore";
import { fileUrl } from "../../../api/client";
import { layersApi } from "../../../api/layers";
import type { Layer, Paint } from "../../../api/types";
import { buildPreviewCanvas, loadMaskAsCanvas, nearestCatalogColor, readPixel } from "../../../lib/deterministicRecolor";
import { canvasToPngBlob, cloneCanvas, createBlankMask, paintRectangle, paintStroke } from "../../../lib/maskCanvas";
import Toolbar from "./Toolbar";
import ZoomControls from "./ZoomControls";

interface CanvasProps {
  projectId: number;
  baseImageUrl: string;
  imageWidth: number;
  imageHeight: number;
  layers: Layer[];
  paints: Paint[];
  onLayersChanged: () => void;
  onEyedropperPick?: (paint: Paint) => void;
}

const paintById = (paints: Paint[], id: number | null) => (id === null ? null : paints.find((p) => p.id === id) ?? null);

export default function Canvas({
  projectId,
  baseImageUrl,
  imageWidth,
  imageHeight,
  layers,
  paints,
  onLayersChanged,
  onEyedropperPick,
}: CanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<Konva.Stage>(null);

  const viewport = useEditorStore((s) => s.viewport);
  const setViewport = useEditorStore((s) => s.setViewport);
  const activeTool = useEditorStore((s) => s.activeTool);
  const brushSize = useEditorStore((s) => s.brushSize);
  const activeLayerId = useEditorStore((s) => s.activeLayerId);
  const pushCommand = useHistoryStore((s) => s.push);

  const [compositeCanvas, setCompositeCanvas] = useState<HTMLCanvasElement | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const maskCacheRef = useRef<Map<number, HTMLCanvasElement>>(new Map());
  const [containerSize, setContainerSize] = useState({ width: 800, height: 600 });

  const [isDrawing, setIsDrawing] = useState(false);
  const [draftPoints, setDraftPoints] = useState<Array<{ x: number; y: number }>>([]);
  const draftMaskRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (entry) setContainerSize({ width: entry.contentRect.width, height: entry.contentRect.height });
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const fitToScreen = useCallback(() => {
    if (!imageWidth || !imageHeight) return;
    const padding = 48;
    const scale = Math.min(
      (containerSize.width - padding) / imageWidth,
      (containerSize.height - padding) / imageHeight,
      2
    );
    setViewport({
      scale: Math.max(scale, 0.05),
      x: (containerSize.width - imageWidth * scale) / 2,
      y: (containerSize.height - imageHeight * scale) / 2,
    });
  }, [containerSize, imageWidth, imageHeight, setViewport]);

  useEffect(() => {
    fitToScreen();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [baseImageUrl, containerSize.width, containerSize.height]);

  const recompute = useCallback(async () => {
    const previewLayers = await Promise.all(
      layers.map(async (layer) => {
        const paint = paintById(paints, layer.paint_id);
        let maskCanvas = maskCacheRef.current.get(layer.id) ?? null;
        if (layer.mask_path && !maskCanvas) {
          maskCanvas = await loadMaskAsCanvas(fileUrl(layer.mask_path)!);
          maskCacheRef.current.set(layer.id, maskCanvas);
        }
        if (!layer.mask_path) maskCacheRef.current.delete(layer.id);

        return {
          maskCanvas: layer.id === activeLayerId && draftMaskRef.current ? draftMaskRef.current : maskCanvas,
          color: paint ? { r: paint.r_value, g: paint.g_value, b: paint.b_value } : { r: 0, g: 0, b: 0 },
          opacity: layer.opacity,
          visible: layer.visible && !!paint,
        };
      })
    );

    const canvas = await buildPreviewCanvas(baseImageUrl, previewLayers);
    setCompositeCanvas(canvas);
    setLoadError(null);
  }, [layers, paints, baseImageUrl, activeLayerId]);

  useEffect(() => {
    // Never let a load/decode/CORS failure fail silently (Section 25/47) -
    // without this, an exception here (e.g. a tainted-canvas SecurityError)
    // was an unhandled promise rejection that left the canvas blank with no
    // visible cause, even though the underlying image was valid and served
    // correctly.
    recompute().catch((err) => {
      console.error("Failed to render the canvas image:", err);
      setLoadError(err instanceof Error ? err.message : "Failed to load the image for this revision.");
    });
  }, [recompute]);

  const compositeImageEl = useMemo(() => {
    if (!compositeCanvas) return null;
    return compositeCanvas;
  }, [compositeCanvas]);

  function toImageCoords(stagePoint: { x: number; y: number }) {
    return {
      x: (stagePoint.x - viewport.x) / viewport.scale,
      y: (stagePoint.y - viewport.y) / viewport.scale,
    };
  }

  function handleWheel(e: Konva.KonvaEventObject<WheelEvent>) {
    e.evt.preventDefault();
    const stage = stageRef.current;
    if (!stage) return;
    const pointer = stage.getPointerPosition();
    if (!pointer) return;

    const scaleBy = 1.06;
    const oldScale = viewport.scale;
    const newScale = e.evt.deltaY > 0 ? oldScale / scaleBy : oldScale * scaleBy;
    const clamped = Math.max(0.05, Math.min(8, newScale));

    const imagePoint = { x: (pointer.x - viewport.x) / oldScale, y: (pointer.y - viewport.y) / oldScale };
    setViewport({
      scale: clamped,
      x: pointer.x - imagePoint.x * clamped,
      y: pointer.y - imagePoint.y * clamped,
    });
  }

  function handlePointerDown() {
    const stage = stageRef.current;
    if (!stage) return;
    const pointer = stage.getPointerPosition();
    if (!pointer) return;

    if (activeTool === "eyedropper" && compositeCanvas) {
      const imgPt = toImageCoords(pointer);
      const rgb = readPixel(compositeCanvas, imgPt.x, imgPt.y);
      const match = nearestCatalogColor(rgb, paints);
      if (match && onEyedropperPick) onEyedropperPick(match);
      return;
    }

    if (activeTool === "select" || !activeLayerId) return;

    const existingMask = maskCacheRef.current.get(activeLayerId);
    draftMaskRef.current = existingMask ? cloneCanvas(existingMask) : createBlankMask(imageWidth, imageHeight);

    setIsDrawing(true);
    setDraftPoints([toImageCoords(pointer)]);
  }

  function handlePointerMove() {
    if (!isDrawing || activeTool === "eyedropper" || activeTool === "select") return;
    const stage = stageRef.current;
    const pointer = stage?.getPointerPosition();
    if (!pointer) return;
    setDraftPoints((prev) => [...prev, toImageCoords(pointer)]);
  }

  async function handlePointerUp() {
    if (!isDrawing || !activeLayerId || !draftMaskRef.current) {
      setIsDrawing(false);
      setDraftPoints([]);
      return;
    }

    const mask = draftMaskRef.current;
    if (activeTool === "rectangle" && draftPoints.length >= 1) {
      const start = draftPoints[0];
      const end = draftPoints[draftPoints.length - 1];
      paintRectangle(mask, {
        x: Math.min(start.x, end.x),
        y: Math.min(start.y, end.y),
        width: Math.abs(end.x - start.x),
        height: Math.abs(end.y - start.y),
      });
    } else if ((activeTool === "brush" || activeTool === "eraser") && draftPoints.length >= 1) {
      paintStroke(mask, draftPoints, brushSize, activeTool === "brush" ? "add" : "erase");
    }

    setIsDrawing(false);
    setDraftPoints([]);

    const previousMaskPath = layers.find((l) => l.id === activeLayerId)?.mask_path ?? null;
    const blob = await canvasToPngBlob(mask);
    const uploaded = await layersApi.uploadMask(projectId, blob);
    await layersApi.setMask(projectId, activeLayerId, uploaded.maskPath);

    maskCacheRef.current.set(activeLayerId, mask);
    draftMaskRef.current = null;

    pushCommand({
      label: "Edit mask",
      redo: async () => {
        await layersApi.setMask(projectId, activeLayerId, uploaded.maskPath);
        onLayersChanged();
      },
      undo: async () => {
        await layersApi.setMask(projectId, activeLayerId, previousMaskPath);
        maskCacheRef.current.delete(activeLayerId);
        onLayersChanged();
      },
    });

    onLayersChanged();
  }

  const cursor = activeTool === "select" ? "default" : activeTool === "eyedropper" ? "crosshair" : "crosshair";

  return (
    <div ref={containerRef} style={{ position: "relative", width: "100%", height: "100%", overflow: "hidden", background: "#e5e7eb" }}>
      <Toolbar />
      <ZoomControls onFitToScreen={fitToScreen} />
      {loadError && (
        <div
          className="error-banner"
          style={{ position: "absolute", top: 12, left: "50%", transform: "translateX(-50%)", zIndex: 10 }}
        >
          Couldn't display this image: {loadError}
        </div>
      )}

      <Stage
        ref={stageRef}
        width={containerSize.width}
        height={containerSize.height}
        scaleX={viewport.scale}
        scaleY={viewport.scale}
        x={viewport.x}
        y={viewport.y}
        draggable={activeTool === "select"}
        onDragEnd={(e) => setViewport({ x: e.target.x(), y: e.target.y() })}
        onWheel={handleWheel}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        style={{ cursor }}
      >
        <KonvaLayer>
          {compositeImageEl && <KonvaImage image={compositeImageEl} width={imageWidth} height={imageHeight} />}
          {isDrawing && activeTool === "rectangle" && draftPoints.length > 0 && (
            <Rect
              x={Math.min(draftPoints[0].x, draftPoints[draftPoints.length - 1].x)}
              y={Math.min(draftPoints[0].y, draftPoints[draftPoints.length - 1].y)}
              width={Math.abs(draftPoints[draftPoints.length - 1].x - draftPoints[0].x)}
              height={Math.abs(draftPoints[draftPoints.length - 1].y - draftPoints[0].y)}
              fill="rgba(47,111,235,0.25)"
              stroke="rgba(47,111,235,0.8)"
            />
          )}
          {isDrawing && (activeTool === "brush" || activeTool === "eraser") && draftPoints.length > 0 && (
            <Line
              points={draftPoints.flatMap((p) => [p.x, p.y])}
              stroke={activeTool === "brush" ? "rgba(47,111,235,0.55)" : "rgba(217,70,58,0.55)"}
              strokeWidth={brushSize}
              lineCap="round"
              lineJoin="round"
            />
          )}
        </KonvaLayer>
      </Stage>
    </div>
  );
}
