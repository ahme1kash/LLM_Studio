"""Application configuration.

Every value is read from the environment so the same image can be deployed to
Render (or any container host) without code changes. Defaults are chosen to be
safe for a local, single-user deployment.
"""

from __future__ import annotations

import os
from dataclasses import dataclass


def _env_str(name: str, default: str) -> str:
    value = os.getenv(name)
    return value.strip() if value and value.strip() else default


def _env_int(name: str, default: int) -> int:
    raw = os.getenv(name, "").strip()
    if not raw:
        return default
    try:
        return int(raw)
    except ValueError:
        return default


def _env_float(name: str, default: float) -> float:
    raw = os.getenv(name, "").strip()
    if not raw:
        return default
    try:
        return float(raw)
    except ValueError:
        return default


def _env_csv(name: str, default: tuple[str, ...]) -> tuple[str, ...]:
    raw = os.getenv(name, "").strip()
    if not raw:
        return default
    items = tuple(part.strip() for part in raw.split(",") if part.strip())
    return items or default


@dataclass(frozen=True)
class Settings:
    """Runtime settings. Frozen so a request can never mutate global limits."""

    # Transport / CORS -------------------------------------------------------
    allowed_origins: tuple[str, ...] = (
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    )

    # Default model preference. This is only a *sorting hint* used to pick a
    # sensible default from the live model list; it is never required to exist.
    default_model_hint: str = "gemini-3.1-flash-lite"

    # Input limits -----------------------------------------------------------
    max_prompt_chars: int = 20_000
    max_system_instruction_chars: int = 20_000
    max_reference_chars: int = 20_000
    max_stop_sequences: int = 8
    max_stop_sequence_chars: int = 100
    max_judge_response_chars: int = 30_000
    min_output_tokens: int = 1
    max_output_tokens: int = 8_192
    max_top_k: int = 200

    # Dataset limits (evaluation) -------------------------------------------
    max_dataset_prompts: int = 50
    max_temperature_values: int = 8
    max_repetitions: int = 5
    max_metrics_per_request: int = 6
    max_rubric_chars: int = 2_000

    # Upstream behaviour -----------------------------------------------------
    request_timeout_seconds: float = 120.0
    connect_timeout_seconds: float = 15.0
    max_concurrent_upstream: int = 4
    max_retries: int = 2
    retry_base_delay_seconds: float = 0.7
    retry_max_delay_seconds: float = 8.0

    # Bookkeeping ------------------------------------------------------------
    app_version: str = "1.0.0"

    @classmethod
    def from_env(cls) -> "Settings":
        defaults = cls()
        return cls(
            allowed_origins=_env_csv("ALLOWED_ORIGINS", defaults.allowed_origins),
            default_model_hint=_env_str(
                "DEFAULT_MODEL_HINT", defaults.default_model_hint
            ),
            max_prompt_chars=_env_int("MAX_PROMPT_CHARS", defaults.max_prompt_chars),
            max_system_instruction_chars=_env_int(
                "MAX_SYSTEM_INSTRUCTION_CHARS", defaults.max_system_instruction_chars
            ),
            max_reference_chars=_env_int(
                "MAX_REFERENCE_CHARS", defaults.max_reference_chars
            ),
            max_dataset_prompts=_env_int(
                "MAX_DATASET_PROMPTS", defaults.max_dataset_prompts
            ),
            max_temperature_values=_env_int(
                "MAX_TEMPERATURE_VALUES", defaults.max_temperature_values
            ),
            max_repetitions=_env_int("MAX_REPETITIONS", defaults.max_repetitions),
            request_timeout_seconds=_env_float(
                "REQUEST_TIMEOUT_SECONDS", defaults.request_timeout_seconds
            ),
            connect_timeout_seconds=_env_float(
                "CONNECT_TIMEOUT_SECONDS", defaults.connect_timeout_seconds
            ),
            max_concurrent_upstream=_env_int(
                "MAX_CONCURRENT_UPSTREAM", defaults.max_concurrent_upstream
            ),
            max_retries=_env_int("MAX_RETRIES", defaults.max_retries),
            retry_base_delay_seconds=_env_float(
                "RETRY_BASE_DELAY_SECONDS", defaults.retry_base_delay_seconds
            ),
            retry_max_delay_seconds=_env_float(
                "RETRY_MAX_DELAY_SECONDS", defaults.retry_max_delay_seconds
            ),
            app_version=_env_str("APP_VERSION", defaults.app_version),
        )


settings = Settings.from_env()
