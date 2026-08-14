import { afterEach, describe, expect, it, vi } from "vitest";
import sharp from "sharp";

/**
 * localImage.ts deliberately uses undici's own `fetch` export (paired with
 * its own `Agent`) rather than the ambient global fetch - see the comment
 * above `longTimeoutDispatcher` in localImage.ts for why. So the mock target
 * here is the "undici" module, not globalThis.fetch.
 */
const { fetchMock } = vi.hoisted(() => ({ fetchMock: vi.fn() }));
vi.mock("undici", async (importOriginal) => {
  const actual = await importOriginal<typeof import("undici")>();
  return { ...actual, fetch: fetchMock };
});

const { generateVisualizationWithLocalService } = await import("../../src/ai/providers/local/localImage.js");

const input = {
  imageBytes: Buffer.from("fake-image"),
  mimeType: "image/png",
  promptText: "test prompt",
  taskType: "visualize-paint" as const,
  resolvedColors: [],
};

function mockFetchOnce(response: { ok: boolean; status: number; json: () => Promise<unknown> }) {
  fetchMock.mockResolvedValue(response);
}

/** A real, decodable PNG with meaningful pixel variance - not blank/black -
 * for tests that need generateVisualizationWithLocalService's sharp-based
 * validation (readability, dimensions, blank/black detection) to pass. */
async function realNonBlankPng(): Promise<Buffer> {
  const noise = Buffer.alloc(32 * 32 * 3);
  for (let i = 0; i < noise.length; i++) noise[i] = (i * 37) % 256;
  return sharp(noise, { raw: { width: 32, height: 32, channels: 3 } }).png().toBuffer();
}

async function blankBlackPng(): Promise<Buffer> {
  return sharp({ create: { width: 32, height: 32, channels: 3, background: { r: 0, g: 0, b: 0 } } })
    .png()
    .toBuffer();
}

describe("generateVisualizationWithLocalService", () => {
  afterEach(() => {
    fetchMock.mockReset();
  });

  it("accepts a valid, non-blank image response", async () => {
    const png = await realNonBlankPng();
    mockFetchOnce({
      ok: true,
      status: 200,
      json: async () => ({ image: png.toString("base64"), mimeType: "image/png" }),
    });
    const result = await generateVisualizationWithLocalService("http://127.0.0.1:8088", input);
    expect(result.mimeType).toBe("image/png");
    expect(result.imageBytes.length).toBeGreaterThan(0);
  });

  it("fails explicitly when the output bytes are not a readable image", async () => {
    mockFetchOnce({
      ok: true,
      status: 200,
      json: async () => ({ image: Buffer.from("not-a-real-image").toString("base64"), mimeType: "image/png" }),
    });
    await expect(generateVisualizationWithLocalService("http://127.0.0.1:8088", input)).rejects.toMatchObject({
      stage: "local-image-unreadable",
      retryable: true,
    });
  });

  it("fails explicitly on a blank/black image (Section 25/47 - 200 is never trusted alone)", async () => {
    const png = await blankBlackPng();
    mockFetchOnce({
      ok: true,
      status: 200,
      json: async () => ({ image: png.toString("base64"), mimeType: "image/png" }),
    });
    await expect(generateVisualizationWithLocalService("http://127.0.0.1:8088", input)).rejects.toMatchObject({
      stage: "local-image-blank-output",
      retryable: true,
    });
  });

  it("fails explicitly when the service is unreachable", async () => {
    fetchMock.mockRejectedValue(new Error("ECONNREFUSED"));
    await expect(generateVisualizationWithLocalService("http://127.0.0.1:8088", input)).rejects.toMatchObject({
      stage: "local-image-service-unavailable",
      retryable: true,
    });
  });

  it("maps a 500 to a retryable service error", async () => {
    mockFetchOnce({ ok: false, status: 500, json: async () => ({ error: "GPU out of memory" }) });
    await expect(generateVisualizationWithLocalService("http://127.0.0.1:8088", input)).rejects.toMatchObject({
      stage: "local-image-service-error",
      retryable: true,
    });
  });

  it("surfaces the service's own error message on a 4xx rejection", async () => {
    mockFetchOnce({ ok: false, status: 400, json: async () => ({ error: "Unsupported mimeType: text/plain" }) });
    await expect(generateVisualizationWithLocalService("http://127.0.0.1:8088", input)).rejects.toMatchObject({
      stage: "local-image-rejected",
      message: "Unsupported mimeType: text/plain",
      retryable: false,
    });
  });

  it("fails explicitly when no image is returned", async () => {
    mockFetchOnce({ ok: true, status: 200, json: async () => ({}) });
    await expect(generateVisualizationWithLocalService("http://127.0.0.1:8088", input)).rejects.toMatchObject({
      stage: "local-image-no-image",
    });
  });

  it("fails explicitly on an empty image payload", async () => {
    mockFetchOnce({ ok: true, status: 200, json: async () => ({ image: "", mimeType: "image/png" }) });
    await expect(generateVisualizationWithLocalService("http://127.0.0.1:8088", input)).rejects.toMatchObject({
      stage: "local-image-no-image",
    });
  });

  it("fails explicitly on an unexpected mime type", async () => {
    mockFetchOnce({
      ok: true,
      status: 200,
      json: async () => ({ image: Buffer.from("x").toString("base64"), mimeType: "text/plain" }),
    });
    await expect(generateVisualizationWithLocalService("http://127.0.0.1:8088", input)).rejects.toMatchObject({
      stage: "local-image-invalid-mime",
    });
  });
});
