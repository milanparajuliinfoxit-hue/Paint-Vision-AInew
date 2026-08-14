import { useState } from "react";
import type { CompareMode } from "../../../store/editorStore";

/**
 * crossOrigin="anonymous" on every <img> here matters even though this
 * component never touches canvas pixels itself: these are the exact same
 * URLs (originalUrl/currentUrl = baseImageUrl in CanvasWorkspace.tsx) that
 * Canvas.tsx's deterministicRecolor.ts loads via `new Image()` WITH
 * crossOrigin="anonymous" for getImageData(). Loading the same cross-origin
 * resource once without CORS mode and once with it is a well-documented
 * browser cache-tainting trap: the browser can serve the earlier no-CORS
 * cached copy to the CORS-mode load, silently marking that canvas "tainted"
 * (drawImage still paints it correctly - only getImageData/toDataURL throw
 * SecurityError). That's exactly what produced a blank/black main canvas
 * for a demonstrably valid, correctly-served generated image: the failure
 * happened after the image already visually loaded, as an unhandled
 * promise rejection with no console-visible cause. Keeping crossOrigin mode
 * consistent everywhere the same URL loads removes the mismatch entirely.
 */
interface CompareViewProps {
  mode: CompareMode;
  originalUrl: string;
  currentUrl: string;
}

export default function CompareView({ mode, originalUrl, currentUrl }: CompareViewProps) {
  const [sliderPct, setSliderPct] = useState(50);

  if (mode === "side-by-side") {
    return (
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, height: "100%", padding: 16 }}>
        <figure style={{ margin: 0 }}>
          <img
            src={originalUrl}
            alt="Original"
            crossOrigin="anonymous"
            style={{ width: "100%", borderRadius: 8, display: "block" }}
          />
          <figcaption className="text-muted" style={{ textAlign: "center", marginTop: 8 }}>
            Original
          </figcaption>
        </figure>
        <figure style={{ margin: 0 }}>
          <img
            src={currentUrl}
            alt="Current"
            crossOrigin="anonymous"
            style={{ width: "100%", borderRadius: 8, display: "block" }}
          />
          <figcaption className="text-muted" style={{ textAlign: "center", marginTop: 8 }}>
            Current
          </figcaption>
        </figure>
      </div>
    );
  }

  // "slider" and "original-vs-current" both use the draggable slider view.
  return (
    <div style={{ position: "relative", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}>
      <div style={{ position: "relative", maxWidth: "100%", maxHeight: "100%" }}>
        <img
          src={currentUrl}
          alt="Current"
          crossOrigin="anonymous"
          style={{ display: "block", maxWidth: "100%", maxHeight: "70vh" }}
        />
        <div
          style={{
            position: "absolute",
            inset: 0,
            overflow: "hidden",
            width: `${sliderPct}%`,
          }}
        >
          <img
            src={originalUrl}
            alt="Original"
            crossOrigin="anonymous"
            style={{ display: "block", height: "100%", maxHeight: "70vh" }}
          />
        </div>
        <div
          style={{
            position: "absolute",
            top: 0,
            bottom: 0,
            left: `${sliderPct}%`,
            width: 2,
            background: "var(--color-primary)",
          }}
        />
      </div>
      <input
        type="range"
        min={0}
        max={100}
        value={sliderPct}
        onChange={(e) => setSliderPct(Number(e.target.value))}
        style={{ position: "absolute", bottom: 24, left: "50%", transform: "translateX(-50%)", width: "60%" }}
      />
    </div>
  );
}
