from __future__ import annotations

from fastapi.testclient import TestClient

from app.services import gemini_service
from app.services.gemini_service import choose_default_model
from tests.conftest import AUTH, make_model


def test_discovery_filters_non_generation_models(client: TestClient, gemini) -> None:
    gemini.models = [
        make_model("gemini-3.1-flash-lite"),
        make_model("text-embedding-004", actions=("embedContent",)),
        make_model("imagen-4.0", actions=("predict",)),
    ]
    body = client.post("/api/models", json={}, headers=AUTH).json()
    ids = [model["id"] for model in body["models"]]
    assert ids == ["gemini-3.1-flash-lite"]


def test_recommended_prefers_the_hint(client: TestClient, gemini) -> None:
    gemini.models = [make_model("gemini-2.5-flash"), make_model("gemini-3.1-flash-lite")]
    body = client.post("/api/models", json={}, headers=AUTH).json()
    assert body["recommended"] == "gemini-3.1-flash-lite"
    assert body["models"][0]["id"] == "gemini-3.1-flash-lite"
    assert body["models"][0]["is_recommended"] is True


def test_capabilities_follow_model_metadata(client: TestClient, gemini) -> None:
    gemini.models = [make_model("gemini-3.1-flash-lite", top_k=None, thinking=True)]
    model = client.post("/api/models", json={}, headers=AUTH).json()["models"][0]
    assert model["support"]["top_k"] is False
    assert model["support"]["top_p"] is True
    assert model["support"]["thinking"] is True


def test_missing_metadata_falls_back_to_version_heuristic() -> None:
    assert gemini_service.capabilities_for("gemini-2.5-pro").thinking is True
    assert gemini_service.capabilities_for("gemini-3.1-flash-lite").thinking is True
    assert gemini_service.capabilities_for("gemini-1.5-flash").thinking is False


def test_default_model_choice() -> None:
    assert choose_default_model([]) is None
    assert choose_default_model(["gemini-2.5-pro"]) == "gemini-2.5-pro"
    assert (
        choose_default_model(["gemini-2.5-pro", "gemini-2.5-flash"])
        == "gemini-2.5-flash"
    )
    assert (
        choose_default_model(["gemini-2.5-flash", "gemini-3.1-flash-lite"])
        == "gemini-3.1-flash-lite"
    )


def test_discovery_without_text_models_reports_clearly(
    client: TestClient, gemini
) -> None:
    gemini.models = [make_model("text-embedding-004", actions=("embedContent",))]
    response = client.post("/api/models", json={}, headers=AUTH)
    assert response.status_code == 404
    assert response.json()["error"]["code"] == "no_text_models"
