import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { paintsApi } from "../../api/paints";
import type { Paint } from "../../api/types";

const PRODUCT_LINES = [
  { key: "", label: "All lines" },
  { key: "jotashield", label: "Jotashield" },
  { key: "majestic", label: "Majestic" },
  { key: "brightshine", label: "BrightShine" },
  { key: "colorfuleco", label: "ColorfulEco" },
  { key: "tenprotect", label: "10Protect" },
  { key: "sevenprotect", label: "7Protect" },
  { key: "surprised", label: "Surprised" },
];

const RECENT_KEY = "paint-ai-studio:recent-paints";
const FAVORITES_KEY = "paint-ai-studio:favorite-paints";

function readIds(key: string): number[] {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "[]");
  } catch {
    return [];
  }
}

function rememberRecent(paintId: number) {
  const ids = readIds(RECENT_KEY).filter((id) => id !== paintId);
  ids.unshift(paintId);
  localStorage.setItem(RECENT_KEY, JSON.stringify(ids.slice(0, 12)));
}

interface CatalogPanelProps {
  selectedPaintId: number | null;
  onSelect: (paint: Paint) => void;
}

export default function CatalogPanel({ selectedPaintId, onSelect }: CatalogPanelProps) {
  const [search, setSearch] = useState("");
  const [productLine, setProductLine] = useState("");
  const [favorites, setFavorites] = useState<number[]>(() => readIds(FAVORITES_KEY));

  const catalogQuery = useQuery({
    queryKey: ["paints", productLine],
    queryFn: () => paintsApi.list(productLine || undefined),
  });

  const searchQuery = useQuery({
    queryKey: ["paints-search", search],
    queryFn: () => paintsApi.search(search),
    enabled: search.trim().length > 0,
  });

  const paints = search.trim().length > 0 ? searchQuery.data : catalogQuery.data;

  const recentPaints = useMemo(() => {
    const ids = readIds(RECENT_KEY);
    return ids.map((id) => (catalogQuery.data ?? []).find((p) => p.id === id)).filter((p): p is Paint => !!p);
  }, [catalogQuery.data]);

  function toggleFavorite(paintId: number) {
    setFavorites((prev) => {
      const next = prev.includes(paintId) ? prev.filter((id) => id !== paintId) : [...prev, paintId];
      localStorage.setItem(FAVORITES_KEY, JSON.stringify(next));
      return next;
    });
  }

  function handleSelect(paint: Paint) {
    rememberRecent(paint.id);
    onSelect(paint);
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <input
        placeholder="Search by name or code..."
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        style={{ padding: "8px 10px", border: "1px solid var(--color-border)", borderRadius: 6 }}
      />
      <select
        value={productLine}
        onChange={(e) => setProductLine(e.target.value)}
        style={{ padding: "6px 8px", border: "1px solid var(--color-border)", borderRadius: 6 }}
      >
        {PRODUCT_LINES.map((line) => (
          <option key={line.key} value={line.key}>
            {line.label}
          </option>
        ))}
      </select>

      {recentPaints.length > 0 && search.trim().length === 0 ? (
        <div>
          <p className="text-muted" style={{ fontSize: 11, textTransform: "uppercase", margin: "0 0 6px" }}>
            Recently used
          </p>
          <Swatches paints={recentPaints} selectedPaintId={selectedPaintId} favorites={favorites} onSelect={handleSelect} onToggleFavorite={toggleFavorite} />
        </div>
      ) : null}

      <div className="scroll-y" style={{ maxHeight: 360 }}>
        {(catalogQuery.isLoading || searchQuery.isLoading) && <p className="text-muted">Loading catalog...</p>}
        {paints && paints.length === 0 && <p className="text-muted">No colors found.</p>}
        {paints && (
          <Swatches paints={paints} selectedPaintId={selectedPaintId} favorites={favorites} onSelect={handleSelect} onToggleFavorite={toggleFavorite} />
        )}
      </div>
    </div>
  );
}

function Swatches({
  paints,
  selectedPaintId,
  favorites,
  onSelect,
  onToggleFavorite,
}: {
  paints: Paint[];
  selectedPaintId: number | null;
  favorites: number[];
  onSelect: (paint: Paint) => void;
  onToggleFavorite: (id: number) => void;
}) {
  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(72px, 1fr))", gap: 8 }} role="listbox">
      {paints.map((paint) => (
        <button
          key={paint.id}
          role="option"
          aria-selected={selectedPaintId === paint.id}
          onClick={() => onSelect(paint)}
          title={`${paint.color_name} (${paint.color_code})`}
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: 4,
            padding: 4,
            border: selectedPaintId === paint.id ? "2px solid var(--color-primary)" : "1px solid transparent",
            borderRadius: 8,
            background: "none",
            position: "relative",
          }}
        >
          <span
            style={{
              width: 40,
              height: 40,
              borderRadius: 8,
              background: paint.hex_value,
              border: "1px solid var(--color-border)",
              display: "block",
            }}
          />
          <span style={{ fontSize: 10, textAlign: "center", lineHeight: 1.2, maxWidth: 68, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
            {paint.color_name}
          </span>
          <span
            onClick={(e) => {
              e.stopPropagation();
              onToggleFavorite(paint.id);
            }}
            style={{ position: "absolute", top: -2, right: -2, fontSize: 12, cursor: "pointer" }}
          >
            {favorites.includes(paint.id) ? "★" : ""}
          </span>
        </button>
      ))}
    </div>
  );
}
