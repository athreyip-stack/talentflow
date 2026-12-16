import os
import tempfile
from pathlib import Path

import pytest

_TMP = Path(tempfile.mkdtemp(prefix="talentflow-test-"))
os.environ["TALENTFLOW_DATABASE_URL"] = f"sqlite:///{_TMP / 'test.db'}"

from fastapi.testclient import TestClient  # noqa: E402

from app.database.init_db import init_db  # noqa: E402
from app.main import app  # noqa: E402
from app.services import import_service  # noqa: E402


@pytest.fixture(autouse=True)
def fresh_db(monkeypatch):
    monkeypatch.setattr(import_service, "IMPORTS_DIR", _TMP / "imports")
    init_db(reset=True)
    yield


@pytest.fixture
def client():
    with TestClient(app) as c:
        yield c


def as_role(role: str) -> dict:
    return {"X-Demo-Role": role}
