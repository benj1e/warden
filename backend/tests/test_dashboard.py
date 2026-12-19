from datetime import datetime, timedelta, timezone

from warden.identity import get_owner_id
from warden.main import app


def as_owner(owner_id):
    app.dependency_overrides[get_owner_id] = lambda: owner_id


def make_workspace(client, owner_id="local-dev-user"):
    as_owner(owner_id)
    agent = client.post("/agents", json={"name": "Dashboard demo"}).json()
    expires_at = (datetime.now(timezone.utc) + timedelta(days=1)).isoformat()
    capability = client.post(
        f"/agents/{agent['id']}/capabilities",
        json={"expires_at": expires_at},
    ).json()
    client.post(
        f"/capabilities/{capability['id']}/permissions",
        json={"resource": "crm", "action": "read"},
    )
    client.post(
        f"/agents/{agent['id']}/credentials",
        json={
            "provider": "mock_crm",
            "secret": '{"username":"demo","password":"demo-password"}',
        },
    )
    return agent, capability


def test_dashboard_stats_are_scoped_and_count_workspace_resources(client):
    make_workspace(client)
    response = client.get("/stats")
    assert response.status_code == 200
    data = response.json()
    assert data["agents"] == {"total": 1, "active": 1}
    assert data["credentials"] == 1
    assert data["active_capabilities"] == 1
    assert data["permissions"] == 1


def test_activity_returns_one_row_per_execution(client):
    agent, capability = make_workspace(client)
    client.post(
        "/executions",
        json={"operation": "unknown.operation"},
        headers={"Authorization": f"Bearer {capability['token']}"},
    )
    response = client.get("/activity")
    assert response.status_code == 200
    assert len(response.json()) == 1
    assert response.json()[0]["agent_id"] == agent["id"]
    assert response.json()[0]["operation"] == "unknown.operation"
    assert response.json()[0]["source"] == "agent"


def test_operation_registry_includes_blocked_write_demo(client):
    response = client.get("/operations")
    assert response.status_code == 200
    operation = next(
        item for item in response.json()
        if item["name"] == "crm.demo_blocked_write"
    )
    assert operation["resource"] == "crm"
    assert operation["action"] == "read"
    assert "blocked" in operation["description"].lower()


def test_dashboard_test_run_uses_shared_execution_flow(client, monkeypatch):
    agent, capability = make_workspace(client)
    import warden.execution as execution

    monkeypatch.setattr(
        execution,
        "run_operation",
        lambda *args, **kwargs: {"name": "Ada"},
    )
    response = client.post(
        f"/capabilities/{capability['id']}/test-run",
        json={"operation": "crm.get_customer", "params": {"customer_id": 1}},
    )
    assert response.status_code == 200
    assert response.json()["result"] == {"name": "Ada"}
    events = client.get("/audit-events").json()
    assert any(
        event["execution_id"] == response.json()["execution_id"]
        and event["details"]["source"] == "dashboard"
        for event in events
    )
    stats = client.get("/stats").json()
    assert stats["executions_24h"]["total"] == 1
    assert stats["executions_24h"]["succeeded"] == 1


def test_dashboard_test_run_rejects_another_owners_capability(client):
    _, capability = make_workspace(client, "alice")
    as_owner("bob")
    response = client.post(
        f"/capabilities/{capability['id']}/test-run",
        json={"operation": "crm.get_customer", "params": {"customer_id": 1}},
    )
    assert response.status_code == 404



def test_dashboard_demo_write_is_blocked_by_browser_policy(client, monkeypatch):
    from warden.browser import PolicyViolation
    import warden.execution as execution

    _, capability = make_workspace(client)
    called = []

    def block_write(*args, **kwargs):
        called.append(True)
        raise PolicyViolation("blocked POST /customers/1/email")

    monkeypatch.setattr(execution, "run_operation", block_write)
    response = client.post(
        f"/capabilities/{capability['id']}/test-run",
        json={
            "operation": "crm.demo_blocked_write",
            "params": {"customer_id": 1, "email": "changed@example.com"},
        },
    )

    assert response.status_code == 403
    assert called
    events = client.get("/audit-events").json()
    assert any(
        event["outcome"] == "blocked"
        and event["details"]["operation"] == "crm.demo_blocked_write"
        and event["details"]["source"] == "dashboard"
        for event in events
    )


def test_dashboard_metrics_and_activity_are_owner_scoped(client):
    alice_agent, alice_capability = make_workspace(client, "alice")
    bob_agent, bob_capability = make_workspace(client, "bob")

    for capability in (alice_capability, bob_capability):
        client.post(
            "/executions",
            json={"operation": "unknown.operation"},
            headers={"Authorization": f"Bearer {capability['token']}"},
        )

    as_owner("alice")
    stats = client.get("/stats").json()
    activity = client.get("/activity").json()

    assert stats["agents"]["total"] == 1
    assert stats["executions_24h"]["total"] == 1
    assert all(item["agent_id"] == alice_agent["id"] for item in activity)
    assert all(item["agent_id"] != bob_agent["id"] for item in activity)
    assert client.get("/activity", params={"agent_id": bob_agent["id"]}).json() == []
