from fastapi import Depends, FastAPI
from fastapi.testclient import TestClient
from datetime import datetime, timedelta, timezone
from uuid import UUID
from sqlalchemy import select
from sqlalchemy.orm import Session
import base64

from warden.auth import hash_token
from warden.models import Capability
from warden.database import get_db
from warden.policies import require_permission
from warden.config import settings
from warden.models import Credential
from warden.vault import decrypt_credential, credential_aad


def test_register_agent(client):
    response = client.post(
        "/agents",
        json={
            "name": "Research Assistant",
            "description": "Reads customer records",
        },
    )

    assert response.status_code == 201

    data = response.json()
    assert data["name"] == "Research Assistant"
    assert data["description"] == "Reads customer records"
    assert data["status"] == "active"
    assert "id" in data


def test_register_duplicate_agent(client):
    payload = {"name": "Research Assistant"}

    first = client.post("/agents", json=payload)
    second = client.post("/agents", json=payload)

    assert first.status_code == 201
    assert second.status_code == 409


def test_issue_capability(client, db_session):
    # Register an agent first.
    agent_response = client.post(
        "/agents",
        json={"name": "Test Agent"},
    )

    agent_id = agent_response.json()["id"]

    # Issue a capability.
    expiry = datetime.now(timezone.utc) + timedelta(days=1)

    response = client.post(
        f"/agents/{agent_id}/capabilities",
        json={"expires_at": expiry.isoformat()},
    )

    assert response.status_code == 201

    data = response.json()

    assert data["agent_id"] == agent_id
    assert data["token"]
    assert "token_hash" not in data

    # Verify that only the hash is stored in the database.
    capability = db_session.scalar(
        select(Capability).where(Capability.id == UUID(data["id"]))
    )

    assert capability is not None
    assert capability.token_hash == hash_token(data["token"])
    assert capability.token_hash != data["token"]


def create_test_capability(client):
    agent_response = client.post(
        "/agents",
        json={"name": "Security Test Agent"},
    )
    assert agent_response.status_code == 201

    agent_id = agent_response.json()["id"]

    expiry = datetime.now(timezone.utc) + timedelta(days=1)

    capability_response = client.post(
        f"/agents/{agent_id}/capabilities",
        json={"expires_at": expiry.isoformat()},
    )
    assert capability_response.status_code == 201

    return agent_id, capability_response.json()


def test_valid_token_authenticates(client):
    _, capability = create_test_capability(client)

    response = client.get(
        "/agent/me",
        headers={"Authorization": f"Bearer {capability['token']}"},
    )

    assert response.status_code == 200


def test_revoked_token_is_rejected(client):
    _, capability = create_test_capability(client)

    revoke_response = client.patch(f"/capabilities/{capability['id']}/revoke")
    assert revoke_response.status_code == 200

    response = client.get(
        "/agent/me",
        headers={"Authorization": f"Bearer {capability['token']}"},
    )

    assert response.status_code == 401


def test_expired_token_is_rejected(client, db_session):
    _, capability_data = create_test_capability(client)

    capability = db_session.get(
        Capability,
        UUID(capability_data["id"]),
    )

    capability.expires_at = datetime.now(timezone.utc) - timedelta(minutes=1)
    db_session.commit()

    response = client.get(
        "/agent/me",
        headers={"Authorization": f"Bearer {capability_data['token']}"},
    )

    assert response.status_code == 401


def test_inactive_agent_token_is_rejected(client):
    agent_id, capability = create_test_capability(client)

    update_response = client.patch(
        f"/agents/{agent_id}",
        json={"status": "inactive"},
    )
    assert update_response.status_code == 200

    response = client.get(
        "/agent/me",
        headers={"Authorization": f"Bearer {capability['token']}"},
    )

    assert response.status_code == 401


def create_protected_test_client(test_engine):
    test_app = FastAPI()

    @test_app.get("/customers")
    def read_customers(
        capability=Depends(require_permission("customer", "read")),
    ):
        return {"message": "Customers retrieved"}

    @test_app.delete("/customers")
    def delete_customers(
        capability=Depends(require_permission("customer", "delete")),
    ):
        return {"message": "Customers deleted"}

    def override_get_db():
        with Session(test_engine) as session:
            yield session

    test_app.dependency_overrides[get_db] = override_get_db

    return TestClient(test_app)


def test_agent_can_access_permitted_resource(client, test_engine):
    _, capability = create_test_capability(client)

    permission_response = client.post(
        f"/capabilities/{capability['id']}/permissions",
        json={"resource": "customer", "action": "read"},
    )
    assert permission_response.status_code == 201

    protected_client = create_protected_test_client(test_engine)

    response = protected_client.get(
        "/customers",
        headers={"Authorization": f"Bearer {capability['token']}"},
    )

    assert response.status_code == 200


