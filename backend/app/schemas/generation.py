"""Schemas for text generation (buffered and streamed)."""

from __future__ import annotations

from typing import Literal

from pydantic import Field, field_validator, model_validator

from ..config import settings
from .common import CleanStr, StrictModel, Usage

_ESCAPES = (("\\n", "\n"), ("\\r", "\r"), ("\\t", "\t"), ("\\\\", "\\"))


def normalize_stop_sequence(value: str) -> str:
    """Turn escaped textual sequences into the characters they represent."""
    result = value
    for escaped, real in _ESCAPES:
        result = result.replace(escaped, real)
    return result


class ThinkingSettings(StrictModel):
    enabled: bool = False
    budget: int | None = Field(default=None, ge=0, le=32_768)


class GenerationRequest(StrictModel):
    model: CleanStr = Field(min_length=1, max_length=200)
    prompt: str = Field(min_length=1, max_length=settings.max_prompt_chars)
    system_instruction: str | None = Field(
        default=None, max_length=settings.max_system_instruction_chars
    )
    temperature: float | None = Field(default=None, ge=0.0, le=2.0)
    top_p: float | None = Field(default=None, ge=0.05, le=1.0)
    top_k: int | None = Field(default=None, ge=1, le=settings.max_top_k)
    max_output_tokens: int | None = Field(
        default=None,
        ge=settings.min_output_tokens,
        le=settings.max_output_tokens,
    )
    stop_sequences: list[str] | None = Field(
        default=None, max_length=settings.max_stop_sequences
    )
    thinking: ThinkingSettings | None = None

    @field_validator("prompt")
    @classmethod
    def prompt_not_blank(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("Prompt must contain non-whitespace characters.")
        return value

    @field_validator("system_instruction")
    @classmethod
    def system_instruction_optional(cls, value: str | None) -> str | None:
        if value is None:
            return None
        stripped = value.strip()
        return stripped or None

    @field_validator("stop_sequences")
    @classmethod
    def normalize_and_check_stops(cls, value: list[str] | None) -> list[str] | None:
        if not value:
            return None
        normalized: list[str] = []
        for raw in value:
            sequence = normalize_stop_sequence(raw)
            if not sequence:
                raise ValueError("Stop sequences cannot be empty strings.")
            if len(sequence) > settings.max_stop_sequence_chars:
                raise ValueError(
                    f"Each stop sequence must be at most {settings.max_stop_sequence_chars} characters."
                )
            if sequence not in normalized:
                normalized.append(sequence)
        return normalized

    @model_validator(mode="after")
    def thinking_requires_budget_sanity(self) -> "GenerationRequest":
        if self.thinking and self.thinking.budget is not None:
            if self.max_output_tokens is not None and self.thinking.budget >= self.max_output_tokens:
                raise ValueError(
                    "Thinking budget must be smaller than the maximum output tokens."
                )
        return self


class AppliedConfig(StrictModel):
    """The exact configuration forwarded to the provider for this call."""

    model: str
    temperature: float | None = None
    top_p: float | None = None
    top_k: int | None = None
    max_output_tokens: int | None = None
    stop_sequences: list[str] = Field(default_factory=list)
    system_instruction_present: bool = False
    thinking_enabled: bool = False
    thinking_budget: int | None = None


class GenerationResponse(StrictModel):
    model: str
    text: str
    finish_reason: str
    usage: Usage = Field(default_factory=Usage)
    latency_ms: float = Field(ge=0)
    applied: AppliedConfig
    warnings: list[str] = Field(default_factory=list)
    created_at: str


class StreamChunk(StrictModel):
    """Server-sent event payloads used by ``/api/generate/stream``."""

    type: Literal["start", "chunk", "usage", "error", "done"]
    text: str | None = None
    model: str | None = None
    finish_reason: str | None = None
    usage: Usage | None = None
    latency_ms: float | None = None
    applied: AppliedConfig | None = None
    warnings: list[str] = Field(default_factory=list)
    error: dict | None = None
