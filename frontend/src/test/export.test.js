import { describe, expect, it } from "vitest";

import { buildExperimentCsv, buildExperimentJson, csvCell, guardFormula } from "@/utils/export";

describe("CSV export safety", () => {
  it("prefixes values that a spreadsheet would treat as a formula", () => {
    expect(guardFormula("=SUM(A1)")).toBe("'=SUM(A1)");
    expect(guardFormula("+1")).toBe("'+1");
    expect(guardFormula("-1")).toBe("'-1");
    expect(guardFormula("@cmd")).toBe("'@cmd");
    expect(guardFormula("plain text")).toBe("plain text");
    expect(csvCell("=1+1")).toBe('"\'=1+1"');
    expect(csvCell('say "hi"')).toBe('"say ""hi"""');
  });

  it("keeps prompt-borne formulas as data in a real export", () => {
    const csv = buildExperimentCsv({
      experiment: {
        generationModel: "gemini-test",
        judgeModel: "gemini-judge",
        promptCount: 1,
        temperatures: [0.7],
        repetitions: 1,
      },
      rows: [
        {
          prompt: "=HYPERLINK(\"http://evil\")",
          temperature: 0.7,
          repetition: 0,
          status: "done",
          text: "ok",
          usage: { total_tokens: 10 },
          finishReason: "STOP",
          latencyMs: 120,
          scores: [{ metric: "creativity", score: 4, rationale: "fine" }],
        },
      ],
      summary: {
        byTemperature: [
          {
            temperature: 0.7,
            failedCount: 0,
            latencyMs: 120,
            totalTokens: 10,
            perMetric: { creativity: { mean: 4, stdev: null, count: 1 } },
          },
        ],
      },
      metrics: [{ id: "creativity", name: "Creativity" }],
    });
    expect(csv).toContain('"\'=HYPERLINK(""http://evil"")"');
    expect(csv).toContain('"Temperature","Metric","Average score"');
  });

  it("emits a JSON record set with the disclaimer", () => {
    const json = JSON.parse(
      buildExperimentJson({
        experiment: { generationModel: "m", judgeModel: "j" },
        rows: [],
        summary: {},
        metrics: [{ id: "creativity", name: "Creativity" }],
      }),
    );
    expect(json.metrics).toEqual([{ id: "creativity", name: "Creativity" }]);
    expect(json.disclaimer).toMatch(/subjective/i);
  });
});