def test_agent_cannot_access_unpermitted_resource(client, test_engine):
    _, capability = create_test_capability(client)

    permission_response = client.post(
        f"/capabilities/{capability['id']}/permissions",
        json={"resource": "customer", "action": "read"},
    )
    assert permission_response.status_code == 201

    protected_client = create_protected_test_client(test_engine)

    response = protected_client.delete(
        "/customers",
        headers={"Authorization": f"Bearer {capability['token']}"},
    )

    assert response.status_code == 403


def test_create_credential_is_encrypted(client, db_session, monkeypatch):
    # Use a dedicated test key rather than relying on the local .env.
    test_key = base64.b64encode(b"x" * 32).decode()
    monkeypatch.setattr(settings, "master_encryption_key", test_key)

    agent_response = client.post(
        "/agents",
        json={"name": "Credential Test Agent"},
    )
    agent_id = agent_response.json()["id"]

    secret = "demo-password-123"

    response = client.post(
        f"/agents/{agent_id}/credentials",
        json={
            "provider": "mock-crm",
            "secret": secret,
        },
    )

    assert response.status_code == 201

    data = response.json()

    # Sensitive values must never appear in the API response.
    assert "secret" not in data
    assert "ciphertext" not in data
    assert "nonce" not in data

    # Retrieve the stored credential.
    credential = db_session.get(Credential, UUID(data["id"]))

    assert credential is not None
    assert credential.ciphertext != secret.encode("utf-8")

    # Verify Warden can decrypt it internally.
    decrypted = decrypt_credential(
        credential.ciphertext,
        credential.nonce,
        credential_aad(credential.id, credential.agent_id),
        credential.key_version,
    )

    assert decrypted == secret


def test_list_credentials_does_not_expose_secrets(client, monkeypatch):
    test_key = base64.b64encode(b"x" * 32).decode()
    monkeypatch.setattr(settings, "master_encryption_key", test_key)

    agent_response = client.post(
        "/agents",
        json={"name": "Credential Listing Agent"},
    )
    agent_id = agent_response.json()["id"]

    client.post(
        f"/agents/{agent_id}/credentials",
        json={
            "provider": "mock-crm",
            "secret": "private-demo-secret",
        },
    )

    response = client.get(f"/agents/{agent_id}/credentials")

    assert response.status_code == 200
    assert len(response.json()) == 1

    credential_data = response.json()[0]

    assert credential_data["provider"] == "mock-crm"
    assert "secret" not in credential_data
    assert "ciphertext" not in credential_data
    assert "nonce" not in credential_data


def test_delete_credential(client):
    agent_response = client.post(
        "/agents",
        json={"name": "Credential Deletion Agent"},
    )
    agent_id = agent_response.json()["id"]

    create_response = client.post(
        f"/agents/{agent_id}/credentials",
        json={
            "provider": "mock-crm",
            "secret": "temporary-secret",
        },
    )

    credential_id = create_response.json()["id"]

    delete_response = client.delete(f"/credentials/{credential_id}")

    assert delete_response.status_code == 204

    list_response = client.get(f"/agents/{agent_id}/credentials")

    assert list_response.status_code == 200
    assert list_response.json() == []


def test_missing_token_is_rejected(client):
    response = client.get("/agent/me")

    assert response.status_code == 401
    assert response.headers["www-authenticate"] == "Bearer"


def test_agent_name_cannot_be_empty(client):
    response = client.post(
        "/agents",
        json={"name": "   "},
    )

    assert response.status_code == 422


def test_agent_status_must_be_valid(client):
    agent = client.post(
        "/agents",
        json={"name": "Validation Agent"},
    )

    response = client.patch(
        f"/agents/{agent.json()['id']}",
        json={"status": "admin"},
    )

    assert response.status_code == 422


def test_capability_rejects_timezone_naive_expiry(client):
    agent = client.post(
        "/agents",
        json={"name": "Timezone Test Agent"},
    )

    response = client.post(
        f"/agents/{agent.json()['id']}/capabilities",
        json={"expires_at": "2027-01-01T12:00:00"},
    )

    assert response.status_code == 422


def test_permission_rejects_empty_resource(client):
    agent_id, capability = create_test_capability(client)

    response = client.post(
        f"/capabilities/{capability['id']}/permissions",
        json={"resource": "   ", "action": "read"},
    )

    assert response.status_code == 422


def test_permission_rejects_empty_action(client):
    _, capability = create_test_capability(client)

    response = client.post(
        f"/capabilities/{capability['id']}/permissions",
        json={"resource": "customer", "action": "   "},
    )

    assert response.status_code == 422
