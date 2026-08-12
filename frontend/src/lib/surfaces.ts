import { SURFACE_CATEGORIES } from "../api/types";

export function surfaceLabelFor(key: string): string {
  return SURFACE_CATEGORIES.find((s) => s.key === key)?.label ?? key;
}
