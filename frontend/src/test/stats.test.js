import { describe, expect, it } from "vitest";

import { mean, stdev, summarizeExperiment } from "@/utils/stats";

function row(temperature, scores, overrides = {}) {
  return {
    temperature,
    status: "done",
    latencyMs: 500,
    usage: { total_tokens: 100 },
    scores: scores ? Object.entries(scores).map(([metric, score]) => ({ metric, score })) : null,
    ...overrides,
  };
}

describe("stats", () => {
  it("computes mean and sample standard deviation", () => {
    expect(mean([2, 4, 6])).toBe(4);
    expect(stdev([2, 4, 6])).toBeCloseTo(2);
    expect(mean([])).toBeNull();
    expect(stdev([5])).toBeNull();
  });

  it("excludes failed and unscored rows from metric averages", () => {
    const rows = [
      row(0.2, { creativity: 3 }),
      row(0.2, { creativity: 5 }),
      row(0.2, null, { status: "done" }),
      row(0.2, { creativity: 5 }, { status: "failed", text: null }),
      row(0.7, { creativity: 2 }),
    ];
    const summary = summarizeExperiment({ rows, metrics: [{ id: "creativity" }] });
    const cold = summary.byTemperature.find((bucket) => bucket.temperature === 0.2);
    expect(cold.perMetric.creativity.mean).toBe(4);
    expect(cold.perMetric.creativity.count).toBe(2);
    expect(cold.failedCount).toBe(1);
    expect(summary.overall.creativity.count).toBe(3);
    expect(summary.failedRows).toBe(1);
    expect(summary.scoredRows).toBe(3);
  });

  it("reports null rather than zero when no valid samples exist", () => {
    const rows = [row(0.7, null, { status: "failed" })];
    const summary = summarizeExperiment({ rows, metrics: [{ id: "creativity" }] });
    expect(summary.overall.creativity.mean).toBeNull();
    expect(summary.byTemperature[0].perMetric.creativity.mean).toBeNull();
  });
});
