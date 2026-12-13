"""Bring-your-own-key header handling.

The key travels from the browser to this backend in a custom header for the
duration of a single request. It is never written to disk, never logged, never
stored on the client and never included in a response body.
"""

from __future__ import annotations

import re

from .errors import AppError

API_KEY_HEADER = "X-Gemini-API-Key"

_KEY_ALLOWED = re.compile(r"^[A-Za-z0-9_\-\.]{16,256}$")


def extract_api_key(raw_header: str | None) -> str:
    if raw_header is None or not raw_header.strip():
        raise AppError(
            "missing_api_key",
            "No Gemini API key was provided. Add your key in the connection panel to continue.",
            http_status=401,
        )

    key = raw_header.strip()
    if not _KEY_ALLOWED.match(key):
        raise AppError(
            "invalid_api_key_format",
            "The API key format looks wrong. Gemini keys are long alphanumeric strings starting with 'AIza'.",
            http_status=400,
        )
    return key
