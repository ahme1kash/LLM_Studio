"""Shared route dependencies."""

from __future__ import annotations

from fastapi import Header

from ..utils.api_key import API_KEY_HEADER, extract_api_key


async def require_api_key(
    x_gemini_api_key: str | None = Header(default=None, alias=API_KEY_HEADER),
) -> str:
    return extract_api_key(x_gemini_api_key)
