"""Text generation, buffered and streamed."""

from __future__ import annotations

import asyncio
import json
from typing import Any, AsyncIterator

from fastapi import APIRouter, Depends, Request
from fastapi.responses import StreamingResponse

from ..schemas.generation import GenerationRequest, GenerationResponse
from ..services import gemini_service
from .deps import require_api_key

router = APIRouter(prefix="/generate", tags=["generation"])


def _sse(payload: dict[str, Any]) -> str:
    return f"data: {json.dumps(payload, ensure_ascii=False)}\n\n"


@router.post("", response_model=GenerationResponse)
async def generate(
    payload: GenerationRequest,
    api_key: str = Depends(require_api_key),
) -> GenerationResponse:
    return await gemini_service.generate(api_key, payload)


@router.post("/stream")
async def generate_stream(
    payload: GenerationRequest,
    request: Request,
    api_key: str = Depends(require_api_key),
) -> StreamingResponse:
    async def events() -> AsyncIterator[str]:
        try:
            async for event in gemini_service.generate_stream(api_key, payload):
                if await request.is_disconnected():
                    break
                yield _sse(event)
        except asyncio.CancelledError:
            raise

    return StreamingResponse(
        events(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache, no-transform",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )
