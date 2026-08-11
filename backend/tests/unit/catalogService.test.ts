import { describe, expect, it, vi } from "vitest";
import { CatalogService } from "../../src/services/catalog/catalogService.js";
import type { Paint, PaintsRepository } from "../../src/repositories/paintsRepository.js";
import { AppError } from "../../src/utils/AppError.js";

function makePaint(overrides: Partial<Paint> = {}): Paint {
  return {
    id: 101,
    s_id: null,
    color_code: "AD-101",
    color_name: "Adagio",
    tenprotect: false,
    brightshine: false,
    colorfuleco: false,
    jotashield: true,
    majestic: false,
    sevenprotect: false,
    surprised: false,
    r_value: 239,
    g_value: 228,
    b_value: 205,
    hex_value: "#EFE4CD",
    is_deleted: false,
    created_at: "2026-01-01 00:00:00",
    updated_at: "2026-01-01 00:00:00",
    ...overrides,
  };
}

describe("CatalogService.resolveSurfaceColors", () => {
  it("resolves every surface to its catalog paint when all ids exist", async () => {
    const wall = makePaint({ id: 101 });
    const trim = makePaint({ id: 245, color_name: "Abyss" });
    const repo = {
      findByIds: vi.fn().mockResolvedValue([wall, trim]),
    } as unknown as PaintsRepository;

    const service = new CatalogService(repo);
    const resolved = await service.resolveSurfaceColors({ primary_wall: 101, trim: 245 });

    expect(resolved).toHaveLength(2);
    expect(resolved.find((r) => r.surfaceKey === "primary_wall")?.paint.color_name).toBe("Adagio");
  });

  it("rejects a paint id that does not exist in the catalog (never invents a color)", async () => {
    const repo = {
      findByIds: vi.fn().mockResolvedValue([]),
    } as unknown as PaintsRepository;

    const service = new CatalogService(repo);
    await expect(service.resolveSurfaceColors({ primary_wall: 999999 })).rejects.toThrow(AppError);
  });

  it("rejects an empty selection", async () => {
    const repo = { findByIds: vi.fn() } as unknown as PaintsRepository;
    const service = new CatalogService(repo);
    await expect(service.resolveSurfaceColors({})).rejects.toThrow(AppError);
  });

  it("rejects when only some of the requested ids resolve", async () => {
    const wall = makePaint({ id: 101 });
    const repo = {
      findByIds: vi.fn().mockResolvedValue([wall]),
    } as unknown as PaintsRepository;

    const service = new CatalogService(repo);
    await expect(
      service.resolveSurfaceColors({ primary_wall: 101, trim: 999999 })
    ).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
  });
});
