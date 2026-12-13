"""Model discovery and connection verification."""

from __future__ import annotations

from fastapi import APIRouter, Depends

from ..schemas.models import (
    DiscoverModelsRequest,
    DiscoverModelsResponse,
    TestConnectionRequest,
    TestConnectionResponse,
)
from ..services import gemini_service
from .deps import require_api_key

router = APIRouter(tags=["models"])


@router.post("/models", response_model=DiscoverModelsResponse)
async def discover_models(
    payload: DiscoverModelsRequest,
    api_key: str = Depends(require_api_key),
) -> DiscoverModelsResponse:
    models, recommended = await gemini_service.discover_models(api_key)
    return DiscoverModelsResponse(models=models, recommended=recommended)


@router.post("/test-connection", response_model=TestConnectionResponse)
async def test_connection(
    payload: TestConnectionRequest,
    api_key: str = Depends(require_api_key),
) -> TestConnectionResponse:
    return await gemini_service.test_connection(api_key, payload.model)
