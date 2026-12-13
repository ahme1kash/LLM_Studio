import { Download, FlaskConical, Loader2, XCircle } from "lucide-react";
import { useMemo, useState } from "react";

import { useApiKey } from "@/context/ApiKeyContext";
import { useExperiment } from "@/hooks/useExperiment";
import { ApiError } from "@/services/api";
import { Alert, Progress } from "@/components/ui/feedback";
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
import { InfoTip } from "@/components/ui/tooltip";
import { DatasetEditor } from "@/components/evaluation/DatasetEditor";
import { ExperimentCharts } from "@/components/evaluation/ExperimentCharts";
import { ExperimentSummary } from "@/components/evaluation/ExperimentSummary";
import { MetricPicker } from "@/components/evaluation/MetricPicker";
import { ResultsTable } from "@/components/evaluation/ResultsTable";
import { ErrorAlert } from "@/components/shared/ErrorAlert";
import { PageHeader } from "@/components/shared/PageChrome";
import {
  DEFAULT_DATASET,
  DEFAULT_GENERATION,
  DEFAULT_SYSTEM_INSTRUCTION,
  DEFAULT_TEMPERATURES,
  LIMITS,
  METRICS,
  PAGE_META,
  RUBRIC_ANCHORS,
} from "@/lib/constants";
import { buildExperimentCsv, buildExperimentJson } from "@/utils/export";
import { downloadFile, parseNumberList, timestampLabel } from "@/utils/format";
import { summarizeExperiment } from "@/utils/stats";

const META = PAGE_META.evaluation;
const MAX_EXPERIMENT_ROWS = 200;

