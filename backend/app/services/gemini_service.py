"""Gemini integration.

Every public function takes the caller's API key and builds a client for that
single request. Nothing about the key is cached, logged or returned.

Two deliberate choices are worth calling out:

* Capability gating is derived from live model metadata plus the model id
  (for the thinking controls). Google stays the authority; if a parameter is
  rejected upstream the error is surfaced verbatim instead of being dropped.
* Retries live here, around each upstream call, and only retryable failures are
  retried. Latency therefore measures the full time to a usable answer,
  including any backoff the user actually waited through.
"""

from __future__ import annotations

import asyncio
import inspect
import re
import time
from datetime import datetime, timezone
from typing import Any, AsyncIterator

from google import genai
from google.genai import types

from ..config import settings
from ..schemas.common import ModelInfo, ModelSupport, Usage
from ..schemas.generation import AppliedConfig, GenerationRequest, GenerationResponse
from ..schemas.models import TestConnectionResponse
from ..utils.errors import AppError, map_upstream_error
from ..utils.retry import call_with_retries

CONNECTION_PROMPT = "Reply with exactly one word: ready"

_THINKING_CAPABLE = re.compile(r"gemini-(2\.5|3(\.\d+)?)(\.\d+)?[-.]", re.IGNORECASE)
_NON_TEXT_HINTS = ("embedding", "aqa", "imagen", "veo", "native-audio", "tts")

# Safety-related finish reasons that mean "no text will ever arrive".
_BLOCKING_FINISH_REASONS = {
    "SAFETY",
    "BLOCKLIST",
    "PROHIBITED_CONTENT",
    "SPII",
    "RECITATION",
    "IMAGE_SAFETY",
}

_semaphores: dict[int, asyncio.Semaphore] = {}


def upstream_slot() -> asyncio.Semaphore:
    """Limit concurrent outbound calls per event loop.

    Keyed by loop because pytest and TestClient each run their own loop; a
    module-level semaphore would end up bound to the first loop that used it.
    """
    loop = asyncio.get_running_loop()
    key = id(loop)
    slot = _semaphores.get(key)
    if slot is None:
        slot = asyncio.Semaphore(settings.max_concurrent_upstream)
        _semaphores[key] = slot
    return slot


# ---------------------------------------------------------------------------
# Client + capability helpers
# ---------------------------------------------------------------------------


def build_client(api_key: str) -> genai.Client:
    """Create a per-request client. Tests patch this function."""
    return genai.Client(api_key=api_key, vertexai=False)


def normalize_model_id(raw: str) -> str:
    cleaned = (raw or "").strip()
    return cleaned[len("models/") :] if cleaned.startswith("models/") else cleaned


def supports_thinking(model_id: str) -> bool:
    return bool(_THINKING_CAPABLE.search(normalize_model_id(model_id)))


def capabilities_for(model_id: str, raw_model: Any | None = None) -> ModelSupport:
    """Capabilities the UI should expose for a model.

    Where Google publishes a per-model default (``top_k``, ``top_p``,
    ``temperature``, ``thinking``) that metadata is authoritative. The id-based
    heuristic is only a fallback for fields the listing leaves empty.
    """
    if raw_model is None:
        return ModelSupport(thinking=supports_thinking(model_id))

    thinking_flag = getattr(raw_model, "thinking", None)
    return ModelSupport(
        system_instruction=True,
        temperature=True,
        top_p=getattr(raw_model, "top_p", None) is not None,
        top_k=getattr(raw_model, "top_k", None) is not None,
        max_output_tokens=True,
        stop_sequences=True,
        thinking=bool(thinking_flag) if thinking_flag is not None else supports_thinking(model_id),
        streaming=True,
    )



