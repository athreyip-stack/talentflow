"""Application configuration.

Values are read from environment variables (optionally via backend/.env) so the
same code runs in development, tests and CI without edits.
"""
from __future__ import annotations

import os
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parents[2]
PROJECT_ROOT = BACKEND_DIR.parent


def _load_dotenv(path: Path) -> None:
    """Minimal .env loader (KEY=VALUE lines) so no extra dependency is needed."""
    if not path.exists():
        return
    for line in path.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        os.environ.setdefault(key.strip(), value.strip().strip('"').strip("'"))


_load_dotenv(BACKEND_DIR / ".env")

APP_NAME = "TalentFlow"
APP_VERSION = "1.0.0"

DATA_DIR = Path(os.getenv("TALENTFLOW_DATA_DIR", str(PROJECT_ROOT / "data")))
IMPORTS_DIR = DATA_DIR / "imports"
SEED_FILE = DATA_DIR / "practice-data.csv"
DICTIONARY_FILE = DATA_DIR / "data-dictionary.csv"
VALIDATION_TEMPLATE_FILE = DATA_DIR / "validation-template.csv"

DATABASE_URL = os.getenv("TALENTFLOW_DATABASE_URL", f"sqlite:///{BACKEND_DIR / 'talentflow.db'}")

CORS_ORIGINS = [
    o.strip()
    for o in os.getenv(
        "TALENTFLOW_CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173"
    ).split(",")
    if o.strip()
]

MAX_UPLOAD_BYTES = int(os.getenv("TALENTFLOW_MAX_UPLOAD_BYTES", str(2 * 1024 * 1024)))
