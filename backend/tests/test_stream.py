from __future__ import annotations

import json

from fastapi.testclient import TestClient

from tests.conftest import AUTH, make_response, make_usage

BODY = {"model": "gemini-3.1-flash-lite", "prompt": "Write a tagline."}


def _events(response) -> list[dict]:
    events = []
    for line in response.text.splitlines():
        if line.startswith("data: "):
            events.append(json.loads(line[len("data: ") :]))
    return events


def test_stream_emits_start_chunks_usage_done(client: TestClient, gemini) -> None:
    gemini.queue_stream(
        [
            make_response(text="Bright ", usage=None),
            make_response(text="beans.", usage=make_usage(4, 3, 7)),
        ]
    )
    response = client.post("/api/generate/stream", json=BODY, headers=AUTH)
    assert response.status_code == 200
    assert response.headers["content-type"].startswith("text/event-stream")

    events = _events(response)
    assert events[0]["type"] == "start"
    assert [e["text"] for e in events if e["type"] == "chunk"] == ["Bright ", "beans."]
    usage_event = next(e for e in events if e["type"] == "usage")
    assert usage_event["usage"]["total_tokens"] == 7
    assert usage_event["finish_reason"] == "STOP"
    assert events[-1]["type"] == "done"


def test_stream_reports_errors_as_events(client: TestClient, gemini) -> None:
    from google.genai import errors

    gemini.queue_stream(
        [
            errors.ClientError(
                403,
                {"error": {"code": 403, "message": "Permission denied", "status": "FORBIDDEN"}},
            )
        ]
    )
    response = client.post("/api/generate/stream", json=BODY, headers=AUTH)
    events = _events(response)
    error_event = next(e for e in events if e["type"] == "error")
    assert error_event["error"]["code"] == "permission_denied"


def test_stream_validation_happens_before_streaming(client: TestClient) -> None:
    response = client.post(
        "/api/generate/stream", json={"model": "", "prompt": ""}, headers=AUTH
    )
    assert response.status_code == 422
    assert response.headers["content-type"].startswith("application/json")


def test_stream_without_key_is_json_401(client: TestClient) -> None:
    response = client.post("/api/generate/stream", json=BODY)
    assert response.status_code == 401
    assert response.json()["error"]["code"] == "missing_api_key"
