import { describe, expect, it } from "vitest";

import { buildGenerationPayload, parseSseLine } from "@/services/api";

const BASE = {
  model: "gemini-test",
  systemInstruction: "Be brief.",
  prompt: "Hello",
  settings: {
    temperature: 0.7,
    top_p: 0.95,
    top_k: null,
    max_output_tokens: 512,
    stop_sequences: [],
    streaming: true,
    thinkingEnabled: false,
    thinkingBudget: 1024,
  },
};

describe("buildGenerationPayload", () => {
  it("omits unset model-default parameters instead of sending zeros", () => {
    const payload = buildGenerationPayload(BASE);
    expect(payload).toEqual({
      model: "gemini-test",
      prompt: "Hello",
      system_instruction: "Be brief.",
      temperature: 0.7,
      top_p: 0.95,
      max_output_tokens: 512,
    });
    expect("top_k" in payload).toBe(false);
    expect("thinking" in payload).toBe(false);
    expect("stop_sequences" in payload).toBe(false);
  });

  it("includes thinking config and stop sequences only when enabled", () => {
    const payload = buildGenerationPayload({
      ...BASE,
      settings: {
        ...BASE.settings,
        top_k: 40,
        stop_sequences: ["\n\n", "END"],
        thinkingEnabled: true,
        thinkingBudget: 2048,
      },
    });
    expect(payload.top_k).toBe(40);
    expect(payload.stop_sequences).toEqual(["\n\n", "END"]);
    expect(payload.thinking).toEqual({ enabled: true, budget: 2048 });
  });

  it("leaves a blank system instruction out", () => {
    expect("system_instruction" in buildGenerationPayload({ ...BASE, systemInstruction: "  " })).toBe(false);
  });
});

describe("parseSseLine", () => {
  it("parses data lines and ignores comments or malformed payloads", () => {
    expect(parseSseLine('data: {"type":"chunk","text":"hi"}')).toEqual({ type: "chunk", text: "hi" });
    expect(parseSseLine(": keep-alive")).toBeNull();
    expect(parseSseLine("data: {oops")).toBeNull();
    expect(parseSseLine("event: ping")).toBeNull();
  });
});
