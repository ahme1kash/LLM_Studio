"""Error model shared by every route.

Design rules:
* Upstream (Google) errors are translated into a small, stable set of codes the
  frontend can switch on.
* Secrets never leave this module: every message passes through ``redact``.
* Only conditions that can plausibly succeed on retry are marked retryable.
  Invalid credentials and invalid parameters never are.
"""

from __future__ import annotations

import asyncio
import re
from typing import Any

_API_KEY_PATTERNS = (
    re.compile(r"AIza[0-9A-Za-z_\-]{10,}"),
    re.compile(r"(?i)(x-gemini-api-key\s*[:=]\s*)\S+"),
    re.compile(r"(?i)([?&]key=)[^&\s]+"),
)

_RETRY_DELAY_RE = re.compile(r"(\d+(?:\.\d+)?)s")


class AppError(Exception):
    """An error that maps 1:1 onto the JSON error envelope."""

    def __init__(
        self,
        code: str,
        message: str,
        *,
        http_status: int = 400,
        retryable: bool = False,
        retry_after: float | None = None,
        upstream_status: int | None = None,
        details: dict[str, Any] | None = None,
    ) -> None:
        super().__init__(message)
        self.code = code
        self.message = message
        self.http_status = http_status
        self.retryable = retryable
        self.retry_after = retry_after
        self.upstream_status = upstream_status
        self.details = details or {}

    def to_payload(self) -> dict[str, Any]:
        error: dict[str, Any] = {
            "code": self.code,
            "message": self.message,
            "retryable": self.retryable,
        }
        if self.retry_after is not None:
            error["retry_after"] = round(self.retry_after, 3)
        if self.upstream_status is not None:
            error["upstream_status"] = self.upstream_status
        if self.details:
            error["details"] = self.details
        return {"error": error}


def redact(text: str, secret: str | None) -> str:
    """Remove an API key (and key-shaped strings) from any outgoing string."""
    if not text:
        return ""
    cleaned = text
    if secret:
        cleaned = cleaned.replace(secret, "[redacted]")
    for pattern in _API_KEY_PATTERNS:
        cleaned = pattern.sub(lambda m: (m.group(1) if m.groups() else "") + "[redacted]", cleaned)
    return cleaned


def _trim(text: str, limit: int = 320) -> str:
    text = " ".join(text.split())
    return text if len(text) <= limit else text[: limit - 1].rstrip() + "…"


def _status_of(exc: Exception) -> int | None:
    """Pull an HTTP status out of the several shapes the SDK can produce."""
    for attr in ("code", "status_code", "http_status"):
        value = getattr(exc, attr, None)
        if isinstance(value, int) and 100 <= value <= 599:
            return value
    response = getattr(exc, "response", None)
    status = getattr(response, "status_code", None)
    if isinstance(status, int) and 100 <= status <= 599:
        return status
    return None


def _message_of(exc: Exception) -> str:
    for attr in ("message", "detail"):
        value = getattr(exc, attr, None)
        if isinstance(value, str) and value.strip():
            return value
    return str(exc) or exc.__class__.__name__


def _walk_dicts(node: Any, depth: int = 0) -> list[dict[str, Any]]:
    if depth > 4:
        return []
    found: list[dict[str, Any]] = []
    if isinstance(node, dict):
        found.append(node)
        for value in node.values():
            found.extend(_walk_dicts(value, depth + 1))
    elif isinstance(node, (list, tuple)):
        for item in node:
            found.extend(_walk_dicts(item, depth + 1))
    return found


def _retry_after_of(exc: Exception) -> float | None:
    """Honour Google's RetryInfo / Retry-After instructions when present."""
    headers = getattr(getattr(exc, "response", None), "headers", None)
    if headers:
        try:
            raw = headers.get("retry-after")
            if raw is not None:
                return max(0.0, float(raw))
        except (TypeError, ValueError):
            pass

    for item in _walk_dicts(getattr(exc, "details", None)):
        delay = item.get("retryDelay") or item.get("retry_delay")
        if isinstance(delay, str):
            match = _RETRY_DELAY_RE.search(delay)
            if match:
                return float(match.group(1))
        elif isinstance(delay, (int, float)):
            return float(delay)
    return None


def map_upstream_error(exc: Exception, api_key: str | None = None) -> AppError:
    """Translate a google-genai / transport exception into an ``AppError``."""
    if isinstance(exc, AppError):
        exc.message = redact(exc.message, api_key)
        return exc

    if isinstance(exc, (asyncio.TimeoutError, TimeoutError)):
        return AppError(
            "request_timeout",
            "The model did not respond before the request timeout. Try a shorter prompt or retry.",
            http_status=504,
            retryable=True,
        )

    status = _status_of(exc)
    raw_message = _trim(redact(_message_of(exc), api_key))
    lowered = raw_message.lower()

    # google-genai reports an invalid key as 400 INVALID_ARGUMENT. It is still a
    # credential failure: never retry it and never echo the key.
    if "api key not valid" in lowered or "api_key_invalid" in lowered:
        return AppError(
            "invalid_api_key",
            "Google rejected the API key. Check that the key is correct and active in Google AI Studio.",
            http_status=401,
            upstream_status=status or 400,
        )
    if "api key expired" in lowered:
        return AppError(
            "invalid_api_key",
            "The API key has expired. Create a new key in Google AI Studio.",
            http_status=401,
            upstream_status=status or 400,
        )

    if status == 400:
        return AppError(
            "invalid_request",
            f"Google rejected the request: {raw_message}",
            http_status=400,
            upstream_status=400,
        )
    if status == 401:
        return AppError(
            "invalid_api_key",
            "Authentication failed. The API key is missing, revoked or incorrect.",
            http_status=401,
            upstream_status=401,
        )
    if status == 403:
        return AppError(
            "permission_denied",
            "This API key is not permitted to use the requested model or the Generative Language API.",
            http_status=403,
            upstream_status=403,
        )
    if status == 404:
        return AppError(
            "model_not_found",
            "The selected model is not available for this API key. Refresh the model list and choose another.",
            http_status=404,
            upstream_status=404,
        )
    if status == 429:
        return AppError(
            "rate_limited",
            "The Gemini rate limit or quota was exceeded. Wait a moment, then retry.",
            http_status=429,
            retryable=True,
            retry_after=_retry_after_of(exc),
            upstream_status=429,
        )
    if status is not None and 500 <= status <= 599:
        return AppError(
            "upstream_error",
            "Google's service returned an error. This is usually temporary—retry shortly.",
            http_status=502,
            retryable=True,
            retry_after=_retry_after_of(exc),
            upstream_status=status,
        )

    # Transport failures (DNS, TLS, connection reset) carry no status code.
    name = exc.__class__.__name__.lower()
    if status is None and ("connect" in name or "network" in name or "timeout" in lowered):
        return AppError(
            "network_error",
            "Could not reach Google's API. Check your network connection and retry.",
            http_status=503,
            retryable=True,
        )

    return AppError(
        "internal_error",
        "An unexpected error occurred while talking to the model provider.",
        http_status=500,
    )


def invalid_input(message: str, *, field: str | None = None) -> AppError:
    details = {"field": field} if field else None
    return AppError("invalid_request", message, http_status=422, details=details)
