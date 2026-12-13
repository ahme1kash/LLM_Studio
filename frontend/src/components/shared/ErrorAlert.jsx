import { RotateCcw } from "lucide-react";

import { Alert } from "@/components/ui/feedback";
import { Button } from "@/components/ui/button";

const GUIDANCE = {
  missing_api_key: {
    title: "API key required",
    hint: "Add your Gemini key in the connection panel above. Keys stay in this tab's memory.",
  },
  invalid_api_key_format: {
    title: "Key format looks wrong",
    hint: "Gemini keys are long strings starting with 'AIza'. Copy the key again from Google AI Studio.",
  },
  invalid_api_key: {
    title: "Google rejected this key",
    hint: "Confirm the key is active, unrestricted for the Generative Language API, and copied in full.",
  },
  permission_denied: {
    title: "Permission denied",
    hint: "This key's project may not have the Generative Language API enabled, or the model is not allowed for it.",
  },
  model_not_found: {
    title: "Model unavailable",
    hint: "Refresh the model list and choose a model this key can access.",
  },
  rate_limited: {
    title: "Rate limit or quota reached",
    hint: "Wait for the retry window, or use a key with more quota. Nothing was charged for the rejected calls.",
  },
  upstream_error: {
    title: "Google returned a server error",
    hint: "This is usually transient. Retry, and reduce concurrency if it keeps happening.",
  },
  request_timeout: {
    title: "The request timed out",
    hint: "Try a shorter prompt, fewer output tokens, or retry when the model is less busy.",
  },
  network_error: {
    title: "Network problem",
    hint: "The backend could not reach Google. Check connectivity, then retry.",
  },
  safety_blocked: {
    title: "Blocked by safety filters",
    hint: "Gemini refused to answer. Rephrase the prompt or system instruction.",
  },
  empty_response: {
    title: "Empty response",
    hint: "The model returned no text. Try a different prompt or raise the output token limit.",
  },
  invalid_evaluation_response: {
    title: "Judge output unusable",
    hint: "The judge did not return a valid score. Retry this item; nothing was recorded for it.",
  },
  invalid_request: {
    title: "Request rejected",
    hint: "One of the inputs is outside the allowed range. Adjust it and try again.",
  },
  internal_error: {
    title: "Server error",
    hint: "The backend hit an unexpected problem. Check its logs; no secrets are logged.",
  },
  no_text_models: {
    title: "No text models available",
    hint: "This key has no accessible text-generation models. Create a key in a project with the Generative Language API enabled.",
  },
};

export function ErrorAlert({ error, onRetry, compact = false, className }) {
  if (!error) return null;
  const guidance = GUIDANCE[error.code] || {
    title: "Request failed",
    hint: "Try again. If it persists, check the backend logs.",
  };

  return (
    <Alert
      variant="error"
      title={guidance.title}
      className={className}
      action={
        onRetry && (error.retryable ?? true) ? (
          <Button variant="outline" size="sm" onClick={onRetry}>
            <RotateCcw aria-hidden="true" />
            Retry
          </Button>
        ) : null
      }
    >
      <p>{error.message}</p>
      {!compact ? <p className="mt-1 text-muted-foreground">{guidance.hint}</p> : null}
      {error.code ? (
        <p className="mt-1 font-mono text-[10px] uppercase tracking-wide text-muted-foreground/80">
          {error.code}
          {error.status ? ` · HTTP ${error.status}` : ""}
          {error.retryAfter ? ` · retry after ${error.retryAfter}s` : ""}
        </p>
      ) : null}
    </Alert>
  );
}
