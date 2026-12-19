import base64
from contextlib import contextmanager
from datetime import datetime, timedelta, timezone

import pytest

from warden.config import settings
from warden.identity import get_owner_id
from warden.main import app


@pytest.fixture(autouse=True)
def master_key(monkeypatch):
    monkeypatch.setattr(
        settings, "master_encryption_key", base64.b64encode(b"k" * 32).decode()
    )


@contextmanager
def as_user(user_id):
    app.dependency_overrides[get_owner_id] = lambda: user_id
    try:
        yield
    finally:
        app.dependency_overrides.pop(get_owner_id, None)


def expiry():
    return (datetime.now(timezone.utc) + timedelta(days=1)).isoformat()


@pytest.fixture
def alice(client):
    with as_user("alice"):
        agent = client.post("/agents", json={"name": "Alice Agent"}).json()
        capability = client.post(
            f"/agents/{agent['id']}/capabilities", json={"expires_at": expiry()}
        ).json()
        permission = client.post(
            f"/capabilities/{capability['id']}/permissions",
            json={"resource": "crm", "action": "read"},
        ).json()
        credential = client.post(
            f"/agents/{agent['id']}/credentials",
            json={"provider": "mock_crm", "secret": "{}"},
        ).json()

        # Produces an audit event owned by alice.
        client.post(
            "/executions",
            json={"operation": "does.not.exist"},
            headers={"Authorization": f"Bearer {capability['token']}"},
        )

    return {
        "agent": agent,
        "capability": capability,
        "permission": permission,
        "credential": credential,
    }


def bob_requests(alice):
    agent_id = alice["agent"]["id"]
    capability_id = alice["capability"]["id"]
    permission_id = alice["permission"]["id"]
    credential_id = alice["credential"]["id"]

    return [
        ("GET", f"/agents/{agent_id}", None),
        ("PATCH", f"/agents/{agent_id}", {"status": "inactive"}),
        ("POST", f"/agents/{agent_id}/capabilities", {"expires_at": expiry()}),
        ("GET", f"/agents/{agent_id}/capabilities", None),
        ("PATCH", f"/capabilities/{capability_id}/revoke", None),
        (
            "POST",
            f"/capabilities/{capability_id}/permissions",
            {"resource": "crm", "action": "update"},
        ),
        ("GET", f"/capabilities/{capability_id}/permissions", None),
        ("DELETE", f"/capabilities/{capability_id}/permissions/{permission_id}", None),
        (
            "POST",
            f"/agents/{agent_id}/credentials",
            {"provider": "mock_crm", "secret": "stolen"},
        ),
        ("GET", f"/agents/{agent_id}/credentials", None),
        ("DELETE", f"/credentials/{credential_id}", None),
    ]


def test_other_user_gets_404_on_every_owned_resource(client, alice):
    with as_user("bob"):
        for method, path, body in bob_requests(alice):
            response = client.request(method, path, json=body)
            assert response.status_code == 404, f"{method} {path}"


def test_alices_data_is_unchanged_after_bobs_attempts(client, alice):
    with as_user("bob"):
        for method, path, body in bob_requests(alice):
            client.request(method, path, json=body)

    token = alice["capability"]["token"]
    agent_id = alice["agent"]["id"]
    capability_id = alice["capability"]["id"]

    # Not revoked.
    me = client.get("/agent/me", headers={"Authorization": f"Bearer {token}"})
    assert me.status_code == 200

    with as_user("alice"):
        assert client.get(f"/agents/{agent_id}").json()["status"] == "active"
        assert len(client.get(f"/capabilities/{capability_id}/permissions").json()) == 1
        assert len(client.get(f"/agents/{agent_id}/credentials").json()) == 1
        assert len(client.get(f"/agents/{agent_id}/capabilities").json()) == 1


def test_lists_only_contain_the_callers_data(client, alice):
    agent_id = alice["agent"]["id"]

    with as_user("bob"):
        assert client.get("/agents").json() == []
        assert client.get("/audit-events").json() == []
        assert client.get("/audit-events", params={"agent_id": agent_id}).json() == []

    with as_user("alice"):
        assert len(client.get("/agents").json()) == 1
        events = client.get("/audit-events").json()
        assert events
        assert all(event["agent_id"] == agent_id for event in events)


def test_agent_tokens_still_work_independently_of_dashboard_users(client, alice):
    token = alice["capability"]["token"]

    with as_user("bob"):
        response = client.get("/agent/me", headers={"Authorization": f"Bearer {token}"})

    assert response.status_code == 200