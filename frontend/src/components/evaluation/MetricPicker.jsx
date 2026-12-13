import { Check } from "lucide-react";

import { Label, Textarea } from "@/components/ui/input";
import { METRICS } from "@/lib/constants";

export function MetricPicker({
  selectedIds,
  onToggle,
  criteria,
  onCriteriaChange,
  reference,
  onReferenceChange,
  disabled,
}) {
  const needsReference = selectedIds.includes("factual_accuracy");

  return (
    <div className="space-y-3">
      <div className="grid gap-2 sm:grid-cols-2">
        {METRICS.map((metric) => {
          const active = selectedIds.includes(metric.id);
          return (
            <button
              key={metric.id}
              type="button"
              disabled={disabled}
              aria-pressed={active}
              onClick={() => onToggle(metric.id)}
              className={`flex items-start gap-2 rounded-md border px-3 py-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                active
                  ? "border-primary/40 bg-accent text-accent-foreground"
                  : "border-border bg-card hover:bg-muted"
              }`}
            >
              <span
                className={`mt-0.5 grid size-4 shrink-0 place-items-center rounded border ${
                  active ? "border-primary bg-primary text-primary-foreground" : "border-border"
                }`}
                aria-hidden="true"
              >
                {active ? <Check className="size-3" /> : null}
              </span>
              <span className="min-w-0">
                <span className="block text-xs font-semibold">{metric.name}</span>
                <span className="mt-0.5 block text-[11px] leading-snug text-muted-foreground">
                  {metric.description}
                </span>
              </span>
            </button>
          );
        })}
      </div>

      {needsReference ? (
        <div className="space-y-1.5 rounded-md border border-warning/40 bg-warning/10 p-3">
          <Label htmlFor="reference-text">Reference answer (required for factual accuracy)</Label>
          <Textarea
            id="reference-text"
            rows={3}
            value={reference}
            disabled={disabled}
            maxLength={8000}
            onChange={(event) => onReferenceChange(event.target.value)}
            placeholder="Paste the source of truth the judge should check claims against."
          />
          <p className="text-[11px] text-muted-foreground">
            The judge receives this reference with every response. Runs are blocked while it is
            empty.
          </p>
        </div>
      ) : null}

      {selectedIds.length ? (
        <details className="rounded-md border border-border bg-muted/30 p-3" open={false}>
          <summary className="cursor-pointer text-xs font-semibold">
            Customise rubric guidance ({selectedIds.length})
          </summary>
          <div className="mt-3 space-y-3">
            {METRICS.filter((metric) => selectedIds.includes(metric.id)).map((metric) => (
              <div key={metric.id} className="space-y-1">
                <Label htmlFor={`criteria-${metric.id}`}>{metric.name}</Label>
                <Textarea
                  id={`criteria-${metric.id}`}
                  rows={2}
                  disabled={disabled}
                  maxLength={2000}
                  value={criteria[metric.id] ?? ""}
                  onChange={(event) => onCriteriaChange(metric.id, event.target.value)}
                  placeholder={metric.description}
                />
              </div>
            ))}
          </div>
        </details>
      ) : null}
    </div>
  );
}
