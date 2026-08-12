import { SURFACE_CATEGORIES } from "../../../api/types";
import type { Layer, Paint, SurfaceKey } from "../../../api/types";
import { useEditorStore } from "../../../store/editorStore";

interface SurfacesPanelProps {
  layers: Layer[];
  paints: Paint[];
  onSelectSurface: (surfaceKey: SurfaceKey, existingLayer: Layer | null) => void;
}

export default function SurfacesPanel({ layers, paints, onSelectSurface }: SurfacesPanelProps) {
  const activeSurfaceKey = useEditorStore((s) => s.activeSurfaceKey);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
      {SURFACE_CATEGORIES.map((surface) => {
        const layer = layers.find((l) => l.surface_key === surface.key) ?? null;
        const paint = layer?.paint_id ? paints.find((p) => p.id === layer.paint_id) : null;

        return (
          <button
            key={surface.key}
            onClick={() => onSelectSurface(surface.key, layer)}
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              padding: "8px 10px",
              borderRadius: 8,
              border: activeSurfaceKey === surface.key ? "1px solid var(--color-primary)" : "1px solid transparent",
              background: activeSurfaceKey === surface.key ? "var(--color-surface-muted)" : "none",
              textAlign: "left",
            }}
          >
            <span>{surface.label}</span>
            {paint ? (
              <span style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12 }}>
                <span
                  style={{
                    width: 16,
                    height: 16,
                    borderRadius: 4,
                    background: paint.hex_value,
                    border: "1px solid var(--color-border)",
                  }}
                />
                {paint.color_name}
              </span>
            ) : (
              <span className="text-muted" style={{ fontSize: 12 }}>
                Not set
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
