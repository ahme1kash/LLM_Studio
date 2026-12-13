import { useRef, useState } from "react";

import { buildGenerationPayload, evaluate, generate } from "@/services/api";

const CONCURRENCY = 3;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function buildExperimentRows({ prompts, temperatures, repetitions }) {
  const rows = [];
  prompts.forEach((prompt, promptIndex) => {
    temperatures.forEach((temperature) => {
      for (let repetition = 0; repetition < repetitions; repetition += 1) {
        rows.push({
          id: `p${promptIndex}-t${temperature}-r${repetition}`,
          promptIndex,
          prompt,
          temperature,
          repetition,
          status: "pending",
          text: null,
          usage: {},
          finishReason: null,
          latencyMs: null,
          scores: null,
          error: null,
          judgeError: null,
        });
      }
    });
  });
  return rows;
}

export function countExperimentCalls({ prompts, temperatures, repetitions }) {
  return prompts.length * temperatures.length * repetitions;
}

export function useExperiment() {
  const [rows, setRows] = useState([]);
  const [phase, setPhase] = useState("idle");
  const [progress, setProgress] = useState({ completed: 0, total: 0 });
  const cancelledRef = useRef(false);
  const controllersRef = useRef(new Map());

  function updateRow(id, patch) {
    setRows((current) => current.map((row) => (row.id === id ? { ...row, ...patch } : row)));
  }

  async function runRow(row, context) {
    updateRow(row.id, {
      status: "running",
      error: null,
      judgeError: null,
      scores: null,
      text: null,
      usage: {},
      finishReason: null,
      latencyMs: null,
    });
    const controller = new AbortController();
    controllersRef.current.set(row.id, controller);
    try {
      const payload = buildGenerationPayload({
        model: context.generationModel,
        systemInstruction: context.system,
        prompt: row.prompt,
        settings: { ...context.settings, temperature: row.temperature },
      });
      const data = await generate({ apiKey: context.apiKey, payload, signal: controller.signal });
      updateRow(row.id, {
        status: "done",
        text: data.text,
        usage: data.usage || {},
        finishReason: data.finish_reason,
        latencyMs: data.latency_ms,
      });

      if (context.metrics.length) {
        try {
          const judgePayload = {
            judge_model: context.judgeModel,
            prompt: row.prompt,
            response_text: data.text,
            metrics: context.metrics.map((metric) => ({
              id: metric.id,
              name: metric.name,
              guidance: metric.description,
            })),
            criteria: Object.fromEntries(
              context.metrics.map((metric) => [
                metric.id,
                context.criteria[metric.id]?.trim() || metric.description,
              ]),
            ),
          };
          if (context.metrics.some((metric) => metric.id === "factual_accuracy")) {
            judgePayload.reference = context.reference;
          }
          const evaluation = await evaluate({
            apiKey: context.apiKey,
            payload: judgePayload,
            signal: controller.signal,
          });
          updateRow(row.id, { scores: evaluation.scores });
        } catch (judgeFailure) {
          if (judgeFailure.name !== "AbortError") {
            updateRow(row.id, { judgeError: judgeFailure });
          }
        }
      }
    } catch (requestError) {
      if (requestError.name === "AbortError") {
        updateRow(row.id, { status: "cancelled" });
      } else {
        updateRow(row.id, { status: "failed", error: requestError });
      }
    } finally {
      controllersRef.current.delete(row.id);
      setProgress((current) =>
        current.total
          ? { ...current, completed: Math.min(current.completed + 1, current.total) }
          : current,
      );
    }
  }

  async function run(context) {
    cancelledRef.current = false;
    const nextRows = buildExperimentRows(context);
    setRows(nextRows);
    setProgress({ completed: 0, total: nextRows.length });
    setPhase("running");

    const queue = [...nextRows];
    const delay = Math.max(0, Number(context.delayMs) || 0);
    const workers = Array.from({ length: Math.min(CONCURRENCY, queue.length) }, async () => {
      while (queue.length && !cancelledRef.current) {
        if (delay) {
          await sleep(delay);
          if (cancelledRef.current) break;
        }
        const row = queue.shift();
        if (!row) break;
        await runRow(row, context);
      }
    });
    await Promise.all(workers);
    setPhase("idle");
  }

  async function retryRow(row, context) {
    if (!row) return;
    setPhase("running");
    await runRow(row, context);
    setPhase("idle");
  }

  function cancel() {
    cancelledRef.current = true;
    controllersRef.current.forEach((controller) => controller.abort());
    controllersRef.current.clear();
    setRows((current) =>
      current.map((row) =>
        row.status === "pending" || row.status === "running"
          ? { ...row, status: "cancelled" }
          : row,
      ),
    );
    setPhase("idle");
  }

  function reset() {
    cancelledRef.current = true;
    controllersRef.current.forEach((controller) => controller.abort());
    controllersRef.current.clear();
    setRows([]);
    setProgress({ completed: 0, total: 0 });
    setPhase("idle");
  }

  return { rows, phase, progress, run, cancel, retryRow, reset };
}
