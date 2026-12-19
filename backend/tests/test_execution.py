import base64
import json
import os
from datetime import datetime, timedelta, timezone
from uuid import uuid4

import pytest
from cryptography.exceptions import InvalidTag
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, select
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from warden import execution
from warden.auth import create_capability
from warden.browser import LoginFailed, PolicyViolation
from warden.config import settings
from warden.database import Base, get_db
from warden.main import app
from warden.models import Agent, AuditEvent, Credential
from warden.operations import RecordNotFound
from warden.policies import grant_permission
from warden.vault import (
    CURRENT_KEY_VERSION,
    credential_aad,
    decrypt_credential,
    encrypt_credential,
)

LOGIN = {"username": "demo", "password": "demo-password"}


@pytest.fixture()
def master_key(monkeypatch):
    monkeypatch.setattr(
        settings, "master_encryption_key", base64.b64encode(os.urandom(32)).decode()
    )


@pytest.fixture()
def Session(master_key):
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(engine)
    factory = sessionmaker(bind=engine, autoflush=False)

    def override_get_db():
        db = factory()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    yield factory
    app.dependency_overrides.clear()


@pytest.fixture()
def client(Session):
    return TestClient(app)


def make_token(Session, permissions=(("crm", "read"),), with_credential=True):
    with Session() as db:
        agent = Agent(name=f"agent-{uuid4()}", owner_id="test-owner")
        db.add(agent)
        db.flush()

        token, capability = create_capability(
            db, agent.id, datetime.now(timezone.utc) + timedelta(hours=1)
        )
        for resource, action in permissions:
            grant_permission(db, capability.id, resource, action)

        if with_credential:
            credential_id = uuid4()
            ciphertext, nonce = encrypt_credential(
                json.dumps(LOGIN), credential_aad(credential_id, agent.id)
            )
            db.add(
                Credential(
                    id=credential_id,
                    agent_id=agent.id,
                    provider="mock_crm",
                    ciphertext=ciphertext,
                    nonce=nonce,
                    key_version=CURRENT_KEY_VERSION,
                )
            )

        db.commit()
        return token


def auth(token):
    return {"Authorization": f"Bearer {token}"}


def audit_pairs(Session):
    with Session() as db:
        events = db.scalars(select(AuditEvent)).all()
        return {(e.event_type, e.outcome) for e in events}


def body(operation="crm.get_customer", params=None):
    return {"operation": operation, "params": {"customer_id": 1} if params is None else params}


def test_success_runs_with_decrypted_login_and_hides_secrets(client, Session, monkeypatch):
    calls = []

    def fake_run(op, params, username, password):
        calls.append((op.name, params, username, password))
        return {"name": "Ada Lovelace"}

    monkeypatch.setattr(execution, "run_operation", fake_run)
    token = make_token(Session)

    response = client.post("/executions", json=body(), headers=auth(token))

    assert response.status_code == 200
    assert response.json()["result"] == {"name": "Ada Lovelace"}
    assert calls == [("crm.get_customer", {"customer_id": 1}, "demo", "demo-password")]
    assert "demo-password" not in response.text
    assert {("authorization", "allowed"), ("execution", "success")} <= audit_pairs(Session)


def test_missing_token_is_401(client):
    assert client.post("/executions", json=body()).status_code == 401


def test_missing_permission_is_403_and_browser_not_started(client, Session, monkeypatch):
    called = []
    monkeypatch.setattr(execution, "run_operation", lambda *a: called.append(a))
    token = make_token(Session, permissions=())

    response = client.post("/executions", json=body(), headers=auth(token))

    assert response.status_code == 403
    assert called == []
    assert ("authorization", "denied") in audit_pairs(Session)


def test_read_permission_cannot_run_write_operation(client, Session, monkeypatch):
    called = []
    monkeypatch.setattr(execution, "run_operation", lambda *a: called.append(a))
    token = make_token(Session, permissions=(("crm", "read"),))

    response = client.post(
        "/executions",
        json=body("crm.update_customer_email", {"customer_id": 1, "email": "x@y.com"}),
        headers=auth(token),
    )

    assert response.status_code == 403
    assert called == []


def test_unknown_operation_is_404(client, Session):
    token = make_token(Session)
    response = client.post("/executions", json=body("crm.drop_tables"), headers=auth(token))
    assert response.status_code == 404
    assert ("execution", "rejected") in audit_pairs(Session)


def test_bad_params_are_422(client, Session, monkeypatch):
    monkeypatch.setattr(execution, "run_operation", lambda *a: {})
    token = make_token(Session)
    response = client.post(
        "/executions", json=body(params={"customer_id": "1"}), headers=auth(token)
    )
    assert response.status_code == 422


def test_no_credential_is_409(client, Session, monkeypatch):
    monkeypatch.setattr(execution, "run_operation", lambda *a: {})
    token = make_token(Session, with_credential=False)
    response = client.post("/executions", json=body(), headers=auth(token))
    assert response.status_code == 409


@pytest.mark.parametrize(
    "error, status_code, outcome",
    [
        (PolicyViolation("blocked POST /x"), 403, "blocked"),
        (RecordNotFound("nope"), 404, "failed"),
        (LoginFailed("nope"), 502, "failed"),
        (RuntimeError("boom with demo-password inside"), 500, "failed"),
    ],
)
def test_runner_errors_map_to_status_and_audit(client, Session, monkeypatch, error, status_code, outcome):
    def fake_run(*args):
        raise error

    monkeypatch.setattr(execution, "run_operation", fake_run)
    token = make_token(Session)

    response = client.post("/executions", json=body(), headers=auth(token))

    assert response.status_code == status_code
    assert ("execution", outcome) in audit_pairs(Session)
    assert "demo-password" not in response.text

    with Session() as db:
        dumped = json.dumps([e.details for e in db.scalars(select(AuditEvent)).all()])
    assert "demo-password" not in dumped


def test_ciphertext_is_bound_to_credential_and_agent(master_key):
    credential_id, agent_id = uuid4(), uuid4()
    ciphertext, nonce = encrypt_credential("secret", credential_aad(credential_id, agent_id))

    with pytest.raises(InvalidTag):
        decrypt_credential(
            ciphertext, nonce, credential_aad(credential_id, uuid4()), CURRENT_KEY_VERSION
        )