def _thinking_budget(request: GenerationRequest) -> tuple[int | None, list[str]]:
    warnings: list[str] = []
    if not request.thinking or not request.thinking.enabled:
        return None, warnings
    budget = request.thinking.budget
    if budget is None:
        budget = 1024
        warnings.append(
            "No thinking budget was supplied, so 1024 tokens is used. Adjust the budget to change reasoning depth."
        )
    return budget, warnings


def build_generation_config(request: GenerationRequest) -> tuple[types.GenerateContentConfig, AppliedConfig, list[str]]:
    warnings: list[str] = []
    budget, budget_warnings = _thinking_budget(request)
    warnings.extend(budget_warnings)

    kwargs: dict[str, Any] = {}
    if request.system_instruction:
        kwargs["system_instruction"] = request.system_instruction
    if request.temperature is not None:
        kwargs["temperature"] = request.temperature
    if request.top_p is not None:
        kwargs["top_p"] = request.top_p
    if request.top_k is not None:
        kwargs["top_k"] = request.top_k
    if request.max_output_tokens is not None:
        kwargs["max_output_tokens"] = request.max_output_tokens
    if request.stop_sequences:
        kwargs["stop_sequences"] = list(request.stop_sequences)
    if budget is not None:
        kwargs["thinking_config"] = types.ThinkingConfig(thinking_budget=budget)

    applied = AppliedConfig(
        model=normalize_model_id(request.model),
        temperature=request.temperature,
        top_p=request.top_p,
        top_k=request.top_k,
        max_output_tokens=request.max_output_tokens,
        stop_sequences=list(request.stop_sequences or []),
        system_instruction_present=bool(request.system_instruction),
        thinking_enabled=budget is not None,
        thinking_budget=budget,
    )
    return types.GenerateContentConfig(**kwargs), applied, warnings


# ---------------------------------------------------------------------------
# Response reading
# ---------------------------------------------------------------------------


def read_finish_reason(response: Any) -> str:
    candidates = getattr(response, "candidates", None) or []
    if not candidates:
        feedback = getattr(response, "prompt_feedback", None)
        blocked = getattr(feedback, "block_reason", None) if feedback else None
        return getattr(blocked, "name", None) or (str(blocked) if blocked else "UNKNOWN")
    finish = getattr(candidates[0], "finish_reason", None)
    if finish is None:
        return "UNSPECIFIED"
    return getattr(finish, "name", None) or str(finish).split(".")[-1]


def read_usage(response: Any) -> Usage:
    meta = getattr(response, "usage_metadata", None)
    if meta is None:
        return Usage()
    return Usage(
        input_tokens=getattr(meta, "prompt_token_count", None),
        output_tokens=getattr(meta, "candidates_token_count", None),
        total_tokens=getattr(meta, "total_token_count", None),
        thinking_tokens=getattr(meta, "thoughts_token_count", None),
    )


def read_text(response: Any) -> str:
    try:
        return response.text or ""
    except Exception:  # SDK raises when there are no text parts (e.g. blocked)
        candidates = getattr(response, "candidates", None) or []
        parts = getattr(getattr(candidates[0], "content", None), "parts", None) or []
        collected = "".join(
            getattr(part, "text", "") or "" for part in parts if getattr(part, "text", None)
        )
        return collected


def ensure_non_empty(text: str, finish_reason: str, *, model: str) -> None:
    if text.strip():
        return
    if finish_reason in _BLOCKING_FINISH_REASONS:
        raise AppError(
            "safety_blocked",
            "The response was blocked by Gemini safety filters, so no text was returned. "
            "Adjust the prompt or system instruction and try again.",
            http_status=422,
            details={"finish_reason": finish_reason, "model": model},
        )
    raise AppError(
        "empty_response",
        "The model returned no text. Try a different prompt or increase the maximum output tokens.",
        http_status=422,
        details={"finish_reason": finish_reason, "model": model},
    )


# ---------------------------------------------------------------------------
# Timeouts + retries
# ---------------------------------------------------------------------------


def error_translator(api_key: str):
    return lambda exc: map_upstream_error(exc, api_key)


