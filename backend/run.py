"""Development launcher that works from any directory and any interpreter."""

from __future__ import annotations

import os
import sys
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent


def venv_python() -> Path:
    if os.name == "nt":
        return BACKEND_DIR / ".venv" / "Scripts" / "python.exe"
    return BACKEND_DIR / ".venv" / "bin" / "python"


def ensure_environment() -> None:
    interpreter = venv_python()
    if interpreter.exists() and Path(sys.executable).resolve() != interpreter.resolve():
        os.execv(
            str(interpreter),
            [str(interpreter), str(Path(__file__).resolve()), *sys.argv[1:]],
        )
    try:
        import google.genai  # noqa: F401
        import uvicorn  # noqa: F401
    except ImportError as error:
        requirements = BACKEND_DIR / "requirements.txt"
        raise SystemExit(
            f"Backend dependencies are missing from {sys.executable}.\n"
            f"Install them with:\n  {interpreter} -m pip install -r {requirements}"
        ) from error


def main() -> None:
    ensure_environment()
    os.chdir(BACKEND_DIR)
    sys.path.insert(0, str(BACKEND_DIR))

    import uvicorn

    uvicorn.run(
        "app.main:app",
        host="127.0.0.1",
        port=8000,
        reload=True,
        reload_dirs=[str(BACKEND_DIR)],
    )


if __name__ == "__main__":
    main()
