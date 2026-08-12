import { useEditorStore } from "../../../store/editorStore";

interface ZoomControlsProps {
  onFitToScreen: () => void;
}

export default function ZoomControls({ onFitToScreen }: ZoomControlsProps) {
  const viewport = useEditorStore((s) => s.viewport);
  const setViewport = useEditorStore((s) => s.setViewport);

  function zoomBy(factor: number) {
    setViewport({ scale: Math.max(0.1, Math.min(8, viewport.scale * factor)) });
  }

  return (
    <div
      className="panel"
      style={{
        position: "absolute",
        bottom: 16,
        left: 16,
        zIndex: 10,
        display: "flex",
        alignItems: "center",
        gap: 4,
        padding: 4,
      }}
    >
      <button className="btn btn-sm" onClick={() => zoomBy(0.8)} title="Zoom out">
        −
      </button>
      <span style={{ fontSize: 12, width: 44, textAlign: "center" }}>{Math.round(viewport.scale * 100)}%</span>
      <button className="btn btn-sm" onClick={() => zoomBy(1.25)} title="Zoom in">
        +
      </button>
      <button className="btn btn-sm" onClick={onFitToScreen} title="Fit to screen">
        Fit
      </button>
    </div>
  );
}