async def run_upstream_call(operation, api_key: str):
    return await call_with_retries(
        operation,
        translate=error_translator(api_key),
        max_retries=settings.max_retries,
        base_delay=settings.retry_base_delay_seconds,
        max_delay=settings.retry_max_delay_seconds,
    )


async def call_with_timeout(coro):
    try:
        return await asyncio.wait_for(coro, timeout=settings.request_timeout_seconds)
    except asyncio.TimeoutError as exc:
        raise map_upstream_error(exc) from None


# ---------------------------------------------------------------------------
# Public API
# ---------------------------------------------------------------------------


async def discover_models(api_key: str) -> tuple[list[ModelInfo], str | None]:
    client = build_client(api_key)

    def _list() -> list[Any]:
        collected: list[Any] = []
        for model in client.models.list():
            collected.append(model)
        return collected

    async def operation():
        async with upstream_slot():
            return await call_with_timeout(asyncio.to_thread(_list))

    raw_models = await run_upstream_call(operation, api_key)

    models: list[ModelInfo] = []
    for raw in raw_models:
        model_id = normalize_model_id(getattr(raw, "name", "") or "")
        if not model_id:
            continue
        actions = list(getattr(raw, "supported_actions", None) or [])
        if "generateContent" not in actions:
            continue
        if any(hint in model_id.lower() for hint in _NON_TEXT_HINTS):
            continue
        output_limit = getattr(raw, "output_token_limit", None)
        models.append(
            ModelInfo(
                id=model_id,
                display_name=getattr(raw, "display_name", None) or model_id,
                description=getattr(raw, "description", None),
                input_token_limit=getattr(raw, "input_token_limit", None),
                output_token_limit=output_limit,
                supported_actions=actions,
                support=capabilities_for(model_id, raw),
            )
        )

    if not models:
        raise AppError(
            "no_text_models",
            "This API key has no accessible text-generation models. Check that the Generative Language API is enabled for the key's project.",
            http_status=404,
        )

    recommended = choose_default_model([m.id for m in models])
    for model in models:
        model.is_recommended = model.id == recommended
    models.sort(key=lambda m: (not m.is_recommended, m.id))
    return models, recommended


def choose_default_model(model_ids: list[str]) -> str | None:
    """Pick a default from the live list; the hint only breaks ties."""
    if not model_ids:
        return None
    hint = normalize_model_id(settings.default_model_hint).lower()

    def score(model_id: str) -> tuple[int, int, str]:
        lowered = model_id.lower()
        if lowered == hint:
            return (0, 0, lowered)
        if hint and hint in lowered:
            return (1, 0, lowered)
        if "flash" in lowered and "lite" not in lowered:
            return (2, 0, lowered)
        if "flash" in lowered:
            return (3, 0, lowered)
        return (4, 0, lowered)

    return sorted(model_ids, key=score)[0]


async def test_connection(api_key: str, model: str | None) -> TestConnectionResponse:
    model_ids: list[str]
    recommended: str | None
    try:
        infos, recommended = await discover_models(api_key)
        model_ids = [info.id for info in infos]
    except AppError:
        # Listing can be unavailable while generation still works for a model
        # the caller explicitly named, so fall back to the named model.
        if not model:
            raise
        model_ids, recommended = [normalize_model_id(model)], normalize_model_id(model)

    # A named model may be absent from the list (listing can be restricted
    # while generation is allowed), so it is tested as-is.
    requested = normalize_model_id(model) if model else (recommended or model_ids[0])

    client = build_client(api_key)
    started = time.perf_counter()
    request = GenerationRequest(
        model=requested,
        prompt=CONNECTION_PROMPT,
        temperature=0.0,
        max_output_tokens=16,
    )
    config, _, _ = build_generation_config(request)

    async def operation():
        async with upstream_slot():
            return await call_with_timeout(
                client.aio.models.generate_content(
                    model=requested, contents=request.prompt, config=config
                )
            )

    response = await run_upstream_call(operation, api_key)
    latency_ms = round((time.perf_counter() - started) * 1000, 1)
    text = read_text(response).strip()
    finish = read_finish_reason(response)
    ensure_non_empty(text, finish, model=requested)

    return TestConnectionResponse(
        model=requested,
        latency_ms=latency_ms,
        sample_text=text[:200],
        usage=read_usage(response),
        message="Connection verified with a minimal live generation.",
    )


