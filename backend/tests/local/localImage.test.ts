import { afterEach, describe, expect, it, vi } from "vitest";
import { generateVisualizationWithLocalService } from "../../src/ai/providers/local/localImage.js";

const input = { imageBytes: Buffer.from("fake-image"), mimeType: "image/png", promptText: "test prompt" };

function mockFetchOnce(response: { ok: boolean; status: number; json: () => Promise<unknown> }) {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response));
}

describe("generateVisualizationWithLocalService", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("accepts a valid image response", async () => {
    mockFetchOnce({
      ok: true,
      status: 200,
      json: async () => ({ image: Buffer.from("img-bytes").toString("base64"), mimeType: "image/png" }),
    });
    const result = await generateVisualizationWithLocalService("http://127.0.0.1:8088", input);
    expect(result.mimeType).toBe("image/png");
    expect(result.imageBytes.length).toBeGreaterThan(0);
  });

  it("fails explicitly when the service is unreachable", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("ECONNREFUSED")));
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
