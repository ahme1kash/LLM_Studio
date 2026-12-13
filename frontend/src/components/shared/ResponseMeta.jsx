import { InfoTip } from "@/components/ui/tooltip";
import { formatLatency, formatNumber, formatStopSequences, formatValue } from "@/utils/format";
import { cn } from "@/lib/utils";

function Metric({ label, value, tooltip, className }) {
  return (
    <div className={cn("min-w-0", className)}>
      <dt className="flex items-center gap-1 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
        {label}
        {tooltip ? <InfoTip label={`About ${label}`}>{tooltip}</InfoTip> : null}
      </dt>
      <dd className="mt-0.5 truncate text-sm font-semibold tabular-nums text-foreground">{value}</dd>
    </div>
  );
}

export function ResponseMeta({ result, className }) {
  const usage = result?.usage || {};
  const applied = result?.applied || {};

  return (
    <div className={cn("space-y-3", className)}>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3 lg:grid-cols-6">
        <Metric label="Input tokens" value={formatNumber(usage.input_tokens)} />
        <Metric label="Output tokens" value={formatNumber(usage.output_tokens)} />
        <Metric label="Total tokens" value={formatNumber(usage.total_tokens)} />
        {usage.thinking_tokens !== null && usage.thinking_tokens !== undefined ? (
          <Metric
            label="Thinking tokens"
            value={formatNumber(usage.thinking_tokens)}
            tooltip="Reasoning tokens reported by Gemini for thinking models."
          />
        ) : null}
        <Metric
          label="Latency"
          value={formatLatency(result?.latency_ms)}
          tooltip="Wall-clock time from request start to a complete answer, including any retry backoff."
        />
        <Metric
          label="Finish reason"
          value={result?.finish_reason || "—"}
          tooltip="Why generation stopped: STOP is natural completion, MAX_TOKENS means the limit was hit."
        />
      </dl>

      <dl className="grid grid-cols-2 gap-x-4 gap-y-2 border-t border-border pt-3 text-[11px] sm:grid-cols-3">
        <div>
          <dt className="text-muted-foreground">Model</dt>
          <dd className="truncate font-mono text-foreground">{result?.model || "—"}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Temperature</dt>
          <dd className="font-mono text-foreground">{formatValue(applied.temperature)}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Top-P / Top-K</dt>
          <dd className="font-mono text-foreground">
            {formatValue(applied.top_p)} / {formatValue(applied.top_k)}
          </dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Max output tokens</dt>
          <dd className="font-mono text-foreground">{formatValue(applied.max_output_tokens)}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Stop sequences</dt>
          <dd className="truncate font-mono text-foreground">
            {formatStopSequences(applied.stop_sequences)}
          </dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Thinking</dt>
          <dd className="font-mono text-foreground">
            {applied.thinking_enabled
              ? `budget ${formatNumber(applied.thinking_budget)}`
              : "off"}
          </dd>
        </div>
      </dl>
    </div>
  );
}
