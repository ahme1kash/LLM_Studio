import { useEffect, useState } from "react";
import { Outlet, useLocation } from "react-router-dom";

import { ApiKeyProvider } from "@/context/ApiKeyContext";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ConnectionPanel } from "@/components/shared/ConnectionPanel";
import { Header } from "./Header";
import { Sidebar } from "./Sidebar";

const COLLAPSE_KEY = "llm-studio-sidebar-collapsed";

export function AppShell() {
  const [collapsed, setCollapsed] = useState(
    () => window.localStorage.getItem(COLLAPSE_KEY) === "true",
  );
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();

  useEffect(() => {
    window.localStorage.setItem(COLLAPSE_KEY, String(collapsed));
  }, [collapsed]);

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  return (
    <TooltipProvider delayDuration={150}>
      <div className="min-h-screen bg-background">
        <Header onOpenMenu={() => setMobileOpen(true)} />
        <div className="flex">
          <Sidebar
            collapsed={collapsed}
            onToggleCollapse={() => setCollapsed((value) => !value)}
            mobileOpen={mobileOpen}
            onCloseMobile={() => setMobileOpen(false)}
          />
          <main className="min-w-0 flex-1 px-4 pb-16 pt-5 sm:px-6 lg:px-8">
            <div className="mx-auto w-full max-w-[1500px] space-y-5">
              <ConnectionPanel />
              <Outlet />
            </div>
          </main>
        </div>
      </div>
    </TooltipProvider>
  );
}

export function ShellProviders({ children }) {
  return <ApiKeyProvider>{children}</ApiKeyProvider>;
}
