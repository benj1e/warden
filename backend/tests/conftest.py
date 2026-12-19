import pytest, base64
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from warden.database import Base, get_db
from warden.main import app
from warden.config import settings
from warden import models

@pytest.fixture(autouse=True)
def test_master_key(monkeypatch):
    monkeypatch.setattr(
        settings, "master_encryption_key", base64.b64encode(b"x" * 32).decode()
    )


@pytest.fixture
def test_engine():
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )

    Base.metadata.create_all(engine)

    yield engine

    Base.metadata.drop_all(engine)
    engine.dispose()


@pytest.fixture
def db_session(test_engine):
    with Session(test_engine) as session:
        yield session


@pytest.fixture
def client(test_engine):
    def override_get_db():
        with Session(test_engine) as session:
            yield session

    app.dependency_overrides[get_db] = override_get_db

    with TestClient(app, headers={"X-Admin-Key": "test-admin-key"}) as test_client:
        yield test_client

    app.dependency_overrides.clear()


@pytest.fixture(autouse=True)
def test_admin_key(monkeypatch):
    monkeypatch.setattr(settings, "admin_api_key", "test-admin-key")