import { describe, expect, it } from "vitest";

import { buildExperimentRows, countExperimentCalls } from "@/hooks/useExperiment";

describe("buildExperimentRows", () => {
  it("expands prompts × temperatures × repetitions", () => {
    const rows = buildExperimentRows({
      prompts: ["a", "b"],
      temperatures: [0.2, 0.7],
      repetitions: 2,
    });
    expect(rows).toHaveLength(8);
    expect(countExperimentCalls({ prompts: ["a", "b"], temperatures: [0.2, 0.7], repetitions: 2 })).toBe(8);
    expect(rows[0]).toMatchObject({
      prompt: "a",
      temperature: 0.2,
      repetition: 0,
      status: "pending",
    });
    expect(new Set(rows.map((row) => row.id)).size).toBe(8);
  });
});
