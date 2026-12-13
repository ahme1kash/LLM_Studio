"""Single-response LLM-as-a-Judge evaluation."""

from __future__ import annotations

from fastapi import APIRouter, Depends

from ..schemas.evaluation import EvaluationRequest, EvaluationResponse
from ..services import evaluation_service
from .deps import require_api_key

router = APIRouter(tags=["evaluation"])


@router.post("/evaluate", response_model=EvaluationResponse)
async def evaluate(
    payload: EvaluationRequest,
    api_key: str = Depends(require_api_key),
) -> EvaluationResponse:
    return await evaluation_service.evaluate(api_key, payload)
