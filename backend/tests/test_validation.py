from __future__ import annotations

from fastapi.testclient import TestClient

from tests.conftest import AUTH

BODY = {"model": "gemini-3.1-flash-lite", "prompt": "Hello"}


def test_prompt_is_required(client: TestClient) -> None:
    response = client.post("/api/generate", json={"model": "m"}, headers=AUTH)
    assert response.status_code == 422
    assert response.json()["error"]["code"] == "invalid_request"


def test_blank_prompt_is_rejected(client: TestClient) -> None:
    response = client.post(
        "/api/generate", json={**BODY, "prompt": "   "}, headers=AUTH
    )
    assert response.status_code == 422


def test_overlong_prompt_is_rejected(client: TestClient) -> None:
    response = client.post(
        "/api/generate", json={**BODY, "prompt": "x" * 20_001}, headers=AUTH
    )
    assert response.status_code == 422
    assert "prompt" in response.json()["error"]["message"]


def test_temperature_range_is_enforced(client: TestClient) -> None:
    response = client.post(
        "/api/generate", json={**BODY, "temperature": 2.4}, headers=AUTH
    )
    assert response.status_code == 422


def test_top_p_range_is_enforced(client: TestClient) -> None:
    response = client.post("/api/generate", json={**BODY, "top_p": 0.01}, headers=AUTH)
    assert response.status_code == 422


def test_output_token_cap_is_enforced(client: TestClient) -> None:
    response = client.post(
        "/api/generate", json={**BODY, "max_output_tokens": 100_000}, headers=AUTH
    )
    assert response.status_code == 422


def test_too_many_stop_sequences_is_rejected(client: TestClient) -> None:
    response = client.post(
        "/api/generate",
        json={**BODY, "stop_sequences": [f"s{i}" for i in range(9)]},
        headers=AUTH,
    )
    assert response.status_code == 422


def test_empty_stop_sequence_is_rejected(client: TestClient) -> None:
    response = client.post(
        "/api/generate", json={**BODY, "stop_sequences": [""]}, headers=AUTH
    )
    assert response.status_code == 422


def test_unknown_generation_parameter_is_rejected(client: TestClient) -> None:
    response = client.post(
        "/api/generate", json={**BODY, "seed": 42}, headers=AUTH
    )
    assert response.status_code == 422
    assert "seed" in response.json()["error"]["message"]


def test_thinking_budget_must_fit_output_tokens(client: TestClient) -> None:
    response = client.post(
        "/api/generate",
        json={
            **BODY,
            "max_output_tokens": 512,
            "thinking": {"enabled": True, "budget": 512},
        },
        headers=AUTH,
    )
    assert response.status_code == 422


def test_duplicate_metric_ids_are_rejected(client: TestClient) -> None:
    response = client.post(
        "/api/evaluate",
        json={
            "judge_model": "gemini-3.1-flash-lite",
            "prompt": "p",
            "response_text": "r",
            "metrics": [
                {"id": "clarity", "name": "Clarity"},
                {"id": "clarity", "name": "Clarity again"},
            ],
        },
        headers=AUTH,
    )
    assert response.status_code == 422


def test_validation_errors_do_not_echo_submitted_text(client: TestClient) -> None:
    response = client.post(
        "/api/generate",
        json={**BODY, "prompt": "SECRETMARKER payload", "temperature": 99},
        headers=AUTH,
    )
    assert response.status_code == 422
    assert "SECRETMARKER" not in response.text
