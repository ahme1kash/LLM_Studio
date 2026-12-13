const BASE_URL = (import.meta.env.VITE_API_BASE_URL || "").replace(/\/$/, "");
export const API_KEY_HEADER = "X-Gemini-API-Key";

export class ApiError extends Error {
  constructor({ code, message, retryable = false, retryAfter = null, status = 0, details = null }) {
    super(message);
    this.name = "ApiError";
    this.code = code;
    this.retryable = retryable;
    this.retryAfter = retryAfter;
    this.status = status;
    this.details = details;
  }
}

function url(path) {
  return `${BASE_URL}${path}`;
}

function headersFor(apiKey, extra = {}) {
  const headers = { "Content-Type": "application/json", ...extra };
  if (apiKey) headers[API_KEY_HEADER] = apiKey;
  return headers;
}

async function toApiError(response) {
  let payload = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }
  const body = payload?.error;
  return new ApiError({
    code: body?.code || "http_error",
    message:
      body?.message ||
      `The request failed with HTTP ${response.status}. Check the backend logs for details.`,
    retryable: Boolean(body?.retryable),
    retryAfter: body?.retry_after ?? null,
    status: response.status,
    details: body?.details ?? null,
  });
}

async function request(path, { method = "GET", apiKey, body, signal } = {}) {
  let response;
  try {
    response = await fetch(url(path), {
      method,
      headers: headersFor(apiKey),
      body: body === undefined ? undefined : JSON.stringify(body),
      signal,
    });
  } catch (error) {
    if (error.name === "AbortError") throw error;
    throw new ApiError({
      code: "network_error",
      message:
        "Could not reach the LLM Studio backend. Confirm it is running and the API base URL is correct.",
      retryable: true,
    });
  }
  if (!response.ok) throw await toApiError(response);
  if (response.status === 204) return null;
  return response.json();
}

export function health() {
  return request("/api/health");
}

export function fetchModels(apiKey, signal) {
  return request("/api/models", { method: "POST", apiKey, body: {}, signal });
}

export function testConnection(apiKey, model, signal) {
  return request("/api/test-connection", {
    method: "POST",
    apiKey,
    body: model ? { model } : {},
    signal,
  });
}

export function generate({ apiKey, payload, signal }) {
  return request("/api/generate", { method: "POST", apiKey, body: payload, signal });
}

export function evaluate({ apiKey, payload, signal }) {
  return request("/api/evaluate", { method: "POST", apiKey, body: payload, signal });
}

export function buildGenerationPayload({
  model,
  systemInstruction,
  prompt,
  settings,
}) {
  const payload = { model, prompt };
  if (systemInstruction?.trim()) payload.system_instruction = systemInstruction;
  if (settings.temperature !== null && settings.temperature !== undefined) {
    payload.temperature = settings.temperature;
  }
  if (settings.top_p !== null && settings.top_p !== undefined) payload.top_p = settings.top_p;
  if (settings.top_k !== null && settings.top_k !== undefined) payload.top_k = settings.top_k;
  if (settings.max_output_tokens !== null && settings.max_output_tokens !== undefined) {
    payload.max_output_tokens = settings.max_output_tokens;
  }
  if (settings.stop_sequences?.length) payload.stop_sequences = settings.stop_sequences;
  if (settings.thinkingEnabled) {
    payload.thinking = { enabled: true, budget: settings.thinkingBudget };
  }
  return payload;
}

export function parseSseLine(line) {
  if (!line.startsWith("data:")) return null;
  const raw = line.slice(5).trim();
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export async function* streamGeneration({ apiKey, payload, signal }) {
  let response;
  try {
    response = await fetch(url("/api/generate/stream"), {
      method: "POST",
      headers: headersFor(apiKey, { Accept: "text/event-stream" }),
      body: JSON.stringify(payload),
      signal,
    });
  } catch (error) {
    if (error.name === "AbortError") throw error;
    throw new ApiError({
      code: "network_error",
      message: "Could not reach the LLM Studio backend to start streaming.",
      retryable: true,
    });
  }

  if (!response.ok) throw await toApiError(response);
  if (!response.body) {
    throw new ApiError({
      code: "stream_unsupported",
      message: "This browser did not expose a readable stream. Switch streaming off and retry.",
    });
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let boundary = buffer.indexOf("\n\n");
      while (boundary !== -1) {
        const block = buffer.slice(0, boundary);
        buffer = buffer.slice(boundary + 2);
        for (const line of block.split("\n")) {
          const event = parseSseLine(line);
          if (event) yield event;
        }
        boundary = buffer.indexOf("\n\n");
      }
    }
    for (const line of buffer.split("\n")) {
      const event = parseSseLine(line);
      if (event) yield event;
    }
  } finally {
    reader.cancel().catch(() => {});
  }
}
