function finite(value) {
  return typeof value === "number" && Number.isFinite(value);
}

export function mean(values) {
  const usable = values.filter(finite);
  if (!usable.length) return null;
  return usable.reduce((sum, value) => sum + value, 0) / usable.length;
}

export function stdev(values) {
  const usable = values.filter(finite);
  if (usable.length < 2) return null;
  const average = mean(usable);
  const variance =
    usable.reduce((sum, value) => sum + (value - average) ** 2, 0) / (usable.length - 1);
  return Math.sqrt(variance);
}

export function hasScores(row) {
  return row.status === "done" && Array.isArray(row.scores) && row.scores.length > 0;
}

export function rowsWithScores(rows) {
  return rows.filter(hasScores);
}

export function metricValues(rows, metricId) {
  return rowsWithScores(rows)
    .flatMap((row) => row.scores)
    .filter((score) => score.metric === metricId && finite(score.score))
    .map((score) => score.score);
}

export function successfulRows(rows) {
  return rows.filter((row) => row.status === "done");
}

export function averageLatency(rows) {
  return mean(successfulRows(rows).map((row) => row.latencyMs));
}

export function averageTokens(rows) {
  return mean(successfulRows(rows).map((row) => row.usage?.total_tokens));
}

export function summarizeExperiment({ rows, metrics }) {
  const temperatures = [...new Set(rows.map((row) => row.temperature))].sort((a, b) => a - b);

  const byTemperature = temperatures.map((temperature) => {
    const group = rows.filter((row) => row.temperature === temperature);
    const perMetric = {};
    for (const metric of metrics) {
      const values = metricValues(group, metric.id);
      perMetric[metric.id] = {
        mean: mean(values),
        stdev: stdev(values),
        count: values.length,
      };
    }
    return {
      temperature,
      rowCount: group.length,
      scoredCount: group.filter(hasScores).length,
      failedCount: group.filter((row) => row.status === "failed").length,
      latencyMs: averageLatency(group),
      totalTokens: averageTokens(group),
      perMetric,
    };
  });

  const overall = {};
  for (const metric of metrics) {
    const values = metricValues(rows, metric.id);
    overall[metric.id] = {
      mean: mean(values),
      stdev: stdev(values),
      count: values.length,
    };
  }

  return {
    byTemperature,
    overall,
    totalRows: rows.length,
    completedRows: successfulRows(rows).length,
    failedRows: rows.filter((row) => row.status === "failed").length,
    scoredRows: rowsWithScores(rows).length,
    latencyMs: averageLatency(rows),
    totalTokens: averageTokens(rows),
  };
}
