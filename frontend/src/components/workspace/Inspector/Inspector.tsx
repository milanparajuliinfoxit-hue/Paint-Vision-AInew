import { useState } from "react";
import type { Layer, Paint, Revision } from "../../../api/types";
import { surfaceLabelFor } from "../../../lib/surfaces";
import { useEditorStore } from "../../../store/editorStore";
import SurfacesPanel from "./SurfacesPanel";
import LayersPanel from "./LayersPanel";
import RevisionsPanel from "./RevisionsPanel";
import ComparePanel from "./ComparePanel";
import CatalogPanel from "../../catalog/CatalogPanel";

type Tab = "surfaces" | "catalog" | "layers" | "revisions" | "compare";

const TABS: Array<{ id: Tab; label: string }> = [
  { id: "surfaces", label: "Surfaces" },
  { id: "catalog", label: "Catalog" },
  { id: "layers", label: "Layers" },
  { id: "revisions", label: "Revisions" },
  { id: "compare", label: "Compare" },
];

interface InspectorProps {
  projectId: number;
  layers: Layer[];
  paints: Paint[];
  revisions: Revision[];
  currentRevisionId: number | null;
  onUseRevision: (revisionId: number) => void;
  onAssignColor: (surfaceKey: string, layer: Layer | null, paint: Paint) => void;
}

export default function Inspector({
  projectId: _projectId,
  layers,
  paints,
  revisions,
  currentRevisionId,
  onUseRevision,
  onAssignColor,
}: InspectorProps) {
  const [tab, setTab] = useState<Tab>("surfaces");
  const activeSurfaceKey = useEditorStore((s) => s.activeSurfaceKey);
  const setActiveSurfaceKey = useEditorStore((s) => s.setActiveSurfaceKey);
  const setActiveLayerId = useEditorStore((s) => s.setActiveLayerId);

  const pendingLayer = activeSurfaceKey ? layers.find((l) => l.surface_key === activeSurfaceKey) ?? null : null;
  const selectedPaintId = pendingLayer?.paint_id ?? null;

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100%" }}>
      <div style={{ display: "flex", borderBottom: "1px solid var(--color-border)" }}>
        {TABS.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            style={{
              flex: 1,
              padding: "10px 4px",
              background: "none",
              border: "none",
              borderBottom: tab === t.id ? "2px solid var(--color-primary)" : "2px solid transparent",
              fontWeight: tab === t.id ? 600 : 400,
              fontSize: 12,
            }}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="scroll-y" style={{ flex: 1, padding: 14 }}>
        {tab === "surfaces" && (
          <>
            <SurfacesPanel
              layers={layers}
              paints={paints}
              onSelectSurface={(key) => {
                setActiveSurfaceKey(key);
                setTab("catalog");
              }}
            />
          </>
        )}

        {tab === "catalog" && (
          <div>
            {activeSurfaceKey ? (
              <p style={{ marginTop: 0, fontSize: 12 }}>
                Choose a catalog color for <strong>{surfaceLabelFor(activeSurfaceKey)}</strong>
              </p>
            ) : (
              <p className="text-muted" style={{ marginTop: 0, fontSize: 12 }}>
                Select a surface first, or browse the catalog freely.
              </p>
            )}
            <CatalogPanel
              selectedPaintId={selectedPaintId}
              onSelect={(paint) => {
                if (!activeSurfaceKey) return;
                onAssignColor(activeSurfaceKey, pendingLayer, paint);
              }}
            />
          </div>
        )}

        {tab === "layers" && (
          <LayersPanel projectId={_projectId} layers={layers} paints={paints} />
        )}

        {tab === "revisions" && (
          <RevisionsPanel
            revisions={revisions}
            currentRevisionId={currentRevisionId}
            onUse={(id) => {
              onUseRevision(id);
              setActiveLayerId(null);
            }}
          />
        )}

        {tab === "compare" && <ComparePanel />}
      </div>
    </div>
  );
}
