import { Link } from "react-router-dom";
import { useHistoryStore } from "../../store/historyStore";
import { useEditorStore } from "../../store/editorStore";
import type { Project } from "../../api/types";

interface TopBarProps {
  project: Project;
  onExport: (format: "png" | "jpg") => void;
  isExporting: boolean;
}

export default function TopBar({ project, onExport, isExporting }: TopBarProps) {
  const undo = useHistoryStore((s) => s.undo);
  const redo = useHistoryStore((s) => s.redo);
  const canUndo = useHistoryStore((s) => s.undoStack.length > 0);
  const canRedo = useHistoryStore((s) => s.redoStack.length > 0);
  // Same compareMode the Inspector's "Compare" tab and RevisionsPanel's
  // per-revision "Compare" button already read/write - this just gives it
  // an always-visible entry point instead of only a tab buried in the side
  // panel, so it's easy to find without hiding or duplicating those.
  const compareMode = useEditorStore((s) => s.compareMode);
  const setCompareMode = useEditorStore((s) => s.setCompareMode);
  const isComparing = compareMode !== "none";

  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        padding: "10px 16px",
        borderBottom: "1px solid var(--color-border)",
        background: "var(--color-surface)",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
        <Link to="/" className="text-muted" style={{ textDecoration: "none", fontSize: 13 }}>
          ← Projects
        </Link>
        <strong>{project.name}</strong>
      </div>

      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <button className="btn btn-sm" onClick={() => undo()} disabled={!canUndo} title="Undo">
          ↶ Undo
        </button>
        <button className="btn btn-sm" onClick={() => redo()} disabled={!canRedo} title="Redo">
          ↷ Redo
        </button>
        <button
          className="btn btn-sm"
          onClick={() => setCompareMode(isComparing ? "none" : "slider")}
          title="Compare the original photo against the selected revision"
          style={{
            background: isComparing ? "var(--color-surface-muted)" : undefined,
            borderColor: isComparing ? "var(--color-primary)" : undefined,
          }}
        >
          {isComparing ? "✓ Compare" : "Compare"}
        </button>
        <button className="btn btn-sm" onClick={() => onExport("png")} disabled={isExporting}>
          Export PNG
        </button>
        <button className="btn btn-sm" onClick={() => onExport("jpg")} disabled={isExporting}>
          Export JPG
        </button>
      </div>
    </div>
  );
}
