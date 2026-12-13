import { Loader2, RotateCcw } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { InfoTip } from "@/components/ui/tooltip";
import { LIMITS, PARAM_DEFS } from "@/lib/constants";
import { formatNumber, splitStopSequences } from "@/utils/format";
import { cn } from "@/lib/utils";

function ParamRow({ def, value, supported, maxOverride, disabled, onChange }) {
  const supportsParameter = supported?.[def.supportKey] !== false;
  const isDefault = value === null || value === undefined;
  const sliderMax = maxOverride ?? def.max;
  const sliderValue = Math.min(isDefault ? def.fallback ?? def.min : value, sliderMax);
  const unavailable = !supportsParameter;

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-xs font-semibold text-foreground/90">
          {def.label}
          <InfoTip label={`About ${def.label}`}>{def.tooltip}</InfoTip>
        </span>
        {isDefault ? (
          <span className="rounded bg-accent px-1.5 py-0.5 text-[11px] font-medium text-accent-foreground">
            Model default
          </span>
        ) : (
          <Input
            type="number"
            aria-label={`${def.label} value`}
            value={Number.isFinite(value) ? value : ""}
            min={def.min}
            max={sliderMax}
            step={def.step}
            disabled={unavailable || disabled}
            onChange={(event) => {
              const raw = event.target.value;
              if (raw === "") {
                onChange(null);
                return;
              }
              const parsed = Number(raw);
              if (Number.isFinite(parsed)) onChange(parsed);
            }}
            onBlur={(event) => {
              const parsed = Number(event.target.value);
              if (!Number.isFinite(parsed)) return;
              onChange(Math.min(sliderMax, Math.max(def.min, parsed)));
            }}
            className="h-7 w-20 px-2 text-right text-xs tabular-nums"
          />
        )}
      </div>

      <Slider
        aria-label={def.label}
        min={def.min}
        max={sliderMax}
        step={def.step}
        value={[sliderValue]}
        disabled={unavailable || disabled || isDefault}
        onValueChange={([next]) => onChange(next)}
        className={cn(unavailable && "opacity-40")}
      />
      <div className="flex items-center justify-between text-[10px] text-muted-foreground">
        <span>{def.low}</span>
        {def.key === "top_k" ? (
          <button
            type="button"
            onClick={() => onChange(null)}
            className="rounded px-1 text-[10px] font-medium underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
            disabled={unavailable || disabled || isDefault}
          >
            Use model default
          </button>
        ) : null}
        <span>{def.high}</span>
      </div>

      {unavailable ? (
        <p className="text-[11px] font-medium text-warning">
          Not available for this model, so it will not be sent.
        </p>
      ) : null}
    </div>
  );
}

export function ParameterControls({
  settings,
  support,
  onChange,
  disabled,
  modelOutputLimit,
  onReset,
}) {
  const thinkingSupported = support?.thinking !== false;
  const stopSupported = support?.stop_sequences !== false;
  const streamingSupported = support?.streaming !== false;

  const maxOutputOverride = modelOutputLimit
    ? Math.min(PARAM_DEFS.find((def) => def.key === "max_output_tokens").max, modelOutputLimit)
    : undefined;

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold">Inference parameters</h2>
        <Button
          variant="outline"
          size="sm"
          onClick={onReset}
          disabled={disabled}
          title="Restore the documented defaults"
        >
          <RotateCcw aria-hidden="true" />
          Reset
        </Button>
      </div>

      <div className="space-y-4">
        {PARAM_DEFS.map((def) => (
          <ParamRow
            key={def.key}
            def={def}
            value={settings[def.key]}
            supported={support}
            maxOverride={def.key === "max_output_tokens" ? maxOutputOverride : undefined}
            disabled={disabled}
            onChange={(next) => onChange({ [def.key]: next })}
          />
        ))}
      </div>

      <div className="space-y-1.5 border-t border-border pt-4">
        <span className="flex items-center gap-1.5 text-xs font-semibold text-foreground/90">
          Stop sequences
          <InfoTip label="About stop sequences">
            Generation ends when one of these strings appears, and the matched text is omitted.
            Separate multiple sequences with commas. Escaped <code>\n</code>, <code>\t</code> and{" "}
            <code>\r</code> are converted to real characters.
          </InfoTip>
        </span>
        <Input
          aria-label="Stop sequences"
          placeholder="e.g. END, \\n\\n"
          value={settings.stop_sequences.join(", ")}
          disabled={disabled || !stopSupported}
          onChange={(event) =>
            onChange({
              stop_sequences: splitStopSequences(event.target.value).slice(
                0,
                LIMITS.maxStopSequences,
              ),
            })
          }
          className="font-mono text-xs"
        />
        <p className="text-[11px] text-muted-foreground">
          {stopSupported
            ? `Up to ${LIMITS.maxStopSequences} sequences. Leave empty for none.`
            : "This model does not accept stop sequences."}
        </p>
      </div>

      <div className="space-y-3 border-t border-border pt-4">
        <div className="flex items-center justify-between gap-3">
          <span className="flex items-center gap-1.5 text-xs font-semibold text-foreground/90">
            Stream output
            <InfoTip label="About streaming">
              Tokens render as they arrive. Turn this off to wait for the full response and read
              exact metadata in one step.
            </InfoTip>
          </span>
          <Switch
            checked={Boolean(settings.streaming)}
            onCheckedChange={(checked) => onChange({ streaming: checked })}
            disabled={disabled || !streamingSupported}
            aria-label="Stream output"
          />
        </div>

        <div className="flex items-center justify-between gap-3">
          <span className="flex items-center gap-1.5 text-xs font-semibold text-foreground/90">
            Thinking configuration
            <InfoTip label="About thinking">
              Lets Gemini 2.5+ models spend extra reasoning tokens before answering. The budget is
              an upper bound; thinking tokens appear in the response metrics when Google reports
              them. Unsupported models reject this instead of silently ignoring it.
            </InfoTip>
          </span>
          <Switch
            checked={Boolean(settings.thinkingEnabled) && thinkingSupported}
            onCheckedChange={(checked) => onChange({ thinkingEnabled: checked })}
            disabled={disabled || !thinkingSupported}
            aria-label="Enable thinking configuration"
          />
        </div>

        {thinkingSupported ? (
          <div className={cn("space-y-1.5", !settings.thinkingEnabled && "opacity-60")}>
            <div className="flex items-center justify-between text-[11px] text-muted-foreground">
              <Label htmlFor="thinking-budget" className="text-[11px] font-medium text-muted-foreground">
                Thinking budget
              </Label>
              <span className="tabular-nums">{formatNumber(settings.thinkingBudget)} tokens</span>
            </div>
            <Slider
              id="thinking-budget"
              aria-label="Thinking budget"
              min={0}
              max={8192}
              step={128}
              value={[settings.thinkingBudget]}
              disabled={disabled || !settings.thinkingEnabled}
              onValueChange={([next]) => onChange({ thinkingBudget: next })}
            />
          </div>
        ) : (
          <p className="text-[11px] font-medium text-warning">
            Thinking controls are unavailable for this model.
          </p>
        )}
      </div>
      {disabled ? (
        <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
          <Loader2 className="size-3 animate-spin" aria-hidden="true" />
          Parameters are locked while a request is in flight.
        </p>
      ) : null}
    </div>
  );
}
