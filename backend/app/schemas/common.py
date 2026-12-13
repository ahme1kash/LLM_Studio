"""Shared schema primitives."""

from __future__ import annotations

from typing import Annotated, Any

from pydantic import BaseModel, ConfigDict, Field, StringConstraints


CleanStr = Annotated[str, StringConstraints(strip_whitespace=True)]


class StrictModel(BaseModel):
    """Base model that rejects unknown fields.

    Silently dropping an unknown generation parameter would hide a client bug
    and contradict the "never silently ignore parameters" contract.

    Whitespace is not stripped globally: a stop sequence such as ``"\n\n"`` is
    meaningful, so stripping is opted into per field via ``CleanStr``.
    """

    model_config = ConfigDict(extra="forbid")


class Usage(StrictModel):
    """Token usage exactly as reported by the provider.

    ``None`` means the provider did not report that figure. The UI renders an
    em dash for those instead of inventing a number.
    """

    input_tokens: int | None = None
    output_tokens: int | None = None
    total_tokens: int | None = None
    thinking_tokens: int | None = None


class HealthResponse(StrictModel):
    status: str = "ok"
    version: str
    timestamp: str


class ErrorDetail(StrictModel):
    code: str
    message: str
    retryable: bool = False
    retry_after: float | None = None
    upstream_status: int | None = None
    details: dict[str, Any] | None = None


class ErrorResponse(StrictModel):
    error: ErrorDetail


class ModelSupport(StrictModel):
    """Which generation parameters the UI may expose for a model."""

    system_instruction: bool = True
    temperature: bool = True
    top_p: bool = True
    top_k: bool = True
    max_output_tokens: bool = True
    stop_sequences: bool = True
    thinking: bool = False
    streaming: bool = True


class ModelInfo(StrictModel):
    id: str
    display_name: str
    description: str | None = None
    input_token_limit: int | None = None
    output_token_limit: int | None = None
    supported_actions: list[str] = Field(default_factory=list)
    support: ModelSupport = Field(default_factory=ModelSupport)
    is_recommended: bool = False
