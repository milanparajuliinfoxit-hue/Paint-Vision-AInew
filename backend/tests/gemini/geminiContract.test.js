import { describe, expect, it } from "vitest";
import { understandImageWithGemini } from "../../src/ai/providers/gemini/geminiVision.js";
import { generateVisualizationWithGemini } from "../../src/ai/providers/gemini/geminiImage.js";
import { AiProviderError } from "../../src/ai/providers/provider.js";
/**
 * These tests mock only the SDK boundary (client.models.generateContent) -
 * the same call our real geminiClient.ts makes over HTTPS. They verify that
 * our response validation (Section 25) rejects every non-success shape
 * explicitly instead of fabricating a successful revision (Section 47).
 */
function fakeClient(generateContent) {
    return { models: { generateContent } };
}
const input = { imageBytes: Buffer.from("fake-image-bytes"), mimeType: "image/png" };
describe("Gemini vision contract", () => {
    it("parses a well-formed structured understanding response", async () => {
        const client = fakeClient(async () => ({
            text: JSON.stringify({
                summary: "A single-story house with a tiled roof.",
                surfaces: [{ key: "primary_wall", label: "Primary Wall", confidence: 0.94 }],
            }),
        }));
        const result = await understandImageWithGemini(client, "gemini-2.5-flash", input);
        expect(result.surfaces).toHaveLength(1);
        expect(result.summary).toContain("house");
    });
    it("fails explicitly on a text-only / empty response", async () => {
        const client = fakeClient(async () => ({ text: "" }));
        await expect(understandImageWithGemini(client, "model", input)).rejects.toThrow(AiProviderError);
    });
    it("fails explicitly on malformed JSON", async () => {
        const client = fakeClient(async () => ({ text: "not json {{{" }));
        await expect(understandImageWithGemini(client, "model", input)).rejects.toMatchObject({
            stage: "gemini-malformed-response",
        });
    });
    it("fails explicitly when the JSON does not match the expected schema", async () => {
        const client = fakeClient(async () => ({ text: JSON.stringify({ unexpected: true }) }));
        await expect(understandImageWithGemini(client, "model", input)).rejects.toMatchObject({
            stage: "gemini-schema-mismatch",
        });
    });
    it("maps a 401 to a non-retryable auth failure", async () => {
        const client = fakeClient(async () => {
            throw { status: 401 };
        });
        await expect(understandImageWithGemini(client, "model", input)).rejects.toMatchObject({
            stage: "gemini-auth",
            retryable: false,
        });
    });
    it("maps a 429 to a retryable rate-limit failure", async () => {
        const client = fakeClient(async () => {
            throw { status: 429 };
        });
        await expect(understandImageWithGemini(client, "model", input)).rejects.toMatchObject({
            stage: "gemini-rate-limited",
            retryable: true,
        });
    });
    it("maps a 500 to a retryable upstream-unavailable failure", async () => {
        const client = fakeClient(async () => {
            throw { status: 500 };
        });
        await expect(understandImageWithGemini(client, "model", input)).rejects.toMatchObject({
            stage: "gemini-unavailable",
            retryable: true,
        });
    });
});
describe("Gemini image generation contract", () => {
    const genInput = { ...input, promptText: "test prompt" };
    it("accepts a valid inline image candidate", async () => {
        const client = fakeClient(async () => ({
            candidates: [
                {
                    finishReason: "STOP",
                    content: { parts: [{ inlineData: { mimeType: "image/png", data: Buffer.from("img").toString("base64") } }] },
                },
            ],
        }));
        const result = await generateVisualizationWithGemini(client, "model", genInput);
        expect(result.mimeType).toBe("image/png");
        expect(result.imageBytes.length).toBeGreaterThan(0);
    });
    it("fails explicitly when there are no candidates", async () => {
        const client = fakeClient(async () => ({ candidates: [] }));
        await expect(generateVisualizationWithGemini(client, "model", genInput)).rejects.toMatchObject({
            stage: "gemini-no-candidate",
        });
    });
    it("fails explicitly on a text-only response (no inline image)", async () => {
        const client = fakeClient(async () => ({
            candidates: [{ finishReason: "STOP", content: { parts: [{ text: "Here is a description instead." }] } }],
        }));
        await expect(generateVisualizationWithGemini(client, "model", genInput)).rejects.toMatchObject({
            stage: "gemini-no-image",
        });
    });
    it("fails explicitly on a safety refusal", async () => {
        const client = fakeClient(async () => ({
            candidates: [{ finishReason: "SAFETY", content: { parts: [] } }],
        }));
        await expect(generateVisualizationWithGemini(client, "model", genInput)).rejects.toMatchObject({
            stage: "gemini-refusal",
            retryable: false,
        });
    });
    it("fails explicitly on an empty image payload", async () => {
        const client = fakeClient(async () => ({
            candidates: [{ finishReason: "STOP", content: { parts: [{ inlineData: { mimeType: "image/png", data: "" } }] } }],
        }));
        await expect(generateVisualizationWithGemini(client, "model", genInput)).rejects.toMatchObject({
            stage: "gemini-empty-image",
        });
    });
    it("propagates a timeout as a retryable transport error", async () => {
        const client = fakeClient(async () => {
            const err = new Error("timeout of 30000ms exceeded");
            throw err;
        });
        await expect(generateVisualizationWithGemini(client, "model", genInput)).rejects.toMatchObject({
            stage: "gemini-transport-error",
            retryable: true,
        });
    });
    it("maps a 403 to a non-retryable auth failure", async () => {
        const client = fakeClient(async () => {
            throw { status: 403 };
        });
        await expect(generateVisualizationWithGemini(client, "model", genInput)).rejects.toMatchObject({
            stage: "gemini-auth",
            retryable: false,
        });
    });
});
//# sourceMappingURL=geminiContract.test.js.map