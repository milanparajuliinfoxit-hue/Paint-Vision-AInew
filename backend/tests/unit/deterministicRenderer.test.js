import { describe, expect, it } from "vitest";
import sharp from "sharp";
import { recolorRegion } from "../../src/services/render/deterministicRenderer.js";
async function solidImage(width, height, r, g, b) {
    return sharp({
        create: { width, height, channels: 3, background: { r, g, b } },
    })
        .png()
        .toBuffer();
}
async function solidMask(width, height, value) {
    return sharp({
        create: { width, height, channels: 3, background: { r: value, g: value, b: value } },
    })
        .greyscale()
        .png()
        .toBuffer();
}
describe("recolorRegion", () => {
    it("is deterministic - identical inputs produce identical output bytes", async () => {
        const base = await solidImage(8, 8, 200, 200, 200);
        const mask = await solidMask(8, 8, 255);
        const color = { r: 50, g: 100, b: 150 };
        const first = await recolorRegion({ baseImage: base, maskImage: mask, color, opacity: 1 });
        const second = await recolorRegion({ baseImage: base, maskImage: mask, color, opacity: 1 });
        expect(first.equals(second)).toBe(true);
    });
    it("leaves pixels outside the mask unchanged", async () => {
        const base = await solidImage(4, 4, 10, 20, 30);
        const mask = await solidMask(4, 4, 0);
        const result = await recolorRegion({ baseImage: base, maskImage: mask, color: { r: 255, g: 0, b: 0 }, opacity: 1 });
        const { data } = await sharp(result).raw().toBuffer({ resolveWithObject: true });
        expect(data[0]).toBe(10);
        expect(data[1]).toBe(20);
        expect(data[2]).toBe(30);
    });
    it("recolors fully within a full-opacity mask", async () => {
        const base = await solidImage(4, 4, 128, 128, 128);
        const mask = await solidMask(4, 4, 255);
        const result = await recolorRegion({ baseImage: base, maskImage: mask, color: { r: 0, g: 200, b: 0 }, opacity: 1 });
        const { data } = await sharp(result).raw().toBuffer({ resolveWithObject: true });
        // Green channel should now dominate over red/blue for a mid-luminance pixel.
        expect(data[1]).toBeGreaterThan(data[0]);
        expect(data[1]).toBeGreaterThan(data[2]);
    });
    it("respects opacity as a partial blend", async () => {
        const base = await solidImage(4, 4, 100, 100, 100);
        const mask = await solidMask(4, 4, 255);
        const full = await recolorRegion({ baseImage: base, maskImage: mask, color: { r: 0, g: 0, b: 255 }, opacity: 1 });
        const half = await recolorRegion({ baseImage: base, maskImage: mask, color: { r: 0, g: 0, b: 255 }, opacity: 0.5 });
        const fullPixels = await sharp(full).raw().toBuffer();
        const halfPixels = await sharp(half).raw().toBuffer();
        // Half-opacity blue channel should sit between the original and full-opacity result.
        expect(halfPixels[2]).toBeLessThan(fullPixels[2]);
        expect(halfPixels[2]).toBeGreaterThan(100);
    });
    it("applies uniformly with no mask (opacity acts as global blend)", async () => {
        const base = await solidImage(4, 4, 50, 50, 50);
        const result = await recolorRegion({ baseImage: base, maskImage: null, color: { r: 255, g: 255, b: 255 }, opacity: 1 });
        const { data } = await sharp(result).raw().toBuffer({ resolveWithObject: true });
        expect(data[0]).toBeGreaterThan(50);
    });
});
//# sourceMappingURL=deterministicRenderer.test.js.map