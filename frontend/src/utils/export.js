const FORMULA_START = /^[=+\-@\t\r]/;

export function guardFormula(value) {
  if (typeof value !== "string") return value;
  return FORMULA_START.test(value) ? `'${value}` : value;
}

export function csvCell(value) {
  if (value === null || value === undefined) return '""';
  const guarded = guardFormula(value);
  const text = String(guarded).replace(/"/g, '""');
  return `"${text}"`;
}

export function toCsvRow(values) {
  return values.map(csvCell).join(",");
}

export function toCsv(rows) {
  return rows.map(toCsvRow).join("\r\n");
}

export function buildExperimentCsv({ experiment, rows, summary, metrics }) {
  const lines = [];
  lines.push(toCsvRow(["LLM Studio experiment export"]));
  lines.push(toCsvRow(["Generated at", new Date().toISOString()]));
  lines.push(toCsvRow(["Generation model", experiment.generationModel]));
  lines.push(toCsvRow(["Judge model", experiment.judgeModel]));
  lines.push(toCsvRow(["Prompts", experiment.promptCount]));
  lines.push(toCsvRow(["Temperatures", experiment.temperatures.join(", ")]));
  lines.push(toCsvRow(["Repetitions per prompt", experiment.repetitions]));
  lines.push(toCsvRow(["Metrics", metrics.map((metric) => metric.name).join(", ")]));
  lines.push(toCsvRow(["Note", "LLM-as-a-Judge scores are subjective estimates and may be biased."]));
  lines.push("");

  lines.push(toCsvRow(["SUMMARY BY TEMPERATURE"]));
  lines.push(
    toCsvRow([
      "Temperature",
      "Metric",
      "Average score",
      "Standard deviation",
      "Valid samples",
      "Failed generations",
      "Average latency (ms)",
      "Average total tokens",
    ]),
  );
  for (const bucket of summary.byTemperature) {
    for (const metric of metrics) {
      const stats = bucket.perMetric[metric.id];
      lines.push(
        toCsvRow([
          bucket.temperature,
          metric.name,
          stats.mean === null ? "" : stats.mean.toFixed(3),
          stats.stdev === null ? "" : stats.stdev.toFixed(3),
          stats.count,
          bucket.failedCount,
          bucket.latencyMs === null ? "" : Math.round(bucket.latencyMs),
          bucket.totalTokens === null ? "" : Math.round(bucket.totalTokens),
        ]),
      );
    }
  }
  lines.push("");

  lines.push(toCsvRow(["DETAILED RESULTS"]));
  const header = [
    "Index",
    "Prompt",
    "Temperature",
    "Repetition",
    "Status",
    "Response",
    "Input tokens",
    "Output tokens",
    "Total tokens",
    "Thinking tokens",
    "Finish reason",
    "Generation latency (ms)",
  ];
  for (const metric of metrics) header.push(`${metric.name} score`, `${metric.name} rationale`);
  header.push("Error");
  lines.push(toCsvRow(header));

  rows.forEach((row, index) => {
    const scoresByMetric = new Map((row.scores || []).map((score) => [score.metric, score]));
    const cells = [
      index + 1,
      row.prompt,
      row.temperature,
      row.repetition + 1,
      row.status,
      row.text ?? "",
      row.usage?.input_tokens ?? "",
      row.usage?.output_tokens ?? "",
      row.usage?.total_tokens ?? "",
      row.usage?.thinking_tokens ?? "",
      row.finishReason ?? "",
      row.latencyMs === null || row.latencyMs === undefined ? "" : Math.round(row.latencyMs),
    ];
    for (const metric of metrics) {
      const score = scoresByMetric.get(metric.id);
      cells.push(score?.score ?? "", score?.rationale ?? "");
    }
    cells.push(row.error?.message ?? row.judgeError?.message ?? "");
    lines.push(toCsvRow(cells));
  });

  return lines.join("\r\n");
}

export function buildExperimentJson({ experiment, rows, summary, metrics }) {
  return JSON.stringify(
    {
      exportedAt: new Date().toISOString(),
      experiment,
      metrics: metrics.map(({ id, name }) => ({ id, name })),
      summary,
      records: rows,
      disclaimer:
        "LLM-as-a-Judge scores are subjective estimates produced by a language model and may contain bias or inconsistency.",
    },
    null,
    2,
  );
}
