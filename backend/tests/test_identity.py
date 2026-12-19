import base64
import json
import time

import pytest
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.asymmetric import padding, rsa
from fastapi import HTTPException

from warden.config import settings
from warden.identity import DEV_OWNER_ID, get_owner_id, verify_clerk_token


def _b64(value: bytes) -> str:
    return base64.urlsafe_b64encode(value).rstrip(b"=").decode()


def _token(private_key, claims, kid="test-key"):
    header = _b64(json.dumps({"alg": "RS256", "kid": kid}).encode())
    payload = _b64(json.dumps(claims).encode())
    signing_input = f"{header}.{payload}".encode()
    signature = private_key.sign(
        signing_input, padding.PKCS1v15(), hashes.SHA256()
    )
    return f"{header}.{payload}.{_b64(signature)}"


@pytest.fixture
def clerk_keys(monkeypatch):
    private_key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    numbers = private_key.public_key().public_numbers()

    def integer(value):
        return value.to_bytes((value.bit_length() + 7) // 8, "big")

    jwks = {
        "keys": [{
            "kid": "test-key",
            "kty": "RSA",
            "use": "sig",
            "n": _b64(integer(numbers.n)),
            "e": _b64(integer(numbers.e)),
        }]
    }
    monkeypatch.setattr(settings, "clerk_issuer", "https://example.clerk.accounts.dev")
    monkeypatch.setattr(settings, "clerk_jwks_url", "https://example.test/.well-known/jwks.json")
    monkeypatch.setattr(settings, "clerk_audience", None)
    monkeypatch.setattr(settings, "clerk_authorized_party", "https://warden.example.com")
    monkeypatch.setattr("warden.identity._get_jwks", lambda _url: jwks)
    return private_key


def _claims(**overrides):
    claims = {
        "iss": "https://example.clerk.accounts.dev",
        "sub": "user_123",
        "exp": time.time() + 300,
        "nbf": time.time() - 10,
        "azp": "https://warden.example.com",
    }
    claims.update(overrides)
    return claims


def test_local_identity_returns_development_owner(monkeypatch):
    monkeypatch.setattr(settings, "auth_provider", "local")
    assert get_owner_id() == DEV_OWNER_ID


def test_clerk_identity_requires_bearer_token(monkeypatch):
    monkeypatch.setattr(settings, "auth_provider", "clerk")
    with pytest.raises(HTTPException) as error:
        get_owner_id(None)
    assert error.value.status_code == 401


def test_clerk_identity_returns_verified_subject(monkeypatch, clerk_keys):
    monkeypatch.setattr(settings, "auth_provider", "clerk")
    token = _token(clerk_keys, _claims())
    assert get_owner_id(f"Bearer {token}") == "user_123"


def test_invalid_signature_is_rejected(clerk_keys):
    token = _token(clerk_keys, _claims())
    header_segment, payload_segment, signature_segment = token.split(".")
    signature = base64.urlsafe_b64decode(
        signature_segment + "=" * (-len(signature_segment) % 4)
    )
    tampered_signature = bytes([signature[0] ^ 1]) + signature[1:]
    token = f"{header_segment}.{payload_segment}.{_b64(tampered_signature)}"
    with pytest.raises(HTTPException) as error:
        verify_clerk_token(token)
    assert error.value.status_code == 401


@pytest.mark.parametrize(
    "claims",
    [
        _claims(iss="https://attacker.example"),
        _claims(sub=""),
        _claims(exp=time.time() - 120),
        _claims(nbf=time.time() + 120),
        _claims(azp="https://attacker.example"),
    ],
)
def test_invalid_claims_are_rejected(clerk_keys, claims):
    with pytest.raises(HTTPException) as error:
        verify_clerk_token(_token(clerk_keys, claims))
    assert error.value.status_code == 401


def test_audience_is_enforced_when_configured(monkeypatch, clerk_keys):
    monkeypatch.setattr(settings, "clerk_audience", "warden-api")
    with pytest.raises(HTTPException) as error:
        verify_clerk_token(_token(clerk_keys, _claims(aud="another-api")))
    assert error.value.status_code == 401


def test_missing_clerk_configuration_fails_closed(monkeypatch):
    monkeypatch.setattr(settings, "clerk_issuer", None)
    with pytest.raises(HTTPException) as error:
        verify_clerk_token("not.a.jwt")
    assert error.value.status_code == 503


def test_unknown_identity_provider_fails_closed(monkeypatch):
    monkeypatch.setattr(settings, "auth_provider", "unknown")
    with pytest.raises(HTTPException) as error:
        get_owner_id(None)
    assert error.value.status_code == 503
