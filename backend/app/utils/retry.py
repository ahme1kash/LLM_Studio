"""Bounded exponential backoff for retryable upstream failures.

Only errors explicitly marked ``retryable`` are retried, so invalid credentials,
invalid parameters and validation failures surface immediately. When Google
supplies a retry delay (``RetryInfo`` / ``Retry-After``) it wins, capped by
``max_delay`` so a hostile value cannot stall a request.
"""

from __future__ import annotations

import asyncio
import random
from typing import Awaitable, Callable, TypeVar

from .errors import AppError

T = TypeVar("T")

SleepFn = Callable[[float], Awaitable[None]]
RetryHook = Callable[[AppError, int, float], None]


def _backoff_delay(attempt: int, base_delay: float, max_delay: float) -> float:
    nominal = min(max_delay, base_delay * (2**attempt))
    # Full jitter across the lower half of the window avoids thundering herds
    # while keeping the delay predictable enough to reason about.
    return nominal * random.uniform(0.5, 1.0)


async def call_with_retries(
    operation: Callable[[], Awaitable[T]],
    *,
    translate: Callable[[Exception], AppError],
    max_retries: int,
    base_delay: float,
    max_delay: float,
    sleep: SleepFn = asyncio.sleep,
    on_retry: RetryHook | None = None,
) -> T:
    """Run ``operation``, retrying only retryable ``AppError``s.

    ``max_retries`` counts re-attempts, so a value of 2 means at most 3 calls.
    """
    attempts = max(0, max_retries)
    for attempt in range(attempts + 1):
        try:
            return await operation()
        except Exception as exc:  # noqa: BLE001 - translated below, never swallowed
            error = translate(exc)
            can_retry = error.retryable and attempt < attempts
            if not can_retry:
                raise error from None
            delay = (
                min(max_delay, error.retry_after)
                if error.retry_after is not None
                else _backoff_delay(attempt, base_delay, max_delay)
            )
            delay = max(0.0, min(delay, max_delay))
            if on_retry is not None:
                on_retry(error, attempt + 1, delay)
            await sleep(delay)

    # Unreachable: the loop either returns or raises.
    raise AppError("internal_error", "Retry loop exhausted unexpectedly.", http_status=500)
