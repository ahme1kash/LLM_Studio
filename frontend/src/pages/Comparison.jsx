import {
  Ban,
  ClipboardList,
  Loader2,
  Play,
  RotateCcw,
  Scale,
} from "lucide-react";
import { useMemo, useRef, useState } from "react";

import { useApiKey } from "@/context/ApiKeyContext";
import {
  ApiError,
  buildGenerationPayload,
  evaluate,
  generate,
} from "@/services/api";
import { Alert } from "@/components/ui/feedback";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label, Textarea } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { InfoTip } from "@/components/ui/tooltip";
import { CopyButton } from "@/components/shared/CopyButton";
import { ErrorAlert } from "@/components/shared/ErrorAlert";
import { ModelSelect } from "@/components/shared/ModelSelect";
import { PageHeader } from "@/components/shared/PageChrome";
import { SafeMarkdown } from "@/components/shared/SafeMarkdown";
import {
  COMPARISON_PARAMS,
  DEFAULT_GENERATION,
  DEFAULT_PROMPT,
  DEFAULT_SYSTEM_INSTRUCTION,
  LIMITS,
  METRICS,
  PAGE_META,
} from "@/lib/constants";
import { formatLatency, formatNumber, parseNumberList } from "@/utils/format";

const META = PAGE_META.comparison;
const CONCURRENCY = 3;

const STATUS_BADGE = {
  pending: { label: "Queued", variant: "outline" },
  running: { label: "Running", variant: "muted" },
  done: { label: "Complete", variant: "success" },
  failed: { label: "Failed", variant: "destructive" },
  cancelled: { label: "Cancelled", variant: "warning" },
};

function defaultMetrics() {
  return METRICS.filter((metric) => ["creativity", "relevance"].includes(metric.id));
}

