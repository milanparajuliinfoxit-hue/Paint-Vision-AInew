import { describe, expect, it, vi } from "vitest";
import { IntentParserService } from "../../src/services/ai/intentParserService.js";
import type { OllamaClient } from "../../src/ai/providers/local/ollamaClient.js";
import type { Paint, PaintsRepository } from "../../src/repositories/paintsRepository.js";
import { AppError } from "../../src/utils/AppError.js";

function makePaint(overrides: Partial<Paint>): Paint {
  return {
    id: 1,
    s_id: null,
    color_code: "X-1",
    color_name: "Adagio",
    tenprotect: false,
    brightshine: false,
    colorfuleco: false,
    jotashield: false,
    majestic: false,
    sevenprotect: false,
    surprised: false,
    r_value: 0,
    g_value: 0,
    b_value: 0,
    hex_value: "#000000",
    is_deleted: false,
    created_at: "",
    updated_at: "",
    ...overrides,
  };
}

function fakeOllama(responseText: string): OllamaClient {
  return { generate: vi.fn().mockResolvedValue({ model: "kimi-k2", response: responseText, done: true }) } as unknown as OllamaClient;
}

describe("IntentParserService.parseIntent", () => {
  it("resolves an exact color name match to the real catalog paint id", async () => {
    const ollama = fakeOllama(
      JSON.stringify({
        taskType: "visualize-paint",
        surfaceColors: { primary_wall: "Adagio" },
        unresolvedMentions: [],
      })
    );
    const paints = {
      search: vi.fn().mockResolvedValue([makePaint({ id: 101, color_name: "Adagio" })]),
    } as unknown as PaintsRepository;

    const service = new IntentParserService(ollama, "kimi-k2", paints);
    const result = await service.parseIntent("Make the walls Adagio");

    expect(result.taskType).toBe("visualize-paint");
    expect(result.surfaceColors).toEqual({ primary_wall: 101 });
    expect(result.unresolvedMentions).toEqual([]);
  });

  it("never guesses among ambiguous catalog matches - marks them unresolved instead", async () => {
    const ollama = fakeOllama(
      JSON.stringify({
        taskType: "visualize-paint",
        surfaceColors: { primary_wall: "blue" },
        unresolvedMentions: [],
      })
    );
    const paints = {
      search: vi.fn().mockResolvedValue([
        makePaint({ id: 1, color_name: "Deep Blue" }),
        makePaint({ id: 2, color_name: "Sky Blue Wash" }),
      ]),
    } as unknown as PaintsRepository;

    const service = new IntentParserService(ollama, "kimi-k2", paints);
    const result = await service.parseIntent("Make the walls blue");

    expect(result.surfaceColors).toEqual({});
    expect(result.unresolvedMentions).toEqual(["primary_wall: blue"]);
  });

  it("marks a color with no catalog match at all as unresolved", async () => {
    const ollama = fakeOllama(
      JSON.stringify({ taskType: "visualize-paint", surfaceColors: { door: "chartreuse" }, unresolvedMentions: [] })
    );
    const paints = { search: vi.fn().mockResolvedValue([]) } as unknown as PaintsRepository;

    const service = new IntentParserService(ollama, "kimi-k2", paints);
    const result = await service.parseIntent("Paint the door chartreuse");

    expect(result.surfaceColors).toEqual({});
    expect(result.unresolvedMentions).toContain("door: chartreuse");
  });

  it("rejects an unrecognized surface key rather than inventing one", async () => {
    const ollama = fakeOllama(
      JSON.stringify({ taskType: "visualize-paint", surfaceColors: { chimney: "red" }, unresolvedMentions: [] })
    );
    const paints = { search: vi.fn() } as unknown as PaintsRepository;

    const service = new IntentParserService(ollama, "kimi-k2", paints);
    const result = await service.parseIntent("Paint the chimney red");

    expect(result.surfaceColors).toEqual({});
    expect(result.unresolvedMentions).toContain("chimney: red");
    expect(paints.search).not.toHaveBeenCalled();
  });

  it("fails explicitly on malformed JSON from Kimi K2", async () => {
    const ollama = fakeOllama("not json");
    const paints = {} as PaintsRepository;
    const service = new IntentParserService(ollama, "kimi-k2", paints);
    await expect(service.parseIntent("anything")).rejects.toMatchObject({ stage: "ollama-malformed-response" });
  });

  it("fails explicitly when the schema doesn't match", async () => {
    const ollama = fakeOllama(JSON.stringify({ nonsense: true }));
    const paints = {} as PaintsRepository;
    const service = new IntentParserService(ollama, "kimi-k2", paints);
    await expect(service.parseIntent("anything")).rejects.toMatchObject({ stage: "ollama-schema-mismatch" });
  });

  it("rejects empty instruction text before ever calling Kimi K2", async () => {
    const ollama = { generate: vi.fn() } as unknown as OllamaClient;
    const paints = {} as PaintsRepository;
    const service = new IntentParserService(ollama, "kimi-k2", paints);
    await expect(service.parseIntent("   ")).rejects.toThrow(AppError);
    expect(ollama.generate).not.toHaveBeenCalled();
  });
});
