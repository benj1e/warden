from fastapi.routing import APIRoute

from warden.admin import require_admin
from warden.config import settings
from warden.main import app


PUBLIC_ROUTES = {"/health", "/agent/me", "/executions"}


def test_management_route_requires_key(client):
    client.headers.pop("X-Admin-Key")
    assert client.get("/agents").status_code == 401
    assert client.post("/agents", json={"name": "x"}).status_code == 401


def test_wrong_key_is_rejected(client):
    assert client.get("/agents", headers={"X-Admin-Key": "wrong"}).status_code == 401


def test_correct_key_is_accepted(client):
    assert client.get("/agents").status_code == 200


def test_unconfigured_key_fails_closed(client, monkeypatch):
    monkeypatch.setattr(settings, "admin_api_key", None)
    assert client.get("/agents").status_code == 503


def test_clerk_session_replaces_shared_admin_key(client, monkeypatch):
    monkeypatch.setattr(settings, "auth_provider", "clerk")
    monkeypatch.setattr("warden.admin.get_owner_id", lambda _authorization: "verified-user")
    response = client.get("/agents", headers={"Authorization": "Bearer verified-session"})
    assert response.status_code == 200


def test_clerk_mode_rejects_missing_session(client, monkeypatch):
    monkeypatch.setattr(settings, "auth_provider", "clerk")
    monkeypatch.setattr("warden.admin.get_owner_id", lambda _authorization: (_ for _ in ()).throw(
        __import__("fastapi").HTTPException(status_code=401, detail="Missing token")
    ))
    response = client.get("/agents", headers={"X-Admin-Key": "test-admin-key"})
    assert response.status_code == 401


def test_public_routes_do_not_need_admin_key(client):
    client.headers.pop("X-Admin-Key")
    assert client.get("/health").status_code == 200
    assert client.get("/agent/me").status_code == 401


def test_every_route_is_admin_protected_or_explicitly_public():
    for route in app.routes:
        if not isinstance(route, APIRoute) or route.path in PUBLIC_ROUTES:
            continue
        dependencies = {d.call for d in route.dependant.dependencies}
        assert require_admin in dependencies, f"{route.path} is unprotected"
