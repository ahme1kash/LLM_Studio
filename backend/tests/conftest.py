"""Shared fixtures.

Every Gemini call is mocked. No test in this suite reaches Google, so running
them never consumes API credits and never needs a real key.
"""

from __future__ import annotations

from dataclasses import replace
from typing import Any

import pytest
from fastapi.testclient import TestClient
from google.genai import types

from app.config import settings
from app.main import app
from app.services import gemini_service
from app.utils.api_key import API_KEY_HEADER

TEST_KEY = "AIzaSyTestKey0123456789abcdefghij"
AUTH = {API_KEY_HEADER: TEST_KEY}


def make_usage(
    prompt: int | None = 5,
    candidates: int | None = 7,
    total: int | None = 12,
    thoughts: int | None = None,
) -> types.GenerateContentResponseUsageMetadata:
    return types.GenerateContentResponseUsageMetadata(
        prompt_token_count=prompt,
        candidates_token_count=candidates,
        total_token_count=total,
        thoughts_token_count=thoughts,
    )


def make_response(
    text: str = "A silver lantern in the dark.",
    finish: types.FinishReason = types.FinishReason.STOP,
    usage: types.GenerateContentResponseUsageMetadata | None = None,
    with_candidate: bool = True,
) -> types.GenerateContentResponse:
    candidates = []
    if with_candidate:
        candidates.append(
            types.Candidate(
                content=types.Content(role="model", parts=[types.Part(text=text)]),
                finish_reason=finish,
            )
        )
    return types.GenerateContentResponse(
        candidates=candidates,
        usage_metadata=usage if usage is not None else make_usage(),
    )


def make_model(
    name: str,
    *,
    actions: tuple[str, ...] = ("generateContent",),
    top_k: int | None = 40,
    top_p: float | None = 0.95,
    thinking: bool | None = True,
    output_limit: int | None = 8_192,
) -> types.Model:
    return types.Model(
        name=f"models/{name}" if not name.startswith("models/") else name,
        display_name=name,
        supported_actions=list(actions),
        input_token_limit=1_048_576,
        output_token_limit=output_limit,
        top_k=top_k,
        top_p=top_p,
        temperature=1.0,
        thinking=thinking,
    )


class FakeGeminiController:
    """Queues responses/errors and records the config each call received."""

    def __init__(self) -> None:
        self.responses: list[Any] = []
        self.calls: list[dict[str, Any]] = []
        self.list_error: Exception | None = None
        self.models: list[types.Model] = [
            make_model("gemini-3.1-flash-lite"),
            make_model("gemini-2.5-flash"),
        ]

    def queue_response(self, **kwargs: Any) -> "FakeGeminiController":
        self.responses.append(make_response(**kwargs))
        return self

    def queue_error(self, error: Exception) -> "FakeGeminiController":
        self.responses.append(error)
        return self

    def queue_stream(self, chunks: list[Any]) -> "FakeGeminiController":
        self.responses.append(chunks)
        return self

    @property
    def call_count(self) -> int:
        return len(self.calls)


class _FakeAioModels:
    def __init__(self, controller: FakeGeminiController) -> None:
        self._controller = controller

    async def generate_content(self, **kwargs: Any) -> Any:
        self._controller.calls.append(kwargs)
        item = self._controller.responses.pop(0)
        if isinstance(item, Exception):
            raise item
        return item

    def generate_content_stream(self, **kwargs: Any):
        self._controller.calls.append(kwargs)
        item = self._controller.responses.pop(0)

        async def generator():
            if isinstance(item, Exception):
                raise item
            for chunk in item:
                if isinstance(chunk, Exception):
                    raise chunk
                yield chunk

        return generator()


class _FakeAio:
    def __init__(self, controller: FakeGeminiController) -> None:
        self.models = _FakeAioModels(controller)


class FakeGeminiClient:
    def __init__(self, controller: FakeGeminiController) -> None:
        self.controller = controller
        self.aio = _FakeAio(controller)
        self.models = _FakeSyncModels(controller)


class _FakeSyncModels:
    def __init__(self, controller: FakeGeminiController) -> None:
        self._controller = controller

    def list(self):
        if self._controller.list_error is not None:
            raise self._controller.list_error
        return iter(list(self._controller.models))


@pytest.fixture
def client() -> TestClient:
    with TestClient(app) as test_client:
        yield test_client


@pytest.fixture
def gemini(monkeypatch: pytest.MonkeyPatch) -> FakeGeminiController:
    controller = FakeGeminiController()

    def fake_build(api_key: str) -> FakeGeminiClient:
        return FakeGeminiClient(controller)

    monkeypatch.setattr(gemini_service, "build_client", fake_build)
    return controller


@pytest.fixture
def fast_retries(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(
        gemini_service,
        "settings",
        replace(
            settings,
            retry_base_delay_seconds=0.0,
            retry_max_delay_seconds=0.0,
            max_retries=2,
        ),
    )
