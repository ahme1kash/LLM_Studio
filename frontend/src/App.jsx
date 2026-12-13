import { lazy, Suspense } from "react";
import { Loader2 } from "lucide-react";
import { Navigate, Route, Routes } from "react-router-dom";

import { AppShell, ShellProviders } from "@/components/layout/AppShell";

const Playground = lazy(() =>
  import("@/pages/Playground").then((module) => ({ default: module.Playground })),
);
const Comparison = lazy(() =>
  import("@/pages/Comparison").then((module) => ({ default: module.Comparison })),
);
const Evaluation = lazy(() =>
  import("@/pages/Evaluation").then((module) => ({ default: module.Evaluation })),
);

function RouteFallback() {
  return (
    <div className="grid place-items-center py-24 text-muted-foreground" role="status" aria-live="polite">
      <Loader2 className="size-5 animate-spin" aria-hidden="true" />
      <span className="sr-only">Loading page</span>
    </div>
  );
}

function page(element) {
  return <Suspense fallback={<RouteFallback />}>{element}</Suspense>;
}

export function App() {
  return (
    <ShellProviders>
      <Routes>
        <Route path="/" element={<AppShell />}>
          <Route index element={<Navigate to="/playground" replace />} />
          <Route path="playground" element={page(<Playground />)} />
          <Route path="comparison" element={page(<Comparison />)} />
          <Route path="evaluation" element={page(<Evaluation />)} />
          <Route path="*" element={<Navigate to="/playground" replace />} />
        </Route>
      </Routes>
    </ShellProviders>
  );
}
