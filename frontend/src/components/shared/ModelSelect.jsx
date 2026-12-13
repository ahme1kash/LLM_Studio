import { RefreshCw } from "lucide-react";

import { useApiKey } from "@/context/ApiKeyContext";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { formatNumber } from "@/utils/format";

export function ModelSelect({ id = "model", label = "Model", value, onChange, disabled, hint }) {
  const { models, modelsStatus, refreshModels, hasKey } = useApiKey();
  const selected = models.find((model) => model.id === value) || null;
  const loading = modelsStatus === "loading";

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <Label htmlFor={id}>{label}</Label>
        {hasKey ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={refreshModels}
            disabled={loading}
            className="h-6 px-1.5 text-[11px] text-muted-foreground"
          >
            <RefreshCw className={loading ? "animate-spin" : undefined} aria-hidden="true" />
            Refresh
          </Button>
        ) : null}
      </div>
      <Select value={value || undefined} onValueChange={onChange} disabled={disabled || !models.length}>
        <SelectTrigger id={id}>
          <SelectValue
            placeholder={
              !hasKey
                ? "Connect your key to load models"
                : loading
                  ? "Loading models…"
                  : "Select a model"
            }
          />
        </SelectTrigger>
        <SelectContent>
          {models.map((model) => (
            <SelectItem key={model.id} value={model.id}>
              {model.display_name && model.display_name !== model.id
                ? `${model.display_name} · ${model.id}`
                : model.id}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <p className="text-[11px] text-muted-foreground">
        {hint ||
          (selected
            ? [
                selected.output_token_limit
                  ? `Max ${formatNumber(selected.output_token_limit)} output tokens`
                  : null,
                selected.support?.thinking ? "Thinking supported" : null,
                selected.support?.top_k === false ? "Top-K unavailable" : null,
              ]
                .filter(Boolean)
                .join(" · ") || "Loaded from the live model list"
            : "The list comes from your key, so only models you can use appear.")}
      </p>
    </div>
  );
}
