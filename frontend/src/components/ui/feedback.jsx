import { AlertTriangle, CheckCircle2, Info, XCircle } from "lucide-react";

import { cn } from "@/lib/utils";

const VARIANTS = {
  info: {
    icon: Info,
    className: "border-border bg-muted/60 text-foreground",
    iconClass: "text-primary",
  },
  warning: {
    icon: AlertTriangle,
    className: "border-warning/35 bg-warning/10 text-foreground",
    iconClass: "text-warning",
  },
  error: {
    icon: XCircle,
    className: "border-destructive/35 bg-destructive/10 text-foreground",
    iconClass: "text-destructive",
  },
  success: {
    icon: CheckCircle2,
    className: "border-success/35 bg-success/10 text-foreground",
    iconClass: "text-success",
  },
};

export function Alert({ variant = "info", title, children, action, className }) {
  const config = VARIANTS[variant] || VARIANTS.info;
  const Icon = config.icon;
  return (
    <div
      role={variant === "error" ? "alert" : "status"}
      className={cn("flex items-start gap-2.5 rounded-md border px-3 py-2.5 text-xs", config.className, className)}
    >
      <Icon className={cn("mt-0.5 size-4 shrink-0", config.iconClass)} aria-hidden="true" />
      <div className="min-w-0 flex-1 space-y-1">
        {title ? <p className="font-semibold text-foreground">{title}</p> : null}
        {children ? <div className="leading-relaxed text-muted-foreground [&_a]:underline">{children}</div> : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}

export function Progress({ value = 0, className, label }) {
  const clamped = Math.max(0, Math.min(100, Number.isFinite(value) ? value : 0));
  return (
    <div
      className={cn("h-1.5 w-full overflow-hidden rounded-full bg-secondary", className)}
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(clamped)}
      aria-label={label || "Progress"}
    >
      <div
        className="h-full rounded-full bg-primary transition-[width] duration-300"
        style={{ width: `${clamped}%` }}
      />
    </div>
  );
}
