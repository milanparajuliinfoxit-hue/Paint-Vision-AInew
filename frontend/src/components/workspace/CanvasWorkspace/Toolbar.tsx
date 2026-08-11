import { useEditorStore } from "../../../store/editorStore";
import type { EditorTool } from "../../../store/editorStore";

const TOOLS: Array<{ id: EditorTool; label: string; icon: string }> = [
  { id: "select", label: "Select / Pan", icon: "Sel" },
  { id: "rectangle", label: "Rectangle mask", icon: "Rect" },
  { id: "brush", label: "Brush mask", icon: "Brush" },
  { id: "eraser", label: "Erase mask", icon: "Erase" },
  { id: "eyedropper", label: "Eyedropper", icon: "Pick" },
];

export default function Toolbar() {
  const activeTool = useEditorStore((s) => s.activeTool);
  const setActiveTool = useEditorStore((s) => s.setActiveTool);
  const brushSize = useEditorStore((s) => s.brushSize);
  const setBrushSize = useEditorStore((s) => s.setBrushSize);

  return (
    <div
      className="panel"
      style={{
        position: "absolute",
        top: 16,
        left: 16,
        zIndex: 10,
        display: "flex",
        flexDirection: "column",
        gap: 4,
        padding: 6,
      }}
    >
      {TOOLS.map((tool) => (
        <button
          key={tool.id}
          className="btn btn-sm"
          title={tool.label}
          onClick={() => setActiveTool(tool.id)}
          style={{
            width: 44,
            height: 30,
            padding: 0,
            fontSize: 10,
            fontWeight: 600,
            background: activeTool === tool.id ? "var(--color-primary)" : undefined,
            color: activeTool === tool.id ? "#fff" : undefined,
            borderColor: activeTool === tool.id ? "var(--color-primary)" : undefined,
          }}
        >
          {tool.icon}
        </button>
      ))}
      {(activeTool === "brush" || activeTool === "eraser") && (
        <input
          type="range"
          min={4}
          max={120}
          value={brushSize}
          onChange={(e) => setBrushSize(Number(e.target.value))}
          title={`Brush size: ${brushSize}px`}
          style={{ width: 34, writingMode: "vertical-lr" as never, direction: "rtl", height: 80 }}
        />
      )}
    </div>
  );
}