async def generate(api_key: str, request: GenerationRequest) -> GenerationResponse:
    model_id = normalize_model_id(request.model)
    request = request.model_copy(update={"model": model_id})
    config, applied, warnings = build_generation_config(request)
    client = build_client(api_key)

    started = time.perf_counter()

    async def operation():
        async with upstream_slot():
            return await call_with_timeout(
                client.aio.models.generate_content(
                    model=model_id, contents=request.prompt, config=config
                )
            )

    response = await run_upstream_call(operation, api_key)
    latency_ms = round((time.perf_counter() - started) * 1000, 1)
    text = read_text(response)
    finish_reason = read_finish_reason(response)
    ensure_non_empty(text, finish_reason, model=model_id)

    return GenerationResponse(
        model=model_id,
        text=text,
        finish_reason=finish_reason,
        usage=read_usage(response),
        latency_ms=latency_ms,
        applied=applied,
        warnings=warnings,
        created_at=datetime.now(timezone.utc).isoformat(),
    )


async def _open_stream(client: genai.Client, model_id: str, prompt: str, config):
    result = client.aio.models.generate_content_stream(
        model=model_id, contents=prompt, config=config
    )
    if inspect.isawaitable(result):
        result = await result
    return result


async def _close_stream(stream: Any) -> None:
    closer = getattr(stream, "aclose", None)
    if closer is None:
        return
    try:
        await closer()
    except Exception:  # noqa: BLE001 - closing must never mask the real outcome
        pass


async def generate_stream(
    api_key: str, request: GenerationRequest
) -> AsyncIterator[dict[str, Any]]:
    """Yield SSE-ready payloads. The caller is responsible for framing them."""
    model_id = normalize_model_id(request.model)
    request = request.model_copy(update={"model": model_id})
    config, applied, warnings = build_generation_config(request)
    client = build_client(api_key)

    yield {
        "type": "start",
        "model": model_id,
        "applied": applied.model_dump(),
        "warnings": warnings,
    }

    started = time.perf_counter()
    collected: list[str] = []
    finish_reason = "UNKNOWN"
    usage = Usage()
    stream: Any = None

    try:
        async with upstream_slot():
            stream = await call_with_timeout(_open_stream(client, model_id, request.prompt, config))
        iterator = stream.__aiter__()
        while True:
            try:
                chunk = await asyncio.wait_for(
                    anext(iterator), timeout=settings.request_timeout_seconds
                )
            except StopAsyncIteration:
                break
            text = read_text(chunk)
            if text:
                collected.append(text)
                yield {"type": "chunk", "text": text}
            if getattr(chunk, "usage_metadata", None) is not None:
                usage = read_usage(chunk)
            if getattr(chunk, "candidates", None):
                finish_reason = read_finish_reason(chunk)

        full_text = "".join(collected)
        ensure_non_empty(full_text, finish_reason, model=model_id)
        yield {
            "type": "usage",
            "usage": usage.model_dump(),
            "finish_reason": finish_reason,
            "latency_ms": round((time.perf_counter() - started) * 1000, 1),
            "applied": applied.model_dump(),
        }
        yield {"type": "done"}
    except asyncio.CancelledError:
        raise
    except Exception as exc:  # noqa: BLE001 - translated into a typed error event
        error = map_upstream_error(exc, api_key)
        yield {"type": "error", "error": error.to_payload()["error"]}
    finally:
        if stream is not None:
            await _close_stream(stream)
