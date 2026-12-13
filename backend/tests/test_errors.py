from __future__ import annotations

import asyncio

import pytest
from google.genai import errors

from app.utils.errors import AppError, map_upstream_error, redact
from app.utils.retry import call_with_retries


def test_redact_removes_the_exact_key() -> None:
    assert redact("token=AIzaSyABCDEFGHIJKLMNOPQRSTUVWXYZ012345", "AIzaSyABCDEFGHIJKLMNOPQRSTUVWXYZ012345") == "token=[redacted]"


def test_redact_removes_key_shaped_strings() -> None:
    cleaned = redact("bad key AIzaSyBcDeFgHiJkLmNoPqRsTuVwXyZ0123456", None)
    assert "AIzaSyBcDeFgHiJkLmNoPqRsTuVwXyZ0123456" not in cleaned


def test_rate_limit_carries_retry_after() -> None:
    exc = errors.ClientError(
        429,
        {
            "error": {
                "code": 429,
                "message": "Quota exceeded",
                "status": "RESOURCE_EXHAUSTED",
                "details": [{"@type": "type.googleapis.com/google.rpc.RetryInfo", "retryDelay": "3.5s"}],
            }
        },
    )
    mapped = map_upstream_error(exc)
    assert mapped.code == "rate_limited"
    assert mapped.retry_after == 3.5
    assert mapped.retryable is True


def test_bad_request_is_not_retryable() -> None:
    exc = errors.ClientError(
        400, {"error": {"code": 400, "message": "Invalid JSON payload", "status": "INVALID_ARGUMENT"}}
    )
    mapped = map_upstream_error(exc)
    assert mapped.code == "invalid_request"
    assert mapped.retryable is False


def test_invalid_key_message_maps_to_credential_error() -> None:
    exc = errors.ClientError(
        400,
        {"error": {"code": 400, "message": "API key not valid. Please pass a valid API key.", "status": "INVALID_ARGUMENT"}},
    )
    mapped = map_upstream_error(exc)
    assert mapped.code == "invalid_api_key"
    assert mapped.retryable is False


def test_timeout_maps_to_gateway_timeout() -> None:
    mapped = map_upstream_error(asyncio.TimeoutError())
    assert mapped.code == "request_timeout"
    assert mapped.http_status == 504


def test_network_failure_maps_to_503() -> None:
    class ConnectError(Exception):
        pass

    mapped = map_upstream_error(ConnectError("connection reset by peer"))
    assert mapped.code == "network_error"
    assert mapped.http_status == 503


def test_unexpected_error_is_internal() -> None:
    mapped = map_upstream_error(RuntimeError("kaboom"))
    assert mapped.code == "internal_error"
    assert mapped.message == "An unexpected error occurred while talking to the model provider."


async def _run_retry(operation, **kwargs):
    return await call_with_retries(
        operation,
        translate=lambda exc: exc if isinstance(exc, AppError) else map_upstream_error(exc),
        **kwargs,
    )


def test_retry_stops_after_max_retries() -> None:
    calls: list[int] = []
    delays: list[float] = []

    async def operation():
        calls.append(1)
        raise AppError("rate_limited", "slow down", http_status=429, retryable=True)

    async def fake_sleep(delay: float) -> None:
        delays.append(delay)

    with pytest.raises(AppError):
        asyncio.run(
            _run_retry(
                operation,
                max_retries=2,
                base_delay=1.0,
                max_delay=8.0,
                sleep=fake_sleep,
            )
        )
    assert len(calls) == 3
    assert len(delays) == 2
    assert all(0.5 <= delay <= 2.0 for delay in delays)


def test_retry_never_retries_non_retryable_errors() -> None:
    calls: list[int] = []

    async def operation():
        calls.append(1)
        raise AppError("invalid_api_key", "no", http_status=401)

    async def fake_sleep(delay: float) -> None:
        raise AssertionError("must not sleep")

    with pytest.raises(AppError):
        asyncio.run(
            _run_retry(operation, max_retries=3, base_delay=0.1, max_delay=1.0, sleep=fake_sleep)
        )
    assert len(calls) == 1


def test_retry_honours_upstream_delay_and_caps_it() -> None:
    delays: list[float] = []

    async def operation():
        raise AppError("rate_limited", "slow", http_status=429, retryable=True, retry_after=60.0)

    async def fake_sleep(delay: float) -> None:
        delays.append(delay)

    with pytest.raises(AppError):
        asyncio.run(
            _run_retry(operation, max_retries=1, base_delay=0.1, max_delay=5.0, sleep=fake_sleep)
        )
    assert delays == [5.0]
