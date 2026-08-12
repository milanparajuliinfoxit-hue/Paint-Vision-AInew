import { useQueryClient } from "@tanstack/react-query";
import type { Layer, Paint } from "../../../api/types";
import { surfaceLabelFor } from "../../../lib/surfaces";
import { layersApi } from "../../../api/layers";
import { useEditorStore } from "../../../store/editorStore";
import { useHistoryStore } from "../../../store/historyStore";

interface LayersPanelProps {
  projectId: number;
  layers: Layer[];
  paints: Paint[];
}

export default function LayersPanel({ projectId, layers, paints }: LayersPanelProps) {
  const queryClient = useQueryClient();
  const activeLayerId = useEditorStore((s) => s.activeLayerId);
  const setActiveLayerId = useEditorStore((s) => s.setActiveLayerId);
  const pushCommand = useHistoryStore((s) => s.push);

  function invalidate() {
    queryClient.invalidateQueries({ queryKey: ["layers", projectId] });
  }

  async function toggleVisible(layer: Layer) {
    const nextVisible = !layer.visible;
    await layersApi.setVisibility(projectId, layer.id, nextVisible);
    pushCommand({
      label: "Toggle layer visibility",
      redo: async () => {
        await layersApi.setVisibility(projectId, layer.id, nextVisible);
        invalidate();
      },
      undo: async () => {
        await layersApi.setVisibility(projectId, layer.id, layer.visible);
        invalidate();
      },
    });
    invalidate();
  }

  async function removeLayer(layer: Layer) {
    await layersApi.remove(projectId, layer.id);
    invalidate();
  }

  if (layers.length === 0) {
    return <p className="text-muted">No layers yet. Select a surface and assign a catalog color to create one.</p>;
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
      {layers.map((layer) => {
        const paint = paints.find((p) => p.id === layer.paint_id);
        return (
          <div
            key={layer.id}
            onClick={() => setActiveLayerId(layer.id)}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              padding: "8px 10px",
              borderRadius: 8,
              border: activeLayerId === layer.id ? "1px solid var(--color-primary)" : "1px solid var(--color-border)",
              cursor: "pointer",
            }}
          >
            <span
              style={{
                width: 18,
                height: 18,
                borderRadius: 4,
                background: paint?.hex_value ?? "#ccc",
                border: "1px solid var(--color-border)",
                flexShrink: 0,
              }}
            />
            <div style={{ flex: 1, minWidth: 0 }}>
              <p style={{ margin: 0, fontSize: 13, fontWeight: 500 }}>{surfaceLabelFor(layer.surface_key)}</p>
              <p className="text-muted" style={{ margin: 0, fontSize: 11 }}>
                {paint?.color_name ?? "No color"} {layer.mask_path ? "· masked" : "· full surface"}
              </p>
            </div>
            <button
              className="btn btn-sm"
              onClick={(e) => {
                e.stopPropagation();
                toggleVisible(layer);
              }}
              title={layer.visible ? "Hide layer" : "Show layer"}
            >
              {layer.visible ? "Hide" : "Show"}
            </button>
            <button
              className="btn btn-sm btn-danger"
              onClick={(e) => {
                e.stopPropagation();
                removeLayer(layer);
              }}
              title="Delete layer"
            >
              Delete
            </button>
          </div>
        );
      })}
    </div>
  );
}
