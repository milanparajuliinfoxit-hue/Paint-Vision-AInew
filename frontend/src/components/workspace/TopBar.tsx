import { Link } from "react-router-dom";
import { useHistoryStore } from "../../store/historyStore";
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
