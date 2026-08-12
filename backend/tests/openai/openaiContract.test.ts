import { describe, expect, it } from "vitest";
import { understandImageWithOpenAi } from "../../src/ai/providers/openai/openaiVision.js";
import { generateVisualizationWithOpenAi } from "../../src/ai/providers/openai/openaiImage.js";
import { AiProviderError } from "../../src/ai/providers/provider.js";

/**
 * These tests mock only the SDK boundary (client.chat.completions.create /
 * client.images.edit) - the same calls our real openaiClient.ts makes over
 * HTTPS. They verify that our response validation rejects every
 * non-success shape explicitly instead of fabricating a successful revision,
 * mirroring tests/gemini/geminiContract.test.ts.
 */
function fakeClient(overrides: { create?: (...args: unknown[]) => unknown; edit?: (...args: unknown[]) => unknown }) {
  return {
    chat: { completions: { create: overrides.create } },
    images: { edit: overrides.edit },
  } as any;
}

const input = { imageBytes: Buffer.from("fake-image-bytes"), mimeType: "image/png" };

describe("OpenAI vision contract", () => {
  it("parses a well-formed structured understanding response", async () => {
    const client = fakeClient({
      create: async () => ({
        choices: [
          {
            message: {
              content: JSON.stringify({
                summary: "A single-story house with a tiled roof.",
                surfaces: [{ key: "primary_wall", label: "Primary Wall", confidence: 0.94 }],
              }),
            },
          },
        ],
      }),
    });

    const result = await understandImageWithOpenAi(client, "gpt-4o", input);
    expect(result.surfaces).toHaveLength(1);
    expect(result.summary).toContain("house");
  });

  it("fails explicitly on a text-only / empty response", async () => {
    const client = fakeClient({ create: async () => ({ choices: [{ message: { content: "" } }] }) });
    await expect(understandImageWithOpenAi(client, "model", input)).rejects.toThrow(AiProviderError);
  });

  it("fails explicitly on malformed JSON", async () => {
    const client = fakeClient({ create: async () => ({ choices: [{ message: { content: "not json {{{" } }] }) });
    await expect(understandImageWithOpenAi(client, "model", input)).rejects.toMatchObject({
      stage: "openai-malformed-response",
    });
  });

  it("fails explicitly when the JSON does not match the expected schema", async () => {
    const client = fakeClient({
      create: async () => ({ choices: [{ message: { content: JSON.stringify({ unexpected: true }) } }] }),
    });
    await expect(understandImageWithOpenAi(client, "model", input)).rejects.toMatchObject({
      stage: "openai-schema-mismatch",
    });
  });

  it("maps a 401 to a non-retryable auth failure", async () => {
    const client = fakeClient({
      create: async () => {
        throw { status: 401 };
      },
    });
    await expect(understandImageWithOpenAi(client, "model", input)).rejects.toMatchObject({
      stage: "openai-auth",
      retryable: false,
    });
  });

  it("maps a 429 to a retryable rate-limit failure", async () => {
    const client = fakeClient({
      create: async () => {
        throw { status: 429 };
      },
    });
    await expect(understandImageWithOpenAi(client, "model", input)).rejects.toMatchObject({
      stage: "openai-rate-limited",
      retryable: true,
    });
  });

  it("maps a 500 to a retryable upstream-unavailable failure", async () => {
    const client = fakeClient({
      create: async () => {
        throw { status: 500 };
      },
    });
    await expect(understandImageWithOpenAi(client, "model", input)).rejects.toMatchObject({
      stage: "openai-unavailable",
      retryable: true,
    });
  });
});

describe("OpenAI image generation contract", () => {
  const genInput = { ...input, promptText: "test prompt" };

  it("accepts a valid base64 image payload", async () => {
    const client = fakeClient({
      edit: async () => ({ data: [{ b64_json: Buffer.from("img").toString("base64") }] }),
    });
    const result = await generateVisualizationWithOpenAi(client, "gpt-image-1", genInput);
    expect(result.mimeType).toBe("image/png");
    expect(result.imageBytes.length).toBeGreaterThan(0);
  });

  it("fails explicitly when there is no image data", async () => {
    const client = fakeClient({ edit: async () => ({ data: [] }) });
    await expect(generateVisualizationWithOpenAi(client, "model", genInput)).rejects.toMatchObject({
      stage: "openai-no-image",
    });
  });

  it("fails explicitly on an empty image payload", async () => {
    const client = fakeClient({ edit: async () => ({ data: [{ b64_json: "" }] }) });
    await expect(generateVisualizationWithOpenAi(client, "model", genInput)).rejects.toMatchObject({
      stage: "openai-no-image",
    });
  });

  it("propagates a timeout as a retryable transport error", async () => {
    const client = fakeClient({
      edit: async () => {
        throw new Error("timeout of 30000ms exceeded");
      },
    });
    await expect(generateVisualizationWithOpenAi(client, "model", genInput)).rejects.toMatchObject({
      stage: "openai-transport-error",
      retryable: true,
    });
  });

  it("maps a 403 to a non-retryable auth failure", async () => {
    const client = fakeClient({
      edit: async () => {
        throw { status: 403 };
      },
    });
    await expect(generateVisualizationWithOpenAi(client, "model", genInput)).rejects.toMatchObject({
      stage: "openai-auth",
      retryable: false,
    });
  });

  it("maps a 429 to a retryable rate-limit failure", async () => {
    const client = fakeClient({
      edit: async () => {
        throw { status: 429 };
      },
    });
    await expect(generateVisualizationWithOpenAi(client, "model", genInput)).rejects.toMatchObject({
      stage: "openai-rate-limited",
      retryable: true,
    });
  });
});
