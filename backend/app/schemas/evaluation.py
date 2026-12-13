"""Schemas for LLM-as-a-Judge evaluation."""

from __future__ import annotations

from pydantic import Field, field_validator

from ..config import settings
from .common import CleanStr, StrictModel, Usage

SCALE_MIN = 1
SCALE_MAX = 5


class MetricSpec(StrictModel):
    id: CleanStr = Field(min_length=1, max_length=40, pattern=r"^[a-z][a-z0-9_]*$")
    name: CleanStr = Field(min_length=1, max_length=80)
    guidance: CleanStr | None = Field(default=None, max_length=600)


class EvaluationRequest(StrictModel):
    judge_model: CleanStr = Field(min_length=1, max_length=200)
    prompt: str = Field(min_length=1, max_length=settings.max_prompt_chars)
    response_text: str = Field(
        min_length=1, max_length=settings.max_judge_response_chars
    )
    reference: str | None = Field(
        default=None, max_length=settings.max_reference_chars
    )
    metrics: list[MetricSpec] = Field(
        min_length=1, max_length=settings.max_metrics_per_request
    )
    criteria: dict[str, str] = Field(default_factory=dict)

    @field_validator("metrics")
    @classmethod
    def unique_metric_ids(cls, value: list[MetricSpec]) -> list[MetricSpec]:
        seen: set[str] = set()
        for metric in value:
            if metric.id in seen:
                raise ValueError(f"Duplicate metric id '{metric.id}'.")
            seen.add(metric.id)
        return value

    @field_validator("criteria")
    @classmethod
    def criteria_within_limits(cls, value: dict[str, str]) -> dict[str, str]:
        for key, text in value.items():
            if len(text) > settings.max_rubric_chars:
                raise ValueError(
                    f"Rubric text for '{key}' exceeds {settings.max_rubric_chars} characters."
                )
        return value

    @field_validator("response_text")
    @classmethod
    def response_not_blank(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("The response under evaluation is empty.")
        return value


class MetricScore(StrictModel):
    metric: str
    metric_name: str
    score: int = Field(ge=SCALE_MIN, le=SCALE_MAX)
    rationale: str


class EvaluationResponse(StrictModel):
    model: str
    scores: list[MetricScore]
    usage: Usage = Field(default_factory=Usage)
    latency_ms: float = Field(ge=0)
    warnings: list[str] = Field(default_factory=list)
    created_at: str
