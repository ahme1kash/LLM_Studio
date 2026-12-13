import { KeyRound, Menu, ServerCog } from "lucide-react";

import { useApiKey } from "@/context/ApiKeyContext";
import { useBackendHealth } from "@/hooks/useBackendHealth";
import { Button } from "@/components/ui/button";
import { ThemeToggle } from "./ThemeToggle";
import { APP_NAME } from "@/lib/constants";
import { cn } from "@/lib/utils";

function StatusPill({ icon: Icon, label, tone, title }) {
  return (
    <span
      title={title}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium",
        tone === "ok" && "border-success/30 bg-success/10 text-success",
        tone === "warn" && "border-warning/35 bg-warning/10 text-warning",
        tone === "off" && "border-border bg-muted text-muted-foreground",
      )}
    >
      <Icon className="size-3.5" aria-hidden="true" />
      <span className="hidden sm:inline">{label}</span>
    </span>
  );
}

export function Header({ onOpenMenu }) {
  const { status } = useBackendHealth();
  const { connection } = useApiKey();

  const backendTone = status === "online" ? "ok" : status === "checking" ? "off" : "warn";
  const backendLabel =
    status === "online" ? "Backend online" : status === "checking" ? "Checking backend" : "Backend offline";

  const keyTone =
    connection.status === "connected"
      ? "ok"
      : connection.status === "error"
        ? "warn"
        : "off";
  const keyLabel =
    connection.status === "connected"
      ? "Gemini connected"
      : connection.status === "connecting"
        ? "Connecting"
        : connection.status === "error"
          ? "Key rejected"
          : "No API key";

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-border bg-background/85 px-4 backdrop-blur supports-[backdrop-filter]:bg-background/70 sm:px-6">
      <div className="flex min-w-0 items-center gap-3">
        <Button
          variant="ghost"
          size="icon"
          className="md:hidden"
          onClick={onOpenMenu}
          aria-label="Open navigation"
        >
          <Menu aria-hidden="true" />
        </Button>
        <div className="flex min-w-0 items-center gap-2.5">
          <span
            className="grid size-9 shrink-0 place-items-center rounded-[11px] bg-primary text-primary-foreground"
            aria-hidden="true"
          >
            <svg viewBox="0 0 24 24" className="size-5" fill="currentColor">
              <path d="M12 3.2l1.9 5 5.3.4-4 3.4 1.2 5.2L12 14.4l-4.4 2.8 1.2-5.2-4-3.4 5.3-.4z" />
            </svg>
          </span>
          <div className="min-w-0">
            <p className="truncate text-[0.95rem] font-semibold leading-tight tracking-tight">
              {APP_NAME}
            </p>
            <p className="hidden text-[11px] leading-tight text-muted-foreground sm:block">
              Experiment · Generate · Evaluate
            </p>
          </div>
        </div>
      </div>

      <div className="flex items-center gap-1.5 sm:gap-2">
        <StatusPill
          icon={ServerCog}
          label={backendLabel}
          tone={backendTone}
          title="FastAPI backend reachability (/api/health)"
        />
        <StatusPill
          icon={KeyRound}
          label={keyLabel}
          tone={keyTone}
          title="Your Gemini key lives only in this tab's memory"
        />
        <div className="mx-0.5 hidden h-6 w-px bg-border sm:block" aria-hidden="true" />
        <ThemeToggle />
      </div>
    </header>
  );
}
