import {
  AlertCircle,
  Download,
  Eraser,
  Loader2,
  Sparkles,
  Square,
} from "lucide-react";
import { useMemo, useRef, useState } from "react";

import { useApiKey } from "@/context/ApiKeyContext";
import { ApiError, buildGenerationPayload, generate, streamGeneration } from "@/services/api";
import { Alert } from "@/components/ui/feedback";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label, Textarea } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { CopyButton } from "@/components/shared/CopyButton";
import { ErrorAlert } from "@/components/shared/ErrorAlert";
import { ModelSelect } from "@/components/shared/ModelSelect";
import { PageHeader } from "@/components/shared/PageChrome";
import { ParameterControls } from "@/components/shared/ParameterControls";
import { ResponseMeta } from "@/components/shared/ResponseMeta";
import { SafeMarkdown } from "@/components/shared/SafeMarkdown";
import {
  DEFAULT_GENERATION,
  DEFAULT_PROMPT,
  DEFAULT_SYSTEM_INSTRUCTION,
  LIMITS,
  PAGE_META,
  PROMPT_EXAMPLES,
} from "@/lib/constants";
import { downloadFile, formatLatency, timestampLabel } from "@/utils/format";

const META = PAGE_META.playground;

export function Playground() {
  const { apiKey, selectedModel, setSelectedModel, selectedModelInfo, isConnected } = useApiKey();
  const [system, setSystem] = useState(DEFAULT_SYSTEM_INSTRUCTION);
  const [prompt, setPrompt] = useState(DEFAULT_PROMPT);
  const [settings, setSettings] = useState(DEFAULT_GENERATION);
  const [result, setResult] = useState(null);
  const [streamText, setStreamText] = useState("");
  const [status, setStatus] = useState("idle");
  const [error, setError] = useState(null);
  const controllerRef = useRef(null);
  const accumulatedRef = useRef("");

  const support = selectedModelInfo?.support || {};
  const busy = status === "loading" || status === "streaming";
  const displayText = status === "streaming" ? streamText : result?.text || "";
  const statusBadge = useMemo(() => {
    if (status === "streaming") return { label: "Streaming", variant: "default" };
    if (status === "loading") return { label: "Waiting", variant: "muted" };
    if (status === "stopped") return { label: "Stopped", variant: "warning" };
    if (status === "error") return { label: "Failed", variant: "destructive" };
    if (result) return { label: "Complete", variant: "success" };
    return { label: "No response yet", variant: "outline" };
  }, [status, result]);

  function updateSettings(patch) {
    setSettings((current) => ({ ...current, ...patch }));
  }

  function loadExample(exampleId) {
    const example = PROMPT_EXAMPLES.find((entry) => entry.id === exampleId);
    if (!example) return;
    setSystem(example.system);
    setPrompt(example.prompt);
    setError(null);
  }

  function resetAll() {
    setSettings(DEFAULT_GENERATION);
  }

  async function handleGenerate() {
    setError(null);

    if (!apiKey) {
      setError(
        new ApiError({
          code: "missing_api_key",
          message: "Connect your Gemini API key above to generate a response.",
        }),
      );
      return;
    }
    if (!prompt.trim()) {
      setError(
        new ApiError({ code: "invalid_request", message: "Enter a user prompt before generating." }),
      );
      return;
    }
    if (!selectedModel) {
      setError(
        new ApiError({ code: "invalid_request", message: "Select a model before generating." }),
      );
      return;
    }

    const payload = buildGenerationPayload({
      model: selectedModel,
      systemInstruction: system,
      prompt,
      settings,
    });

    setResult(null);
    setStreamText("");
    accumulatedRef.current = "";
    const controller = new AbortController();
    controllerRef.current = controller;
    const startedAt = performance.now();

    if (settings.streaming) {
      setStatus("streaming");
      let usageEvent = null;
      let applied = null;
      try {
        for await (const event of streamGeneration({
          apiKey,
          payload,
          signal: controller.signal,
        })) {
          if (event.type === "start") {
            applied = event.applied;
          } else if (event.type === "chunk") {
            accumulatedRef.current += event.text || "";
            setStreamText(accumulatedRef.current);
          } else if (event.type === "usage") {
            usageEvent = event;
          } else if (event.type === "error") {
            throw new ApiError({
              code: event.error?.code || "internal_error",
              message: event.error?.message || "The stream failed.",
              retryable: event.error?.retryable,
              status: event.error?.upstream_status,
            });
          }
        }
        setResult({
          model: usageEvent?.applied?.model || selectedModel,
          text: accumulatedRef.current,
          usage: usageEvent?.usage || {},
          finish_reason: usageEvent?.finish_reason || "STOP",
          latency_ms: usageEvent?.latency_ms ?? performance.now() - startedAt,
          applied: usageEvent?.applied || applied,
          warnings: [],
        });
        setStatus("done");
      } catch (streamError) {
        if (streamError.name === "AbortError") {
          setResult((current) =>
            current || {
              model: selectedModel,
              text: accumulatedRef.current,
              usage: {},
              finish_reason: "CANCELLED",
              latency_ms: performance.now() - startedAt,
              applied: applied || {},
              warnings: ["Generation was stopped before completion."],
            },
          );
          setStatus("stopped");
        } else {
          setError(streamError);
          setStatus("error");
        }
      } finally {
        controllerRef.current = null;
      }
      return;
    }

    setStatus("loading");
    try {
      const data = await generate({ apiKey, payload, signal: controller.signal });
      setResult(data);
      setStatus("done");
    } catch (requestError) {
      if (requestError.name === "AbortError") {
        setStatus("idle");
      } else {
        setError(requestError);
        setStatus("error");
      }
    } finally {
      controllerRef.current = null;
    }
  }

  function stopGeneration() {
    controllerRef.current?.abort();
    controllerRef.current = null;
  }

  function clearAll() {
    setPrompt("");
    setResult(null);
    setStreamText("");
    setError(null);
    setStatus("idle");
  }

  function downloadResponse() {
    const text = result?.text || streamText;
    if (!text) return;
    const header = [
      "# LLM Studio response",
      "",
      `- Model: ${result?.model || selectedModel}`,
      `- Temperature: ${settings.temperature}`,
      `- Top-P: ${settings.top_p}`,
      `- Top-K: ${settings.top_k ?? "model default"}`,
      `- Max output tokens: ${settings.max_output_tokens}`,
      `- Finish reason: ${result?.finish_reason || "—"}`,
      `- Latency: ${formatLatency(result?.latency_ms)}`,
      "",
      "## Prompt",
      "",
      prompt,
      "",
      "## Response",
      "",
      text,
      "",
    ].join("\n");
    downloadFile(`llm-studio-response-${timestampLabel()}.md`, header, "text/markdown;charset=utf-8");
  }

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow={META.eyebrow}
        title={META.title}
        subtitle={META.subtitle}
        actions={
          <Badge variant="outline" className="h-7 px-2.5">
            Gemini Developer API
          </Badge>
        }
      />

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-5">
          <Card>
            <CardHeader className="flex-row items-center justify-between gap-3 space-y-0">
              <CardTitle>Prompt editor</CardTitle>
              <Select onValueChange={loadExample}>
                <SelectTrigger className="h-8 w-[13.5rem] text-xs" aria-label="Load an example prompt">
                  <SelectValue placeholder="Load example prompt" />
                </SelectTrigger>
                <SelectContent>
                  {PROMPT_EXAMPLES.map((example) => (
                    <SelectItem key={example.id} value={example.id}>
                      {example.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="system-instruction">System instruction</Label>
                <Textarea
                  id="system-instruction"
                  rows={2}
                  value={system}
                  onChange={(event) => setSystem(event.target.value)}
                  placeholder="Set the model's role and rules (optional)"
                  maxLength={LIMITS.maxPromptChars}
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label htmlFor="user-prompt">User prompt</Label>
                  <span className="text-[11px] tabular-nums text-muted-foreground">
                    {prompt.length.toLocaleString()} / {LIMITS.maxPromptChars.toLocaleString()}
                  </span>
                </div>
                <Textarea
                  id="user-prompt"
                  rows={5}
                  value={prompt}
                  onChange={(event) => setPrompt(event.target.value)}
                  placeholder="Ask the model something…"
                  maxLength={LIMITS.maxPromptChars}
                  aria-describedby="prompt-help"
                />
                <p id="prompt-help" className="text-[11px] text-muted-foreground">
                  Sent to Google with your key. Do not include secrets you would not share with the
                  provider.
                </p>
              </div>

              <ModelSelect value={selectedModel} onChange={setSelectedModel} />

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <Button onClick={handleGenerate} disabled={busy}>
                  {busy ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Sparkles aria-hidden="true" />}
                  {busy ? "Generating…" : "Generate response"}
                </Button>
                <Button variant="outline" onClick={stopGeneration} disabled={status !== "streaming"}>
                  <Square aria-hidden="true" />
                  Stop generation
                </Button>
                <Button variant="ghost" onClick={clearAll} disabled={busy}>
                  <Eraser aria-hidden="true" />
                  Clear
                </Button>
                {!isConnected ? (
                  <span className="text-[11px] text-muted-foreground">
                    Connect a key above to enable generation.
                  </span>
                ) : null}
              </div>

              <ErrorAlert error={error} onRetry={error ? handleGenerate : null} />
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex-row flex-wrap items-center justify-between gap-2 space-y-0">
              <div className="flex items-center gap-2">
                <CardTitle>Model response</CardTitle>
                <Badge variant={statusBadge.variant}>{statusBadge.label}</Badge>
              </div>
              <div className="flex items-center gap-2">
                <CopyButton text={displayText} disabled={!displayText} />
                <Button variant="outline" size="sm" onClick={downloadResponse} disabled={!displayText}>
                  <Download aria-hidden="true" />
                  Download
                </Button>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              {displayText ? (
                <div className="rounded-md border border-border bg-muted/30 px-4 py-3">
                  <SafeMarkdown content={displayText} />
                  {status === "streaming" ? (
                    <span
                      className="ml-0.5 inline-block h-4 w-[2px] animate-pulse bg-primary align-middle"
                      aria-hidden="true"
                    />
                  ) : null}
                </div>
              ) : (
                <div className="rounded-md border border-dashed border-border bg-muted/20 px-4 py-10 text-center">
                  <p className="text-sm font-medium text-foreground">No response yet</p>
                  <p className="mx-auto mt-1 max-w-sm text-xs text-muted-foreground">
                    Write a prompt, pick a model, and generate. Streaming renders tokens as they
                    arrive; every metric below comes from the API response.
                  </p>
                </div>
              )}

              {status === "streaming" ? (
                <Alert variant="info" title="Streaming">
                  {settings.streaming
                    ? "Tokens arrive as the model produces them. Press Stop generation to cancel."
                    : "Waiting for the complete response…"}
                </Alert>
              ) : null}

              {result?.warnings?.length ? (
                <Alert variant="warning" title="Notes from this request">
                  <ul className="list-disc space-y-1 pl-4">
                    {result.warnings.map((warning) => (
                      <li key={warning}>{warning}</li>
                    ))}
                  </ul>
                </Alert>
              ) : null}

              {result ? <ResponseMeta result={result} /> : null}

              {!result && error ? (
                <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                  <AlertCircle className="size-3.5" aria-hidden="true" />
                  Token counts, latency and finish reason appear once the model answers. Unavailable
                  metrics are shown as “—” rather than estimated.
                </p>
              ) : null}
            </CardContent>
          </Card>
        </div>

        <Card className="lg:sticky lg:top-20 lg:self-start">
          <CardContent className="pt-5">
            <ParameterControls
              settings={settings}
              support={support}
              onChange={updateSettings}
              onReset={resetAll}
              disabled={busy}
              modelOutputLimit={selectedModelInfo?.output_token_limit}
            />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
