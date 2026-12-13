import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { formatLatency } from "@/utils/format";

const METRIC_COLORS = ["#6d5bd0", "#0f9e8e", "#c98a1b", "#3b82f6", "#d25d84", "#7c8f3f"];

const TOOLTIP_STYLE = {
  background: "var(--card)",
  border: "1px solid var(--border)",
  borderRadius: 8,
  fontSize: 12,
  color: "var(--card-foreground)",
  boxShadow: "0 4px 16px rgb(15 23 42 / 0.12)",
};

const AXIS = { fill: "var(--muted-foreground)", fontSize: 11 };

export function ExperimentCharts({ summary, metrics }) {
  const scoreData = summary.byTemperature.map((bucket) => {
    const row = { temperature: String(bucket.temperature) };
    metrics.forEach((metric) => {
      row[metric.id] = bucket.perMetric[metric.id]?.mean ?? null;
    });
    return row;
  });
  const hasScores = scoreData.some((row) => metrics.some((metric) => row[metric.id] !== null));
  const latencyData = summary.byTemperature.map((bucket) => ({
    temperature: String(bucket.temperature),
    latency: bucket.latencyMs === null ? null : Math.round(bucket.latencyMs),
  }));
  const hasLatency = latencyData.some((row) => row.latency !== null);

  if (!hasScores && !hasLatency) {
    return (
      <p className="rounded-md border border-dashed border-border px-4 py-6 text-center text-xs text-muted-foreground">
        Charts appear once at least one response has been generated and scored.
      </p>
    );
  }

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <figure className="min-w-0">
        <figcaption className="mb-2 text-xs font-semibold">Mean judge score by temperature</figcaption>
        {hasScores ? (
          <div className="h-[240px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={scoreData} margin={{ top: 8, right: 12, bottom: 4, left: -18 }}>
                <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="temperature" tick={AXIS} stroke="var(--border)" />
                <YAxis domain={[1, 5]} ticks={[1, 2, 3, 4, 5]} tick={AXIS} stroke="var(--border)" />
                <Tooltip
                  contentStyle={TOOLTIP_STYLE}
                  formatter={(value, name) => [value === null ? "no data" : Number(value).toFixed(2), name]}
                />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                {metrics.map((metric, index) => (
                  <Line
                    key={metric.id}
                    type="monotone"
                    dataKey={metric.id}
                    name={metric.name}
                    stroke={METRIC_COLORS[index % METRIC_COLORS.length]}
                    strokeWidth={2}
                    dot={{ r: 3 }}
                    connectNulls={false}
                  />
                ))}
              </LineChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <p className="py-10 text-center text-xs text-muted-foreground">
            No valid scores to chart yet.
          </p>
        )}
      </figure>

      <figure className="min-w-0">
        <figcaption className="mb-2 text-xs font-semibold">Average latency by temperature</figcaption>
        {hasLatency ? (
          <div className="h-[240px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={latencyData} margin={{ top: 8, right: 12, bottom: 4, left: -10 }}>
                <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="temperature" tick={AXIS} stroke="var(--border)" />
                <YAxis tick={AXIS} stroke="var(--border)" />
                <Tooltip
                  contentStyle={TOOLTIP_STYLE}
                  formatter={(value) => [value === null ? "no data" : formatLatency(value), "Avg latency"]}
                />
                <Bar
                  dataKey="latency"
                  name="Avg latency"
                  fill="var(--primary)"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={56}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <p className="py-10 text-center text-xs text-muted-foreground">
            No successful generations to chart yet.
          </p>
        )}
      </figure>
    </div>
  );
}
