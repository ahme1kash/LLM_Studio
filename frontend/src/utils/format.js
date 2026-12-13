export function formatNumber(value, fallback = "—") {
  if (value === null || value === undefined || Number.isNaN(value)) return fallback;
  return new Intl.NumberFormat("en-US").format(value);
}

export function formatDecimal(value, digits = 2, fallback = "—") {
  if (value === null || value === undefined || Number.isNaN(value)) return fallback;
  return Number(value).toFixed(digits);
}

export function formatLatency(ms) {
  if (ms === null || ms === undefined || Number.isNaN(ms)) return "—";
  if (ms < 1000) return `${Math.round(ms)} ms`;
  return `${(ms / 1000).toFixed(2)} s`;
}

export function formatTokens(usage, key) {
  return formatNumber(usage?.[key]);
}

export function formatValue(value) {
  if (value === null || value === undefined || value === "") return "Model default";
  return String(value);
}

export function formatStopSequences(sequences) {
  if (!sequences?.length) return "None";
  return sequences
    .map((sequence) => JSON.stringify(sequence).slice(1, -1))
    .join(", ");
}

export function titleCase(value) {
  if (!value) return "";
  return value
    .replace(/_/g, " ")
    .replace(/\b\w/g, (character) => character.toUpperCase());
}

export async function copyText(text) {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return true;
  }
  const area = document.createElement("textarea");
  area.value = text;
  area.setAttribute("readonly", "");
  area.style.position = "fixed";
  area.style.opacity = "0";
  document.body.appendChild(area);
  area.select();
  const copied = document.execCommand("copy");
  document.body.removeChild(area);
  return copied;
}

export function downloadFile(filename, contents, mimeType) {
  const blob = new Blob([contents], { type: mimeType });
  const href = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = href;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(href), 1000);
}

export function timestampLabel(date = new Date()) {
  const pad = (value) => String(value).padStart(2, "0");
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-${pad(
    date.getHours(),
  )}${pad(date.getMinutes())}${pad(date.getSeconds())}`;
}

export function parseNumberList(text, { min = -Infinity, max = Infinity, integer = false } = {}) {
  const values = [];
  const invalid = [];
  for (const chunk of String(text).split(",")) {
    const raw = chunk.trim();
    if (!raw) continue;
    const parsed = Number(raw);
    if (!Number.isFinite(parsed) || parsed < min || parsed > max || (integer && !Number.isInteger(parsed))) {
      invalid.push(raw);
      continue;
    }
    if (!values.includes(parsed)) values.push(parsed);
  }
  return { values, invalid };
}

export function splitStopSequences(text) {
  return String(text)
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
}
