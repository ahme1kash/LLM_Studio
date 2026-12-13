import { Menu, PanelLeftClose, PanelLeftOpen, Play, Sparkles } from "lucide-react";
import { NavLink, useLocation } from "react-router-dom";

import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { NAV_ITEMS } from "@/lib/constants";
import { cn } from "@/lib/utils";

const ICONS = {
  play: Play,
  compare: PanelLeftOpen,
  evaluate: Sparkles,
};

function NavItem({ item, collapsed, onNavigate }) {
  const Icon = ICONS[item.icon] || Play;
  const link = (
    <NavLink
      to={item.to}
      onClick={onNavigate}
      className={({ isActive }) =>
        cn(
          "group flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          isActive
            ? "bg-sidebar-accent text-sidebar-accent-foreground"
            : "text-sidebar-foreground hover:bg-muted hover:text-foreground",
          collapsed && "justify-center px-0",
        )
      }
      aria-label={item.label}
    >
      <Icon className="size-4 shrink-0" aria-hidden="true" />
      {!collapsed ? <span className="truncate">{item.label}</span> : null}
    </NavLink>
  );

  if (!collapsed) return link;
  return (
    <Tooltip>
      <TooltipTrigger asChild>{link}</TooltipTrigger>
      <TooltipContent side="right">{item.label}</TooltipContent>
    </Tooltip>
  );
}

function SidebarContent({ collapsed, onNavigate }) {
  return (
    <>
      <p
        className={cn(
          "px-3 pb-2 text-[10px] font-bold uppercase tracking-[0.14em] text-muted-foreground",
          collapsed && "sr-only",
        )}
      >
        Workspace
      </p>
      <nav aria-label="Main navigation" className="flex flex-col gap-1">
        {NAV_ITEMS.map((item) => (
          <NavItem key={item.to} item={item} collapsed={collapsed} onNavigate={onNavigate} />
        ))}
      </nav>
      <div className={cn("mt-auto space-y-1 rounded-md bg-muted/60 px-3 py-2.5 text-[11px] leading-relaxed text-muted-foreground", collapsed && "hidden")}>
        <p className="font-semibold text-foreground/80">Bring your own key</p>
        <p>React + FastAPI. Nothing is stored server-side.</p>
      </div>
    </>
  );
}

export function Sidebar({ collapsed, onToggleCollapse, mobileOpen, onCloseMobile }) {
  const location = useLocation();

  return (
    <>
      <aside
        className={cn(
          "sticky top-16 hidden h-[calc(100vh-4rem)] shrink-0 flex-col gap-1 border-r border-sidebar-border bg-sidebar px-3 py-5 md:flex",
          collapsed ? "w-[68px]" : "w-60",
        )}
      >
        <SidebarContent collapsed={collapsed} />
        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          aria-expanded={!collapsed}
          className={cn(
            "mt-2 flex items-center gap-2 rounded-md px-3 py-2 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground",
            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
            collapsed && "justify-center px-0",
          )}
        >
          {collapsed ? (
            <PanelLeftOpen className="size-4" aria-hidden="true" />
          ) : (
            <PanelLeftClose className="size-4" aria-hidden="true" />
          )}
          {!collapsed ? <span>Collapse</span> : null}
        </button>
      </aside>

      {mobileOpen ? (
        <div className="fixed inset-0 z-40 md:hidden">
          <button
            type="button"
            aria-label="Close navigation"
            className="absolute inset-0 bg-foreground/30 backdrop-blur-[1px]"
            onClick={onCloseMobile}
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Navigation"
            className="absolute left-0 top-0 flex h-full w-72 flex-col gap-1 border-r border-sidebar-border bg-sidebar px-4 py-5 shadow-xl"
          >
            <div className="mb-3 flex items-center justify-between">
              <span className="text-sm font-semibold">Menu</span>
              <Button variant="ghost" size="icon-sm" onClick={onCloseMobile} aria-label="Close menu">
                <Menu aria-hidden="true" />
              </Button>
            </div>
            <SidebarContent collapsed={false} onNavigate={onCloseMobile} />
            <p className="mt-4 text-[11px] text-muted-foreground">Current page: {location.pathname}</p>
          </div>
        </div>
      ) : null}
    </>
  );
}
