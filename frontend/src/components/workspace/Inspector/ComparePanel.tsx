import { useEditorStore } from "../../../store/editorStore";
import type { CompareMode } from "../../../store/editorStore";

const MODES: Array<{ id: CompareMode; label: string }> = [
  { id: "none", label: "Edit mode" },
  { id: "slider", label: "Before / after slider" },
  { id: "side-by-side", label: "Side by side" },
];

export default function ComparePanel() {
  const compareMode = useEditorStore((s) => s.compareMode);
  const setCompareMode = useEditorStore((s) => s.setCompareMode);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
      {MODES.map((mode) => (
        <button
          key={mode.id}
          className="btn"
          onClick={() => setCompareMode(mode.id)}
          style={{
            justifyContent: "flex-start",
            background: compareMode === mode.id ? "var(--color-surface-muted)" : undefined,
            borderColor: compareMode === mode.id ? "var(--color-primary)" : undefined,
          }}
        >
          {mode.label}
        </button>
      ))}
    </div>
  );
}
