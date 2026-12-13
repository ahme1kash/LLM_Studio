from __future__ import annotations

from fastapi.testclient import TestClient
from google.genai import errors

from tests.conftest import AUTH, TEST_KEY, make_response, make_usage

GENERATE_BODY = {"model": "gemini-3.1-flash-lite", "prompt": "Describe the moon."}


def _client_error(status: int, message: str, details: list | None = None):
    payload = {"error": {"code": status, "message": message, "status": "ERROR"}}
    if details:
        payload["error"]["details"] = details
    return errors.ClientError(status, payload)


def test_generate_returns_real_metadata(client: TestClient, gemini) -> None:
    gemini.queue_response(
        text="The moon is a silver lantern.",
        usage=make_usage(prompt=11, candidates=9, total=20, thoughts=3),
    )
    response = client.post("/api/generate", json=GENERATE_BODY, headers=AUTH)
    assert response.status_code == 200
    body = response.json()
    assert body["text"] == "The moon is a silver lantern."
    assert body["usage"] == {
        "input_tokens": 11,
        "output_tokens": 9,
        "total_tokens": 20,
        "thinking_tokens": 3,
    }
    assert body["finish_reason"] == "STOP"
    assert body["latency_ms"] >= 0
    assert body["applied"]["model"] == "gemini-3.1-flash-lite"


def test_generate_maps_missing_usage_to_null(client: TestClient, gemini) -> None:
    gemini.queue_response(text="Hello", usage=None)
    # A response object without usage metadata must not invent token counts.
    from google.genai import types

    gemini.responses[-1] = types.GenerateContentResponse(
        candidates=[
            types.Candidate(
                content=types.Content(role="model", parts=[types.Part(text="Hello")]),
                finish_reason=types.FinishReason.STOP,
            )
        ]
    )
    body = client.post("/api/generate", json=GENERATE_BODY, headers=AUTH).json()
    assert body["usage"]["input_tokens"] is None
    assert body["usage"]["total_tokens"] is None


def test_stop_sequences_are_normalized_and_forwarded(client: TestClient, gemini) -> None:
    gemini.queue_response()
    response = client.post(
        "/api/generate",
        json={**GENERATE_BODY, "stop_sequences": ["END", "\\n\\n"]},
        headers=AUTH,
    )
    assert response.status_code == 200
    forwarded = gemini.calls[-1]["config"].stop_sequences
    assert forwarded == ["END", "\n\n"]
    assert response.json()["applied"]["stop_sequences"] == ["END", "\n\n"]


def test_invalid_credentials_are_reported_as_401(client: TestClient, gemini) -> None:
    gemini.queue_error(_client_error(401, "API key not valid. Please pass a valid API key."))
    response = client.post("/api/generate", json=GENERATE_BODY, headers=AUTH)
    assert response.status_code == 401
    error = response.json()["error"]
    assert error["code"] == "invalid_api_key"
    assert error["retryable"] is False


def test_invalid_credentials_are_not_retried(
    client: TestClient, gemini, fast_retries
) -> None:
    gemini.queue_error(_client_error(401, "Request had invalid authentication credentials."))
    client.post("/api/generate", json=GENERATE_BODY, headers=AUTH)
    assert gemini.call_count == 1


def test_permission_denied_is_403(client: TestClient, gemini) -> None:
    gemini.queue_error(_client_error(403, "Caller does not have permission"))
    response = client.post("/api/generate", json=GENERATE_BODY, headers=AUTH)
    assert response.status_code == 403
    assert response.json()["error"]["code"] == "permission_denied"


def test_unknown_model_is_404(client: TestClient, gemini) -> None:
    gemini.queue_error(_client_error(404, "models/nope is not found"))
    response = client.post("/api/generate", json=GENERATE_BODY, headers=AUTH)
    assert response.status_code == 404
    assert response.json()["error"]["code"] == "model_not_found"


def test_rate_limit_is_retried_with_upstream_delay(
    client: TestClient, gemini, fast_retries
) -> None:
    gemini.queue_error(
        _client_error(
            429,
            "You exceeded your current quota",
            details=[
                {
                    "@type": "type.googleapis.com/google.rpc.RetryInfo",
                    "retryDelay": "1s",
                }
            ],
        )
    )
    gemini.queue_response(text="Recovered after one retry.")
    response = client.post("/api/generate", json=GENERATE_BODY, headers=AUTH)
    assert response.status_code == 200
    assert response.json()["text"] == "Recovered after one retry."
    assert gemini.call_count == 2


def test_rate_limit_exhaustion_is_429(
    client: TestClient, gemini, fast_retries
) -> None:
    for _ in range(3):
        gemini.queue_error(
            _client_error(
                429,
                "Quota exceeded",
                details=[{"@type": "type.googleapis.com/google.rpc.RetryInfo", "retryDelay": "0s"}],
            )
        )
    response = client.post("/api/generate", json=GENERATE_BODY, headers=AUTH)
    assert response.status_code == 429
    error = response.json()["error"]
    assert error["code"] == "rate_limited"
    assert error["retryable"] is True
    assert gemini.call_count == 3


def test_server_error_maps_to_502(client: TestClient, gemini, fast_retries) -> None:
    for _ in range(3):
        gemini.queue_error(_client_error(500, "Internal error encountered."))
    response = client.post("/api/generate", json=GENERATE_BODY, headers=AUTH)
    assert response.status_code == 502
    assert response.json()["error"]["code"] == "upstream_error"


def test_safety_block_is_reported(client: TestClient, gemini) -> None:
    from google.genai import types

    gemini.responses.append(
        types.GenerateContentResponse(
            candidates=[
                types.Candidate(
                    content=types.Content(role="model", parts=[]),
                    finish_reason=types.FinishReason.SAFETY,
                )
            ]
        )
    )
    response = client.post("/api/generate", json=GENERATE_BODY, headers=AUTH)
    assert response.status_code == 422
    body = response.json()["error"]
    assert body["code"] == "safety_blocked"
    assert body["details"]["finish_reason"] == "SAFETY"


def test_empty_response_is_reported(client: TestClient, gemini) -> None:
    gemini.queue_response(text="   ")
    response = client.post("/api/generate", json=GENERATE_BODY, headers=AUTH)
    assert response.status_code == 422
    assert response.json()["error"]["code"] == "empty_response"


def test_key_never_appears_in_generation_errors(client: TestClient, gemini) -> None:
    gemini.queue_error(_client_error(400, f"Bad request for key {TEST_KEY}"))
    response = client.post("/api/generate", json=GENERATE_BODY, headers=AUTH)
    assert response.status_code == 400
    assert TEST_KEY not in response.text