export function Comparison() {
  const { apiKey, selectedModel, setSelectedModel, selectedModelInfo, models } = useApiKey();
  const [system, setSystem] = useState(DEFAULT_SYSTEM_INSTRUCTION);
  const [prompt, setPrompt] = useState(DEFAULT_PROMPT);
  const [compareKey, setCompareKey] = useState("temperature");
  const [valuesText, setValuesText] = useState(COMPARISON_PARAMS[0].defaultValues);
  const [settings, setSettings] = useState(DEFAULT_GENERATION);
  const [jobs, setJobs] = useState([]);
  const [phase, setPhase] = useState("idle");
  const [error, setError] = useState(null);
  const [judgeEnabled, setJudgeEnabled] = useState(false);
  const [judgeModel, setJudgeModel] = useState("");
  const [judgeMetricIds, setJudgeMetricIds] = useState(
    () => defaultMetrics().map((metric) => metric.id),
  );
  const controllersRef = useRef(new Map());
  const cancelledRef = useRef(false);

  const paramDef = COMPARISON_PARAMS.find((entry) => entry.key === compareKey);
  const support = selectedModelInfo?.support || {};
  const running = phase === "running";
  const judgeOptions = models.map((model) => model.id);

  const judgeMetrics = useMemo(
    () => METRICS.filter((metric) => judgeMetricIds.includes(metric.id)),
    [judgeMetricIds],
  );

  function changeParam(key) {
    setCompareKey(key);
    const def = COMPARISON_PARAMS.find((entry) => entry.key === key);
    setValuesText(def?.defaultValues || "");
    setError(null);
  }

  function parseValues() {
    if (!paramDef) return { values: [], invalid: [] };
    if (paramDef.isStopSequences) {
      const values = valuesText
        .split(",")
        .map((value) => value.trim())
        .filter((value) => value.length > 0 && value !== "none")
        .slice(0, LIMITS.maxComparisonValues);
      return { values, invalid: [] };
    }
    return parseNumberList(valuesText, {
      min: paramDef.min,
      max: paramDef.max,
      integer: paramDef.step >= 1,
    });
  }

  const parsed = parseValues();

  function updateJob(id, patch) {
    setJobs((current) =>
      current.map((job) => (job.id === id ? { ...job, ...patch } : job)),
    );
  }

  function payloadForValue(value) {
    const overrides = { ...settings };
    if (paramDef.isStopSequences) {
      overrides.stop_sequences = value ? [value] : [];
    } else {
      overrides[compareKey] = value;
    }
    return buildGenerationPayload({
      model: selectedModel,
      systemInstruction: system,
      prompt,
      settings: overrides,
    });
  }

  async function runJob(job) {
    updateJob(job.id, { status: "running", error: null, judgeError: null });
    const controller = new AbortController();
    controllersRef.current.set(job.id, controller);
    try {
      const data = await generate({
        apiKey,
        payload: payloadForValue(job.value),
        signal: controller.signal,
      });
      updateJob(job.id, { status: "done", result: data });

      if (judgeEnabled && judgeModel && judgeMetrics.length) {
        try {
          const evaluation = await evaluate({
            apiKey,
            signal: controller.signal,
            payload: {
              judge_model: judgeModel,
              prompt,
              response_text: data.text,
              metrics: judgeMetrics.map((metric) => ({
                id: metric.id,
                name: metric.name,
                guidance: metric.description,
              })),
              criteria: Object.fromEntries(
                judgeMetrics.map((metric) => [metric.id, metric.description]),
              ),
            },
          });
          updateJob(job.id, { scores: evaluation.scores });
        } catch (judgeFailure) {
          if (judgeFailure.name !== "AbortError") {
            updateJob(job.id, { judgeError: judgeFailure });
          }
        }
      }
    } catch (requestError) {
      if (requestError.name === "AbortError") {
        updateJob(job.id, { status: "cancelled" });
      } else {
        updateJob(job.id, { status: "failed", error: requestError });
      }
    } finally {
      controllersRef.current.delete(job.id);
    }
  }

  async function handleRun() {
    setError(null);
    if (!apiKey) {
      setError(
        new ApiError({
          code: "missing_api_key",
          message: "Connect your Gemini API key before running a comparison.",
        }),
      );
      return;
    }
    if (!selectedModel) {
      setError(new ApiError({ code: "invalid_request", message: "Select a model first." }));
      return;
    }
    if (!prompt.trim()) {
      setError(new ApiError({ code: "invalid_request", message: "Enter a prompt to compare." }));
      return;
    }
    if (!parsed.values.length) {
      setError(
        new ApiError({
          code: "invalid_request",
          message: "Provide at least one valid value for the selected parameter.",
        }),
      );
      return;
    }
    if (parsed.invalid.length) {
      setError(
        new ApiError({
          code: "invalid_request",
          message: `These values are outside ${paramDef.label}'s range (${paramDef.min ?? 0}–${paramDef.max ?? "∞"}): ${parsed.invalid.join(", ")}`,
        }),
      );
      return;
    }
    if (judgeEnabled && !judgeModel) {
      setError(
        new ApiError({
          code: "invalid_request",
          message: "Choose a judge model or switch evaluation scores off.",
        }),
      );
      return;
    }

    cancelledRef.current = false;
    const nextJobs = parsed.values.map((value, index) => ({
      id: `${value}-${index}`,
      value,
      status: "pending",
      result: null,
      scores: null,
      error: null,
      judgeError: null,
    }));
    setJobs(nextJobs);
    setPhase("running");

    const queue = [...nextJobs];
    const workerCount = Math.min(CONCURRENCY, queue.length);
    const workers = Array.from({ length: workerCount }, async () => {
      while (queue.length && !cancelledRef.current) {
        const job = queue.shift();
        if (!job) break;
        await runJob(job);
      }
    });
    await Promise.all(workers);
    setPhase("idle");
  }

  function cancelRemaining() {
    cancelledRef.current = true;
    controllersRef.current.forEach((controller) => controller.abort());
    controllersRef.current.clear();
    setJobs((current) =>
      current.map((job) =>
        job.status === "pending" || job.status === "running"
          ? { ...job, status: "cancelled" }
          : job,
      ),
    );
    setPhase("idle");
  }

  async function retryJob(job) {
    setPhase("running");
    await runJob(job);
    setPhase("idle");
  }

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow={META.eyebrow}
        title={META.title}
        subtitle={META.subtitle}
        actions={
          <Badge variant="outline" className="h-7 px-2.5">
            One variable at a time
          </Badge>
        }
      />

      <Card>
        <CardHeader className="flex-row items-center justify-between gap-3 space-y-0">
          <CardTitle>Comparison setup</CardTitle>
          <span className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
            <Scale className="size-3.5" aria-hidden="true" />
            Everything except the chosen parameter stays fixed
          </span>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="compare-system">System instruction</Label>
              <Textarea
                id="compare-system"
                rows={3}
                value={system}
                onChange={(event) => setSystem(event.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="compare-prompt">User prompt</Label>
              <Textarea
                id="compare-prompt"
                rows={3}
                value={prompt}
                onChange={(event) => setPrompt(event.target.value)}
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <ModelSelect value={selectedModel} onChange={setSelectedModel} />

            <div className="space-y-1.5">
              <Label htmlFor="compare-param">Parameter</Label>
              <Select value={compareKey} onValueChange={changeParam} disabled={running}>
                <SelectTrigger id="compare-param">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {COMPARISON_PARAMS.map((entry) => (
                    <SelectItem
                      key={entry.key}
                      value={entry.key}
                      disabled={support[entry.supportKey] === false}
                    >
                      {entry.label}
                      {support[entry.supportKey] === false ? " (unsupported)" : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {support[paramDef?.supportKey] === false ? (
                <p className="text-[11px] text-warning">
                  This model does not expose {paramDef.label.toLowerCase()}; choose another
                  parameter.
                </p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="compare-values">Values</Label>
              <Input
                id="compare-values"
                value={valuesText}
                onChange={(event) => setValuesText(event.target.value)}
                disabled={running}
                className="font-mono text-xs"
                placeholder="Comma-separated values"
              />
              <p className="text-[11px] text-muted-foreground">
                {paramDef?.isStopSequences
                  ? "Each entry becomes the stop sequence for one run."
                  : `Range ${paramDef?.min ?? 0}–${paramDef?.max ?? "∞"}; up to ${LIMITS.maxComparisonValues} values.`}
              </p>
            </div>
          </div>

          <div className="rounded-md border border-border bg-muted/40 p-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="flex items-center gap-1.5 text-xs font-semibold">
                Optional judge scores
                <InfoTip label="About comparison judging">
                  When enabled, each successful response is sent to a judge model, which scores the
                  selected metrics from 1 to 5. Judge scores are subjective estimates and may be
                  biased.
                </InfoTip>
              </span>
              <Switch
                checked={judgeEnabled}
                onCheckedChange={setJudgeEnabled}
                disabled={running}
                aria-label="Enable judge scores"
              />
            </div>
            {judgeEnabled ? (
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="compare-judge">Judge model</Label>
                  <Select
                    value={judgeModel || undefined}
                    onValueChange={setJudgeModel}
                    disabled={running || !judgeOptions.length}
                  >
                    <SelectTrigger id="compare-judge">
                      <SelectValue placeholder="Select a judge model" />
                    </SelectTrigger>
                    <SelectContent>
                      {judgeOptions.map((modelId) => (
                        <SelectItem key={modelId} value={modelId}>
                          {modelId}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <fieldset className="space-y-1.5">
                  <legend className="text-xs font-semibold text-foreground/90">Metrics</legend>
                  <div className="flex flex-wrap gap-1.5">
                    {METRICS.filter((metric) => !metric.needsReference).map((metric) => {
                      const active = judgeMetricIds.includes(metric.id);
                      return (
                        <button
                          key={metric.id}
                          type="button"
                          disabled={running}
                          aria-pressed={active}
                          onClick={() =>
                            setJudgeMetricIds((current) =>
                              active
                                ? current.filter((id) => id !== metric.id)
                                : [...current, metric.id],
                            )
                          }
                          className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                            active
                              ? "border-primary/40 bg-accent text-accent-foreground"
                              : "border-border text-muted-foreground hover:bg-muted"
                          }`}
                        >
                          {metric.name}
                        </button>
                      );
                    })}
                  </div>
                </fieldset>
              </div>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button onClick={handleRun} disabled={running}>
              {running ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Play aria-hidden="true" />}
              {running ? "Running comparison…" : "Run comparison"}
            </Button>
            <Button variant="outline" onClick={cancelRemaining} disabled={!running}>
              <Ban aria-hidden="true" />
              Cancel remaining
            </Button>
            <span className="text-[11px] text-muted-foreground">
              {parsed.values.length} request{parsed.values.length === 1 ? "" : "s"}
              {judgeEnabled && parsed.values.length
                ? ` + up to ${parsed.values.length} judge call${parsed.values.length === 1 ? "" : "s"}`
                : ""}
            </span>
          </div>

          <ErrorAlert error={error} />
        </CardContent>
      </Card>

      {jobs.length ? (
        <div className="grid gap-4 md:grid-cols-2">
          {jobs.map((job) => {
            const badge = STATUS_BADGE[job.status] || STATUS_BADGE.pending;
            return (
              <Card key={job.id} className="flex flex-col">
                <CardHeader className="flex-row items-center justify-between gap-2 space-y-0 pb-3">
                  <div className="flex items-center gap-2">
                    <CardTitle className="font-mono text-sm">
                      {paramDef?.label} {String(job.value)}
                    </CardTitle>
                    <Badge variant={badge.variant}>{badge.label}</Badge>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <CopyButton text={job.result?.text} variant="ghost" />
                    {job.status === "failed" || job.status === "cancelled" ? (
                      <Button variant="ghost" size="sm" onClick={() => retryJob(job)}>
                        <RotateCcw aria-hidden="true" />
                        Retry
                      </Button>
                    ) : null}
                  </div>
                </CardHeader>
                <CardContent className="flex-1 space-y-3">
                  {job.status === "pending" ? (
                    <p className="py-8 text-center text-xs text-muted-foreground">
                      Waiting for a free slot…
                    </p>
                  ) : null}
                  {job.status === "running" ? (
                    <p className="flex items-center justify-center gap-2 py-8 text-xs text-muted-foreground">
                      <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                      Generating…
                    </p>
                  ) : null}
                  {job.result ? (
                    <div className="rounded-md border border-border bg-muted/25 px-3 py-2.5">
                      <SafeMarkdown content={job.result.text} />
                    </div>
                  ) : null}
                  {job.error ? <ErrorAlert error={job.error} onRetry={() => retryJob(job)} /> : null}
                  {job.judgeError ? (
                    <Alert variant="warning" title="Judge failed for this response">
                      {job.judgeError.message}
                    </Alert>
                  ) : null}
                  {job.scores?.length ? (
                    <ul className="flex flex-wrap gap-1.5">
                      {job.scores.map((score) => (
                        <li key={score.metric}>
                          <span
                            title={score.rationale}
                            className="inline-flex items-center gap-1 rounded-full border border-border bg-card px-2 py-0.5 text-[11px]"
                          >
                            <ClipboardList className="size-3 text-muted-foreground" aria-hidden="true" />
                            {score.metric_name || score.metric}
                            <strong className="tabular-nums text-foreground">{score.score}</strong>
                            <span className="text-muted-foreground">/5</span>
                          </span>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                  {job.result ? (
                    <dl className="grid grid-cols-2 gap-x-3 gap-y-1.5 border-t border-border pt-2.5 text-[11px] sm:grid-cols-4">
                      <div>
                        <dt className="text-muted-foreground">Tokens</dt>
                        <dd className="font-medium tabular-nums">
                          {formatNumber(job.result.usage?.total_tokens)}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-muted-foreground">Latency</dt>
                        <dd className="font-medium tabular-nums">
                          {formatLatency(job.result.latency_ms)}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-muted-foreground">Finish</dt>
                        <dd className="font-medium">{job.result.finish_reason}</dd>
                      </div>
                      <div>
                        <dt className="text-muted-foreground">Max tokens</dt>
                        <dd className="font-medium tabular-nums">
                          {formatNumber(job.result.applied?.max_output_tokens)}
                        </dd>
                      </div>
                    </dl>
                  ) : null}
                </CardContent>
              </Card>
            );
          })}
        </div>
      ) : (
        <Card className="border-dashed shadow-none">
          <CardContent className="py-10 text-center">
            <p className="text-sm font-medium">No comparison yet</p>
            <p className="mx-auto mt-1 max-w-md text-xs text-muted-foreground">
              Pick a parameter and several values, then run. Results appear side by side with real
              token usage, latency and finish reasons. Higher temperature does not automatically
              mean more creative output — the data is here to check.
            </p>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
