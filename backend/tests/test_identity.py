import pytest
from fastapi import HTTPException

from warden.config import settings
from warden.identity import DEV_OWNER_ID, get_owner_id


def test_local_identity_returns_development_owner(monkeypatch):
    monkeypatch.setattr(settings, "auth_provider", "local")
    assert get_owner_id() == DEV_OWNER_ID


def test_clerk_identity_requires_bearer_token(monkeypatch):
    monkeypatch.setattr(settings, "auth_provider", "clerk")

    with pytest.raises(HTTPException) as error:
        get_owner_id(None)

    assert error.value.status_code == 401


def test_clerk_identity_fails_closed_until_verification_is_implemented(monkeypatch):
    monkeypatch.setattr(settings, "auth_provider", "clerk")

    with pytest.raises(HTTPException) as error:
        get_owner_id("Bearer placeholder-token")

    assert error.value.status_code == 501


def test_unknown_identity_provider_fails_closed(monkeypatch):
    monkeypatch.setattr(settings, "auth_provider", "unknown")

    with pytest.raises(HTTPException) as error:
        get_owner_id(None)

    assert error.value.status_code == 503
