import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import * as api from "../services/api";

const ApiKeyContext = createContext(null);

const INITIAL_CONNECTION = {
  status: "disconnected",
  message: "",
  model: null,
  latencyMs: null,
  error: null,
};

export function ApiKeyProvider({ children }) {
  const [apiKey, setApiKey] = useState("");
  const [models, setModels] = useState([]);
  const [recommended, setRecommended] = useState(null);
  const [selectedModel, setSelectedModel] = useState("");
  const [modelsStatus, setModelsStatus] = useState("idle");
  const [modelsError, setModelsError] = useState(null);
  const [connection, setConnection] = useState(INITIAL_CONNECTION);
  const keyRef = useRef("");

  useEffect(() => {
    keyRef.current = apiKey;
  }, [apiKey]);

  const loadModels = useCallback(async (key) => {
    if (!key) return { models: [], recommended: null };
    setModelsStatus("loading");
    setModelsError(null);
    try {
      const data = await api.fetchModels(key);
      setModels(data.models || []);
      setRecommended(data.recommended ?? null);
      setModelsStatus("ready");
      setSelectedModel((current) => {
        if (current && data.models.some((model) => model.id === current)) return current;
        return data.recommended || data.models?.[0]?.id || "";
      });
      return { models: data.models || [], recommended: data.recommended ?? null };
    } catch (error) {
      setModelsStatus("error");
      setModelsError(error);
      setModels([]);
      throw error;
    }
  }, []);

  const connect = useCallback(
    async (key, model) => {
      const trimmed = key.trim();
      const previousKey = keyRef.current;
      keyRef.current = trimmed;
      setApiKey(trimmed);
      setConnection({ ...INITIAL_CONNECTION, status: "connecting", model: model || null });

      try {
        const result = await api.testConnection(trimmed, model);
        setConnection({
          status: "connected",
          message: result.message,
          model: result.model,
          latencyMs: result.latency_ms,
          error: null,
        });
        try {
          await loadModels(trimmed);
        } catch (modelsFailure) {
          setConnection((current) => ({
            ...current,
            message: `${result.message} Model list could not be loaded: ${modelsFailure.message}`,
          }));
        }
        return result;
      } catch (error) {
        keyRef.current = previousKey;
        setApiKey(previousKey);
        setConnection({ ...INITIAL_CONNECTION, status: "error", error });
        throw error;
      }
    },
    [loadModels],
  );

  const disconnect = useCallback(() => {
    keyRef.current = "";
    setApiKey("");
    setModels([]);
    setRecommended(null);
    setSelectedModel("");
    setModelsStatus("idle");
    setModelsError(null);
    setConnection(INITIAL_CONNECTION);
  }, []);

  const refreshModels = useCallback(async () => {
    if (!keyRef.current) return;
    try {
      await loadModels(keyRef.current);
    } catch {
      /* surfaced through modelsError */
    }
  }, [loadModels]);

  const value = useMemo(
    () => ({
      apiKey,
      hasKey: Boolean(apiKey),
      isConnected: connection.status === "connected",
      connect,
      disconnect,
      refreshModels,
      models,
      recommended,
      modelsStatus,
      modelsError,
      selectedModel,
      setSelectedModel,
      connection,
      selectedModelInfo: models.find((model) => model.id === selectedModel) || null,
    }),
    [
      apiKey,
      connection,
      connect,
      disconnect,
      models,
      modelsError,
      modelsStatus,
      recommended,
      refreshModels,
      selectedModel,
    ],
  );

  return <ApiKeyContext.Provider value={value}>{children}</ApiKeyContext.Provider>;
}

export function useApiKey() {
  const context = useContext(ApiKeyContext);
  if (!context) throw new Error("useApiKey must be used inside ApiKeyProvider");
  return context;
}
