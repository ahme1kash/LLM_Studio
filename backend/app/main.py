"""FastAPI application entry point."""

from __future__ import annotations

import logging
from typing import Any

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from .config import settings
from .routes import evaluate, generate, health, models
from .utils.api_key import API_KEY_HEADER
from .utils.errors import AppError

logger = logging.getLogger("llm_studio")

app = FastAPI(
    title="LLM Studio API",
    version=settings.app_version,
    description=(
        "Bring-your-own-key Gemini proxy for LLM Studio. The API key is supplied "
        "per request in the X-Gemini-API-Key header and is never persisted."
    ),
)


app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # Allows all origins
    allow_credentials=False,
    allow_methods=["*"],  # Allows all HTTP methods (GET, POST, etc.)
    allow_headers=["*"],  # Allows all headers
)

app.include_router(health.router, prefix="/api")
app.include_router(models.router, prefix="/api")
app.include_router(generate.router, prefix="/api")
app.include_router(evaluate.router, prefix="/api")


def _field_path(loc: tuple[Any, ...]) -> str:
    return ".".join(
        str(part) for part in loc if part not in ("body", "query", "header")
    )


@app.exception_handler(AppError)
async def handle_app_error(_: Request, exc: AppError) -> JSONResponse:
    return JSONResponse(status_code=exc.http_status, content=exc.to_payload())


@app.exception_handler(RequestValidationError)
async def handle_validation_error(
    _: Request, exc: RequestValidationError
) -> JSONResponse:
    # Rebuilt by hand: FastAPI's default payload echoes the submitted value,
    # which could copy user input straight back into an error response.
    issues = [
        {
            "field": _field_path(tuple(error.get("loc", ()))),
            "message": str(error.get("msg", "Invalid value.")),
        }
        for error in exc.errors()
    ]
    first = issues[0] if issues else {"field": "", "message": "Invalid request."}
    prefix = f"{first['field']}: " if first["field"] else ""
    return JSONResponse(
        status_code=422,
        content={
            "error": {
                "code": "invalid_request",
                "message": f"{prefix}{first['message']}",
                "retryable": False,
                "details": {"issues": issues},
            }
        },
    )


@app.exception_handler(Exception)
async def handle_unexpected(_: Request, exc: Exception) -> JSONResponse:
    logger.error("Unhandled error of type %s", exc.__class__.__name__)
    return JSONResponse(
        status_code=500,
        content={
            "error": {
                "code": "internal_error",
                "message": "The server hit an unexpected error. Try again; if it persists, check the backend logs.",
                "retryable": False,
            }
        },
    )


@app.get("/", include_in_schema=False)
async def root() -> dict[str, str]:
    return {
        "service": "LLM Studio API",
        "version": settings.app_version,
        "docs": "/docs",
        "health": "/api/health",
    }