export function Evaluation() {
  const {
    apiKey,
    models,
    selectedModel,
    setSelectedModel,
  } = useApiKey();
  const [judgeModel, setJudgeModel] = useState("");
  const [system, setSystem] = useState(DEFAULT_SYSTEM_INSTRUCTION);
  const [prompts, setPrompts] = useState([...DEFAULT_DATASET]);
  const [temperaturesText, setTemperaturesText] = useState(DEFAULT_TEMPERATURES);
  const [repetitions, setRepetitions] = useState(2);
  const [delayMs, setDelayMs] = useState(250);
  const [metricIds, setMetricIds] = useState(
    () => METRICS.filter((metric) => metric.defaultSelected).map((metric) => metric.id),
  );
  const [criteria, setCriteria] = useState({});
  const [reference, setReference] = useState("");
  const [error, setError] = useState(null);
  const { rows, phase, progress, run, cancel, retryRow, reset } = useExperiment();

  const selectedMetrics = useMemo(
    () => METRICS.filter((metric) => metricIds.includes(metric.id)),
    [metricIds],
  );
  const parsedTemperatures = useMemo(
    () => parseNumberList(temperaturesText, { min: 0, max: 2 }),
    [temperaturesText],
  );
  const cleanedPrompts = useMemo(
    () => prompts.map((prompt) => prompt.trim()).filter(Boolean),
    [prompts],
  );
  const totalCalls = cleanedPrompts.length * parsedTemperatures.values.length * repetitions;
  const running = phase === "running";
  const summary = useMemo(
    () => summarizeExperiment({ rows, metrics: selectedMetrics }),
    [rows, selectedMetrics],
  );
  const judgeOptions = models.map((model) => model.id);
  const canExport = rows.length > 0;

  function toggleMetric(id) {
    setMetricIds((current) =>
      current.includes(id) ? current.filter((item) => item !== id) : [...current, id],
    );
  }

  function experimentMeta() {
    return {
      generationModel: selectedModel,
      judgeModel,
      promptCount: cleanedPrompts.length,
      temperatures: parsedTemperatures.values,
      repetitions,
      systemInstruction: system,
    };
  }

  function buildContext() {
    return {
      apiKey,
      generationModel: selectedModel,
      judgeModel,
      system,
      prompts: cleanedPrompts,
      temperatures: parsedTemperatures.values,
      repetitions,
      metrics: selectedMetrics,
      criteria,
      reference,
      delayMs,
      settings: DEFAULT_GENERATION,
    };
  }

  function validate() {
    if (!apiKey) {
      return "Connect your Gemini API key to run an experiment.";
    }
    if (!selectedModel) return "Select a generation model.";
    if (!judgeModel) return "Select a judge model.";
    if (!cleanedPrompts.length) return "Add at least one non-empty prompt.";
    if (cleanedPrompts.some((prompt) => prompt.length > LIMITS.maxPromptLength)) {
      return `Prompts must be at most ${LIMITS.maxPromptLength} characters.`;
    }
    if (!parsedTemperatures.values.length) {
      return "Provide at least one temperature between 0 and 2.";
    }
    if (parsedTemperatures.invalid.length) {
      return `These temperatures are invalid: ${parsedTemperatures.invalid.join(", ")}.`;
    }
    if (repetitions < 1 || repetitions > LIMITS.maxRepetitions) {
      return `Repetitions must be between 1 and ${LIMITS.maxRepetitions}.`;
    }
    if (!selectedMetrics.length) return "Select at least one evaluation metric.";
    if (
      selectedMetrics.some((metric) => metric.id === "factual_accuracy") &&
      !reference.trim()
    ) {
      return "Factual accuracy needs a reference answer.";
    }
    if (totalCalls > MAX_EXPERIMENT_ROWS) {
      return `This would run ${totalCalls} generations. Reduce prompts, temperatures or repetitions to ${MAX_EXPERIMENT_ROWS} or fewer.`;
    }
    return null;
  }

  async function handleRun() {
    setError(null);
    const problem = validate();
    if (problem) {
      setError(new ApiError({ code: "invalid_request", message: problem }));
      return;
    }
    await run(buildContext());
  }

  function handleExport(format) {
    const experiment = experimentMeta();
    if (format === "csv") {
      downloadFile(
        `llm-studio-experiment-${timestampLabel()}.csv`,
        buildExperimentCsv({
          experiment,
          rows,
          summary,
          metrics: selectedMetrics.map(({ id, name }) => ({ id, name })),
        }),
        "text/csv;charset=utf-8",
      );
      return;
    }
    downloadFile(
      `llm-studio-experiment-${timestampLabel()}.json`,
      buildExperimentJson({
        experiment,
        rows,
        summary,
        metrics: selectedMetrics,
      }),
      "application/json;charset=utf-8",
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow={META.eyebrow}
        title={META.title}
        subtitle={META.subtitle}
        actions={
          canExport ? (
            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" onClick={() => handleExport("csv")}>
                <Download aria-hidden="true" />
                CSV
              </Button>
              <Button variant="outline" size="sm" onClick={() => handleExport("json")}>
                <Download aria-hidden="true" />
                JSON
              </Button>
            </div>
          ) : null
        }
      />

      <Card>
        <CardHeader className="flex-row items-center justify-between gap-3 space-y-0">
          <CardTitle>Experiment setup</CardTitle>
          <Badge variant="outline" className="h-7 px-2.5">
            Fixed judge, varied temperature
          </Badge>
        </CardHeader>
        <CardContent className="space-y-6">
          <section className="space-y-2">
            <h3 className="text-xs font-bold uppercase tracking-wide text-muted-foreground">
              1 · Dataset
            </h3>
            <DatasetEditor prompts={prompts} onChange={setPrompts} disabled={running} />
          </section>

          <section className="space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wide text-muted-foreground">
              2 · Generation setup
            </h3>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="space-y-1.5">
                <Label htmlFor="eval-generation-model">Generation model</Label>
                <Select
                  value={selectedModel || undefined}
                  onValueChange={setSelectedModel}
                  disabled={running || !models.length}
                >
                  <SelectTrigger id="eval-generation-model">
                    <SelectValue placeholder="Connect a key to load models" />
                  </SelectTrigger>
                  <SelectContent>
                    {models.map((model) => (
                      <SelectItem key={model.id} value={model.id}>
                        {model.id}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="eval-judge-model">
                  <span className="inline-flex items-center gap-1">
                    Judge model
                    <InfoTip label="About the judge">
                      A separate request scores each response with temperature 0 and JSON output.
                      Using the same model as the generator is allowed but less independent.
                    </InfoTip>
                  </span>
                </Label>
                <Select
                  value={judgeModel || undefined}
                  onValueChange={setJudgeModel}
                  disabled={running || !judgeOptions.length}
                >
                  <SelectTrigger id="eval-judge-model">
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

              <div className="space-y-1.5">
                <Label htmlFor="eval-temperatures">Temperatures</Label>
                <Input
                  id="eval-temperatures"
                  className="font-mono text-xs"
                  value={temperaturesText}
                  disabled={running}
                  onChange={(event) => setTemperaturesText(event.target.value)}
                  placeholder="0.2, 0.7, 1.3"
                />
                <p className="text-[11px] text-muted-foreground">
                  {parsedTemperatures.values.length} temperature
                  {parsedTemperatures.values.length === 1 ? "" : "s"} from 0 to 2
                  {parsedTemperatures.invalid.length
                    ? ` · invalid: ${parsedTemperatures.invalid.join(", ")}`
                    : ""}
                </p>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="eval-repetitions">Repetitions per prompt × temperature</Label>
                <Input
                  id="eval-repetitions"
                  type="number"
                  min={1}
                  max={LIMITS.maxRepetitions}
                  value={repetitions}
                  disabled={running}
                  onChange={(event) => {
                    const next = Number(event.target.value);
                    setRepetitions(Number.isFinite(next) ? next : 1);
                  }}
                />
                <p className="text-[11px] text-muted-foreground">
                  1–{LIMITS.maxRepetitions}. Repetitions expose run-to-run variance.
                </p>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="eval-delay">Delay between requests (ms)</Label>
                <Input
                  id="eval-delay"
                  type="number"
                  min={0}
                  max={3000}
                  step={100}
                  value={delayMs}
                  disabled={running}
                  onChange={(event) => {
                    const next = Number(event.target.value);
                    setDelayMs(Number.isFinite(next) ? Math.min(3000, Math.max(0, next)) : 0);
                  }}
                />
                <p className="text-[11px] text-muted-foreground">
                  Throttles request starts. 0–3000 ms; rate limits are also retried with backoff.
                </p>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="eval-system">System instruction (shared by every run)</Label>
              <Textarea
                id="eval-system"
                rows={2}
                value={system}
                disabled={running}
                onChange={(event) => setSystem(event.target.value)}
              />
            </div>
          </section>

          <section className="space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wide text-muted-foreground">
              3 · Judge metrics
            </h3>
            <MetricPicker
              selectedIds={metricIds}
              onToggle={toggleMetric}
              criteria={criteria}
              onCriteriaChange={(id, value) =>
                setCriteria((current) => ({ ...current, [id]: value }))
              }
              reference={reference}
              onReferenceChange={setReference}
              disabled={running}
            />
            <details className="rounded-md border border-border px-3 py-2 text-xs">
              <summary className="cursor-pointer font-semibold">Scoring anchors (1–5)</summary>
              <ul className="mt-2 space-y-1 text-muted-foreground">
                {RUBRIC_ANCHORS.map((anchor) => (
                  <li key={anchor.score}>
                    <span className="font-medium text-foreground">{anchor.score}</span> —{" "}
                    {anchor.text}
                  </li>
                ))}
              </ul>
            </details>
          </section>

          <div className="space-y-3 border-t border-border pt-4">
            <div className="flex flex-wrap items-center gap-2">
              <Button onClick={handleRun} disabled={running}>
                {running ? (
                  <Loader2 className="animate-spin" aria-hidden="true" />
                ) : (
                  <FlaskConical aria-hidden="true" />
                )}
                {running ? "Running experiment…" : "Run experiment"}
              </Button>
              <Button variant="outline" onClick={cancel} disabled={!running}>
                <XCircle aria-hidden="true" />
                Cancel remaining
              </Button>
              <Button
                variant="ghost"
                onClick={() => {
                  reset();
                  setError(null);
                }}
                disabled={running || !rows.length}
              >
                Clear results
              </Button>
              <span className="text-[11px] text-muted-foreground" aria-live="polite">
                {totalCalls
                  ? `${cleanedPrompts.length} prompts × ${parsedTemperatures.values.length} temperatures × ${repetitions} repetition${repetitions === 1 ? "" : "s"} = ${totalCalls} generations + up to ${totalCalls} judge requests`
                  : "Add prompts to estimate the run size"}
              </span>
            </div>

            {running ? (
              <div className="space-y-1">
                <Progress
                  value={(progress.completed / Math.max(progress.total, 1)) * 100}
                  label={`${progress.completed} of ${progress.total} rows complete`}
                />
                <p className="text-[11px] text-muted-foreground">
                  Requests run three at a time. Completed rows stay visible if you cancel.
                </p>
              </div>
            ) : null}

            <ErrorAlert error={error} onRetry={error ? handleRun : null} />

            <Alert variant="info" title="About judge scores">
              Scores come from a language model, not a human panel. They are useful for comparing
              runs under identical conditions, but they are subjective and can be biased. Failed
              rows are excluded from every average.
            </Alert>
          </div>
        </CardContent>
      </Card>

      {rows.length ? (
        <Card>
          <CardHeader className="flex-row items-center justify-between gap-2 space-y-0">
            <CardTitle>Summary by temperature</CardTitle>
            <span className="text-[11px] text-muted-foreground">
              Valid rows only · mean ± standard deviation
            </span>
          </CardHeader>
          <CardContent className="space-y-6">
            <ExperimentSummary summary={summary} metrics={selectedMetrics} />
            <div className="border-t border-border pt-5">
              <ExperimentCharts summary={summary} metrics={selectedMetrics} />
            </div>
          </CardContent>
        </Card>
      ) : null}

      {rows.length ? (
        <Card>
          <CardHeader className="flex-row items-center justify-between gap-2 space-y-0">
            <CardTitle>Detailed results</CardTitle>
            <span className="text-[11px] text-muted-foreground">
              Select a row to read the full response and rationales
            </span>
          </CardHeader>
          <CardContent className="px-0 pb-2">
            <ResultsTable
              rows={rows}
              metrics={selectedMetrics}
              onRetry={(row) => retryRow(row, buildContext())}
              disabled={running}
            />
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
