import pytest
from fastapi.testclient import TestClient

from app.config import Settings
from app.database import Database
from app.main import create_app


@pytest.fixture
def config(tmp_path):
    return Settings(
        db_path=str(tmp_path / "test.db"),
        enable_background_tasks=False,
        seed_default_targets=False,
        frontend_dist=str(tmp_path / "no-dist"),
        request_timeout_seconds=2,
    )


@pytest.fixture
def client(config):
    app = create_app(config)
    with TestClient(app) as c:
        yield c


@pytest.fixture
def db():
    d = Database(":memory:")
    yield d
    d.close()
