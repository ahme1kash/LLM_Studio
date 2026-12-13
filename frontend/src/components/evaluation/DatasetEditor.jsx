import { Plus, RotateCcw, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/input";
import { DEFAULT_DATASET, LIMITS } from "@/lib/constants";

export function DatasetEditor({ prompts, onChange, disabled }) {
  function updatePrompt(index, value) {
    onChange(prompts.map((prompt, position) => (position === index ? value : prompt)));
  }

  function removePrompt(index) {
    onChange(prompts.filter((_, position) => position !== index));
  }

  function addPrompt() {
    if (prompts.length >= LIMITS.maxDatasetPrompts) return;
    onChange([...prompts, ""]);
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">
          {prompts.length} of {LIMITS.maxDatasetPrompts} prompts. Each prompt runs at every
          temperature for every repetition.
        </p>
        <div className="flex items-center gap-1.5">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={disabled}
            onClick={() => onChange([...DEFAULT_DATASET])}
          >
            <RotateCcw aria-hidden="true" />
            Sample dataset
          </Button>
          <Button type="button" variant="outline" size="sm" disabled={disabled} onClick={addPrompt}>
            <Plus aria-hidden="true" />
            Add prompt
          </Button>
        </div>
      </div>

      <ol className="space-y-2">
        {prompts.map((prompt, index) => (
          <li key={index} className="flex items-start gap-2">
            <span className="mt-3 w-6 shrink-0 text-right text-[11px] font-medium tabular-nums text-muted-foreground">
              {index + 1}
            </span>
            <Textarea
              rows={2}
              value={prompt}
              disabled={disabled}
              maxLength={LIMITS.maxPromptLength}
              onChange={(event) => updatePrompt(index, event.target.value)}
              placeholder="Enter an evaluation prompt"
              aria-label={`Prompt ${index + 1}`}
            />
            <Button
              type="button"
              variant="ghost"
              size="icon"
              disabled={disabled || prompts.length === 1}
              onClick={() => removePrompt(index)}
              aria-label={`Remove prompt ${index + 1}`}
            >
              <Trash2 aria-hidden="true" />
            </Button>
          </li>
        ))}
      </ol>

      {prompts.length < LIMITS.maxDatasetPrompts ? (
        <Button type="button" variant="ghost" size="sm" disabled={disabled} onClick={addPrompt}>
          <Plus aria-hidden="true" />
          Add another prompt
        </Button>
      ) : null}
    </div>
  );
}
