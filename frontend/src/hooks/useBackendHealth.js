import { useCallback, useEffect, useState } from "react";

import * as api from "../services/api";

export function useBackendHealth({ intervalMs = 30000 } = {}) {
  const [status, setStatus] = useState("checking");
  const [info, setInfo] = useState(null);

  const check = useCallback(async () => {
    try {
      const result = await api.health();
      setInfo(result);
      setStatus("online");
    } catch {
      setInfo(null);
      setStatus("offline");
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      if (cancelled) return;
      await check();
    };
    run();
    const timer = setInterval(run, intervalMs);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [check, intervalMs]);

  return { status, info, recheck: check };
}
