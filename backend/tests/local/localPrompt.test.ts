import { describe, expect, it } from "vitest";
import { buildLocalPromptSummary } from "../../src/ai/providers/local/localPrompt.js";

const paint = (id: number, color_name: string, hex_value: string) => ({
  id,
  color_name,
  hex_value,
  r_value: 1,
  g_value: 2,
  b_value: 3,
});

describe("buildLocalPromptSummary", () => {
  it("never includes catalog IDs, HEX, or RGB values", () => {
    const prompt = buildLocalPromptSummary({
      taskType: "visualize-paint",
      resolvedColors: [
        { surfaceKey: "primary_wall", paint: paint(2, "Abyss", "#686E6D") },
        { surfaceKey: "trim", paint: paint(6, "Terracotta Clay", "#B5651B") },
        { surfaceKey: "door", paint: paint(10, "Muted Rust", "#8B4A38") },
      ],
    });

    expect(prompt).not.toMatch(/#[0-9A-Fa-f]{6}/); // no hex codes
    expect(prompt).not.toMatch(/\b(2|6|10)\b/); // no bare paint IDs
    expect(prompt.toLowerCase()).not.toContain("rgb");
    expect(prompt.toLowerCase()).not.toContain("paint id");
    // Human color names still appear - that's the point.
    expect(prompt).toContain("Abyss");
    expect(prompt).toContain("Terracotta Clay");
    expect(prompt).toContain("Muted Rust");
  });

  it("never includes the long restriction/preservation rule text sent to Gemini/OpenAI", () => {
    const prompt = buildLocalPromptSummary({
      taskType: "visualize-paint",
      resolvedColors: [{ surfaceKey: "primary_wall", paint: paint(2, "Abyss", "#686E6D") }],
    });

    expect(prompt).not.toContain("never invent, approximate, or substitute");
    expect(prompt).not.toContain("Do not redesign or alter");
  });

  it("stays within a short word budget even with every surface assigned", () => {
    const allSurfaceKeys = [
      "primary_wall",
      "trim",
      "door",
      "window",
      "roof",
      "balcony",
      "railing",
      "column",
      "ceiling",
      "gate",
      "compound_wall",
      "other",
    ];
    const prompt = buildLocalPromptSummary({
      taskType: "visualize-paint",
      resolvedColors: allSurfaceKeys.map((key, i) => ({
        surfaceKey: key,
        paint: paint(i + 1, `Color Name ${i + 1}`, "#000000"),
      })),
    });

    const wordCount = prompt.trim().split(/\s+/).length;
    // ~1.3-1.5 tokens/word for CLIP BPE - 50 words stays safely under the
    // 70-token target even in the worst case (every surface assigned).
    expect(wordCount).toBeLessThanOrEqual(50);
  });

  it("has no per-floor logic - primary_wall carries the walls treatment regardless of surface count", () => {
    const prompt = buildLocalPromptSummary({
      taskType: "visualize-paint",
      resolvedColors: [{ surfaceKey: "primary_wall", paint: paint(2, "Sage Green", "#9CAF88") }],
    });

    expect(prompt.toLowerCase()).not.toMatch(/floor/);
    expect(prompt).toContain("Sage Green");
  });

  it("produces a short, task-appropriate prompt with no colors for non-paint tasks", () => {
    const prompt = buildLocalPromptSummary({ taskType: "remove-objects", resolvedColors: [] });
    expect(prompt.length).toBeGreaterThan(0);
    expect(prompt.trim().split(/\s+/).length).toBeLessThanOrEqual(20);
  });
});
