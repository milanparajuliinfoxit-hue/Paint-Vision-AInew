/**
 * Semantic surface categories exposed to the dealer (Section 38). A category
 * can contain multiple detected regions (e.g. "windows" -> window 1..4); the
 * user works with the semantic group unless they enter detailed editing.
 */
export const SURFACE_CATEGORIES = [
  { key: "primary_wall", label: "Walls" },
  { key: "trim", label: "Trim" },
  { key: "door", label: "Doors" },
  { key: "window", label: "Windows" },
  { key: "roof", label: "Roof" },
  { key: "balcony", label: "Balcony" },
  { key: "railing", label: "Railings" },
  { key: "column", label: "Pillars / Columns" },
  { key: "ceiling", label: "Ceiling" },
  { key: "gate", label: "Gate" },
  { key: "compound_wall", label: "Compound Wall" },
  { key: "other", label: "Other" },
] as const;

export type SurfaceKey = (typeof SURFACE_CATEGORIES)[number]["key"];

export const SURFACE_KEYS: readonly string[] = SURFACE_CATEGORIES.map((s) => s.key);

export function isKnownSurfaceKey(key: string): key is SurfaceKey {
  return (SURFACE_KEYS as string[]).includes(key);
}

export function surfaceLabel(key: string): string {
  return SURFACE_CATEGORIES.find((s) => s.key === key)?.label ?? key;
}
