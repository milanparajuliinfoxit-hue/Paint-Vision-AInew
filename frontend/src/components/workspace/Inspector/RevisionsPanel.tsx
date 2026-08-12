import type { Revision } from "../../../api/types";
import { useEditorStore } from "../../../store/editorStore";

interface RevisionsPanelProps {
  revisions: Revision[];
  currentRevisionId: number | null;
  onUse: (revisionId: number) => void;
}

const STATUS_LABEL: Record<string, string> = {
  pending: "Pending",
  processing: "Processing",
  succeeded: "Ready",
  failed: "Failed",
};

export default function RevisionsPanel({ revisions, currentRevisionId, onUse }: RevisionsPanelProps) {
  const setCompareMode = useEditorStore((s) => s.setCompareMode);

  if (revisions.length === 0) return <p className="text-muted">No revisions yet.</p>;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      {[...revisions].reverse().map((revision, idx) => {
        const revisionNumber = revisions.length - idx;
        const isCurrent = revision.id === currentRevisionId;
        return (
          <div
            key={revision.id}
            className="panel"
            style={{ padding: 10, borderColor: isCurrent ? "var(--color-primary)" : undefined }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 4 }}>
              <span style={{ fontWeight: 600, fontSize: 13 }}>Revision {String(revisionNumber).padStart(2, "0")}</span>
              <span className={`badge badge-${revision.status}`}>{STATUS_LABEL[revision.status] ?? revision.status}</span>
            </div>
            <p style={{ margin: "0 0 8px", fontSize: 12 }} className="text-muted">
              {revision.label ?? revision.task_type}
            </p>
            {revision.status === "failed" && revision.error_message ? (
              <p className="error-banner" style={{ marginBottom: 8 }}>
                {revision.error_message}
              </p>
            ) : null}
            <div style={{ display: "flex", gap: 6 }}>
              <button
                className="btn btn-sm"
                disabled={isCurrent || revision.status !== "succeeded"}
                onClick={() => onUse(revision.id)}
              >
                {isCurrent ? "Current" : "Use"}
              </button>
              <button
                className="btn btn-sm"
                onClick={() => {
                  onUse(revision.id);
                  setCompareMode("slider");
                }}
                disabled={revision.status !== "succeeded"}
              >
                Compare
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}
