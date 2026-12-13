"""Schemas for model discovery and the connection test."""

from __future__ import annotations

from pydantic import Field

from .common import CleanStr, ModelInfo, StrictModel, Usage


class DiscoverModelsRequest(StrictModel):
    """Empty body: the API key travels in the request header."""


class DiscoverModelsResponse(StrictModel):
    models: list[ModelInfo] = Field(default_factory=list)
    recommended: str | None = None


class TestConnectionRequest(StrictModel):
    model: CleanStr | None = Field(default=None, max_length=200)


class TestConnectionResponse(StrictModel):
    ok: bool = True
    model: str
    latency_ms: float = Field(ge=0)
    sample_text: str
    usage: Usage = Field(default_factory=Usage)
    message: str = "Connection verified with a minimal live generation."
