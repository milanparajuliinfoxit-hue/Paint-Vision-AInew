import { describe, expect, it } from "vitest";
import { understandImageWithOllama } from "../../src/ai/providers/local/localVision.js";
import type { OllamaClient } from "../../src/ai/providers/local/ollamaClient.js";

function fakeClient(response: string): OllamaClient {
  return { generate: async () => ({ model: "llava", response, done: true }) } as OllamaClient;
}

const input = { imageBytes: Buffer.from("fake-image"), mimeType: "image/png" };

describe("understandImageWithOllama", () => {
  it("parses a well-formed structured understanding response", async () => {
    const client = fakeClient(
      JSON.stringify({
        summary: "A two-story house with a tiled roof.",
        surfaces: [{ key: "primary_wall", label: "Primary Wall", confidence: 0.8 }],
      })
    );
    const result = await understandImageWithOllama(client, "llava", input);
    expect(result.surfaces).toHaveLength(1);
    expect(result.summary).toContain("house");
  });

  it("fails explicitly on malformed JSON", async () => {
    const client = fakeClient("not json {{{");
    await expect(understandImageWithOllama(client, "llava", input)).rejects.toMatchObject({
      stage: "ollama-malformed-response",
    });
  });

  it("fails explicitly when the JSON does not match the expected schema", async () => {
    const client = fakeClient(JSON.stringify({ unexpected: true }));
    await expect(understandImageWithOllama(client, "llava", input)).rejects.toMatchObject({
      stage: "ollama-schema-mismatch",
    });
  });

  it("defaults to an empty surfaces array rather than failing when none are reported", async () => {
    const client = fakeClient(JSON.stringify({ summary: "An empty lot." }));
    const result = await understandImageWithOllama(client, "llava", input);
    expect(result.surfaces).toEqual([]);
  });
});
