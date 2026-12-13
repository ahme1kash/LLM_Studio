from __future__ import annotations

from fastapi.testclient import TestClient

from app.utils.api_key import API_KEY_HEADER
from tests.conftest import AUTH, TEST_KEY


def test_missing_key_is_rejected(client: TestClient) -> None:
    response = client.post("/api/models", json={})
    assert response.status_code == 401
    assert response.json()["error"]["code"] == "missing_api_key"


def test_blank_header_is_rejected(client: TestClient) -> None:
    response = client.post("/api/models", json={}, headers={API_KEY_HEADER: "   "})
    assert response.status_code == 401
    assert response.json()["error"]["code"] == "missing_api_key"


def test_malformed_key_is_rejected(client: TestClient) -> None:
    response = client.post("/api/models", json={}, headers={API_KEY_HEADER: "abc"})
    assert response.status_code == 400
    assert response.json()["error"]["code"] == "invalid_api_key_format"


def test_key_is_never_echoed_in_responses(client: TestClient, gemini) -> None:
    gemini.list_error = _unauthorized("Rejected key " + TEST_KEY)
    response = client.post("/api/models", json={}, headers=AUTH)
    assert response.status_code == 401
    assert TEST_KEY not in response.text


def test_discovery_runs_with_valid_key(client: TestClient, gemini) -> None:
    response = client.post("/api/models", json={}, headers=AUTH)
    assert response.status_code == 200
    assert response.json()["models"], "expected at least one model"


def _unauthorized(message: str):
    from google.genai import errors

    return errors.ClientError(401, {"error": {"code": 401, "message": message, "status": "UNAUTHENTICATED"}})
