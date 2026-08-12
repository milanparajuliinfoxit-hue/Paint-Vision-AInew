import { AppError } from "../../utils/AppError.js";
import type { Paint, PaintsRepository } from "../../repositories/paintsRepository.js";

export interface ResolvedSurfaceColor {
  surfaceKey: string;
  paint: Paint;
}

export class CatalogService {
  constructor(private readonly paints: PaintsRepository) {}

  list(productLine?: string) {
    return this.paints.list({ productLine });
  }

  search(term: string) {
    if (!term || term.trim().length === 0) {
      throw AppError.validation("Search term is required");
    }
    return this.paints.search(term.trim());
  }

  async getById(id: number): Promise<Paint> {
    const paint = await this.paints.findById(id);
    if (!paint) throw AppError.notFound("Paint", id);
    return paint;
  }

  /**
   * The single choke point through which every surface -> color mapping
   * must pass. Any paint_id that does not resolve to a real, non-deleted
   * catalog row is rejected here - this is what makes it impossible for a
   * hex value or an AI-invented color to become a "paint" (Section 12.1, 31).
   */
  async resolveSurfaceColors(
    surfaceColors: Record<string, number>
  ): Promise<ResolvedSurfaceColor[]> {
    const entries = Object.entries(surfaceColors);
    if (entries.length === 0) {
      throw AppError.validation("At least one surface color selection is required");
    }

    const ids = [...new Set(entries.map(([, paintId]) => paintId))];
    const found = await this.paints.findByIds(ids);
    const byId = new Map(found.map((p) => [p.id, p]));

    const missing = ids.filter((id) => !byId.has(id));
    if (missing.length > 0) {
      throw AppError.validation("One or more paint IDs do not exist in the catalog", {
        invalidPaintIds: missing,
      });
    }

    return entries.map(([surfaceKey, paintId]) => ({
      surfaceKey,
      paint: byId.get(paintId)!,
    }));
  }
}
