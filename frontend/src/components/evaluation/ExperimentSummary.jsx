import { InfoTip } from "@/components/ui/tooltip";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatDecimal, formatLatency, formatNumber } from "@/utils/format";

export function ExperimentSummary({ summary, metrics }) {
  if (!summary || !summary.byTemperature.length) return null;

  return (
    <div className="space-y-3">
      <div className="grid gap-2 sm:grid-cols-5">
        <SummaryTile label="Rows" value={`${summary.completedRows}/${summary.totalRows}`} hint="Completed generations" />
        <SummaryTile label="Scored" value={String(summary.scoredRows)} hint="Rows with judge scores" />
        <SummaryTile label="Failed" value={String(summary.failedRows)} hint="Excluded from averages" />
        <SummaryTile label="Avg latency" value={formatLatency(summary.latencyMs)} hint="Successful generations" />
        <SummaryTile label="Avg tokens" value={formatNumber(summary.totalTokens)} hint="Per successful generation" />
      </div>

      <div className="overflow-x-auto rounded-md border border-border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-24">Temp</TableHead>
              <TableHead className="w-24 text-right">
                <span className="inline-flex items-center gap-1">
                  Scored
                  <InfoTip label="About scored rows">
                    Rows that produced both a response and judge scores. Failed or unscored rows
                    never enter an average; per-metric valid counts appear as n under each mean.
                  </InfoTip>
                </span>
              </TableHead>
              {metrics.map((metric) => (
                <TableHead key={metric.id} className="text-right" title={metric.description}>
                  {metric.name}
                </TableHead>
              ))}
              <TableHead className="text-right">Avg latency</TableHead>
              <TableHead className="w-16 text-right">Failed</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {summary.byTemperature.map((bucket) => (
              <TableRow key={bucket.temperature}>
                <TableCell className="font-mono text-xs font-semibold">{bucket.temperature}</TableCell>
                <TableCell className="text-right text-xs tabular-nums text-muted-foreground">
                  {bucket.scoredCount}
                </TableCell>
                {metrics.map((metric) => {
                  const stats = bucket.perMetric[metric.id];
                  return (
                    <TableCell key={metric.id} className="text-right text-xs tabular-nums">
                      {stats.mean === null ? (
                        <span className="text-muted-foreground">—</span>
                      ) : (
                        <>
                          <span className="font-semibold">{formatDecimal(stats.mean, 2)}</span>
                          {stats.stdev !== null ? (
                            <span className="block text-[10px] text-muted-foreground">
                              ± {formatDecimal(stats.stdev, 2)} (n={stats.count})
                            </span>
                          ) : null}
                        </>
                      )}
                    </TableCell>
                  );
                })}
                <TableCell className="text-right text-xs tabular-nums">
                  {formatLatency(bucket.latencyMs)}
                </TableCell>
                <TableCell className="text-right text-xs tabular-nums">
                  {bucket.failedCount || "0"}
                </TableCell>
              </TableRow>
            ))}
            <TableRow className="bg-muted/40 font-medium">
              <TableCell className="text-xs">All</TableCell>
              <TableCell className="text-right text-xs tabular-nums text-muted-foreground">
                {summary.scoredRows}
              </TableCell>
              {metrics.map((metric) => {
                const stats = summary.overall[metric.id];
                return (
                  <TableCell key={metric.id} className="text-right text-xs tabular-nums">
                    {stats.mean === null ? (
                      <span className="text-muted-foreground">—</span>
                    ) : (
                      <>
                        <span className="font-semibold">{formatDecimal(stats.mean, 2)}</span>
                        {stats.stdev !== null ? (
                          <span className="block text-[10px] text-muted-foreground">
                            ± {formatDecimal(stats.stdev, 2)} (n={stats.count})
                          </span>
                        ) : null}
                      </>
                    )}
                  </TableCell>
                );
              })}
              <TableCell className="text-right text-xs tabular-nums">
                {formatLatency(summary.latencyMs)}
              </TableCell>
              <TableCell className="text-right text-xs tabular-nums">
                {summary.failedRows || "0"}
              </TableCell>
            </TableRow>
          </TableBody>
        </Table>
      </div>

      <p className="text-[11px] leading-relaxed text-muted-foreground">
        Averages use only valid, scored rows; failed generations and unscored rows never enter an
        average. Judge scores are subjective model opinions, not ground truth: compare runs under
        identical conditions rather than treating scores as absolute.
      </p>
    </div>
  );
}

function SummaryTile({ label, value, hint }) {
  return (
    <div className="rounded-md border border-border bg-card px-3 py-2">
      <p className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="mt-0.5 text-sm font-semibold tabular-nums">{value}</p>
      <p className="text-[10px] text-muted-foreground">{hint}</p>
    </div>
  );
}
