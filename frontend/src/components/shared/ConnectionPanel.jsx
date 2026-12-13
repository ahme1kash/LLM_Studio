import { ChevronUp, Eye, EyeOff, KeyRound, Loader2, Plug, Power, RefreshCw } from "lucide-react";
import { useState } from "react";

import { useApiKey } from "@/context/ApiKeyContext";
import { Alert } from "@/components/ui/feedback";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { API_KEY_STORAGE_NOTE } from "@/lib/constants";
import { formatLatency } from "@/utils/format";
import { ErrorAlert } from "./ErrorAlert";

const KEY_URL = "https://aistudio.google.com/apikey";

export function ConnectionPanel() {
  const {
    connection,
    connect,
    disconnect,
    hasKey,
    models,
    modelsStatus,
    modelsError,
    refreshModels,
  } = useApiKey();
  const [keyInput, setKeyInput] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState(null);
  const [expanded, setExpanded] = useState(false);

  const connecting = connection.status === "connecting" || busy;
  const showForm = !hasKey || expanded;

  async function handleConnect(event) {
    event.preventDefault();
    if (!keyInput.trim()) {
      setFormError({
        code: "missing_api_key",
        message: "Enter your Gemini API key before testing the connection.",
      });
      return;
    }
    setBusy(true);
    setFormError(null);
    try {
      await connect(keyInput);
      setKeyInput("");
      setExpanded(false);
    } catch (error) {
      setFormError(error);
    } finally {
      setBusy(false);
    }
  }

  function handleDisconnect() {
    disconnect();
    setKeyInput("");
    setShowKey(false);
    setFormError(null);
    setExpanded(false);
  }

  if (hasKey && !showForm) {
    return (
      <section
        aria-label="Connection"
        className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border border-border bg-card px-4 py-2.5 text-xs shadow-[var(--panel-shadow)]"
      >
        <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
          <span className="size-2 rounded-full bg-success" aria-hidden="true" />
          Connected
        </span>
        <span className="text-muted-foreground">
          {models.length} model{models.length === 1 ? "" : "s"} available
          {connection.model ? ` · default ${connection.model}` : ""}
          {connection.latencyMs != null ? ` · ${formatLatency(connection.latencyMs)}` : ""}
        </span>
        <div className="ml-auto flex items-center gap-1.5">
          <Button variant="ghost" size="sm" onClick={refreshModels} disabled={modelsStatus === "loading"}>
            <RefreshCw className={modelsStatus === "loading" ? "animate-spin" : undefined} aria-hidden="true" />
            Refresh models
          </Button>
          <Button variant="outline" size="sm" onClick={() => setExpanded(true)}>
            <KeyRound aria-hidden="true" />
            Replace key
          </Button>
          <Button variant="ghost" size="sm" onClick={handleDisconnect} className="text-destructive hover:text-destructive">
            <Power aria-hidden="true" />
            Disconnect
          </Button>
        </div>
        {modelsError ? (
          <div className="w-full">
            <ErrorAlert error={modelsError} compact />
          </div>
        ) : null}
      </section>
    );
  }

  return (
    <section
      aria-labelledby="connection-heading"
      className="rounded-lg border border-border bg-card p-4 shadow-[var(--panel-shadow)] sm:p-5"
    >
      <div className="mb-3 flex items-start justify-between gap-3">
        <div>
          <h2 id="connection-heading" className="text-sm font-semibold">
            Bring your own Gemini key
          </h2>
          <p className="mt-0.5 text-xs text-muted-foreground">
            The application owner does not pay for your usage. You control the key.
          </p>
        </div>
        <Badge variant={connection.status === "connected" ? "success" : "outline"}>
          {connection.status === "connected" ? "Connected" : "Not connected"}
        </Badge>
      </div>

      <form onSubmit={handleConnect} className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
        <div className="space-y-1.5">
          <Label htmlFor="api-key">API key</Label>
          <div className="relative">
            <Input
              id="api-key"
              type={showKey ? "text" : "password"}
              value={keyInput}
              onChange={(event) => setKeyInput(event.target.value)}
              placeholder={hasKey ? "Enter a replacement key" : "Paste your Gemini API key"}
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              aria-describedby="api-key-help"
              className="pr-10 font-mono text-[13px]"
            />
            <button
              type="button"
              onClick={() => setShowKey((value) => !value)}
              aria-label={showKey ? "Hide API key" : "Show API key"}
              aria-pressed={showKey}
              className="absolute right-1 top-1/2 grid size-7 -translate-y-1/2 place-items-center rounded text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {showKey ? <EyeOff className="size-4" aria-hidden="true" /> : <Eye className="size-4" aria-hidden="true" />}
            </button>
          </div>
          <p id="api-key-help" className="text-[11px] text-muted-foreground">
            Need a key?{" "}
            <a
              href={KEY_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-primary underline underline-offset-2"
            >
              Create one in Google AI Studio
            </a>
            . The connection test performs a real one-word generation, not just a model listing.
          </p>
        </div>

        <div className="flex gap-2">
          <Button type="submit" disabled={connecting} className="min-w-36">
            {connecting ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Plug aria-hidden="true" />}
            {connecting ? "Testing…" : "Test connection"}
          </Button>
          {hasKey ? (
            <>
              <Button type="button" variant="outline" onClick={() => setExpanded(false)} aria-label="Collapse connection panel">
                <ChevronUp aria-hidden="true" />
              </Button>
              <Button type="button" variant="ghost" onClick={handleDisconnect}>
                <Power aria-hidden="true" />
                Disconnect
              </Button>
            </>
          ) : null}
        </div>
      </form>

      <div className="mt-3 space-y-2">
        {connection.status === "connected" ? (
          <Alert variant="success" title="Connection verified">
            Live generation succeeded with <span className="font-mono">{connection.model}</span> in{" "}
            {formatLatency(connection.latencyMs)}. {models.length} text model
            {models.length === 1 ? "" : "s"} discovered.
          </Alert>
        ) : null}
        <ErrorAlert error={formError} />
        {!formError && connection.error ? <ErrorAlert error={connection.error} /> : null}
        {modelsError && !formError ? <ErrorAlert error={modelsError} compact /> : null}
        <p className="rounded-md bg-muted/60 px-3 py-2 text-[11px] leading-relaxed text-muted-foreground">
          {API_KEY_STORAGE_NOTE}
        </p>
      </div>
    </section>
  );
}
