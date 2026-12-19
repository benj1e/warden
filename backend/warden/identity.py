import base64
import json
import time
from functools import lru_cache
from urllib.error import URLError
from urllib.request import urlopen

from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.asymmetric import padding, rsa
from fastapi import Header, HTTPException, status

from warden.config import settings


DEV_OWNER_ID = "local-dev-user"
CLOCK_SKEW_SECONDS = 30
MAX_TOKEN_LENGTH = 16_384


def _decode_segment(segment: str) -> bytes:
    padding_length = (-len(segment)) % 4
    return base64.urlsafe_b64decode(segment + ("=" * padding_length))


@lru_cache(maxsize=4)
def _get_jwks(jwks_url: str) -> dict:
    """Fetch and cache the issuer's public signing keys."""
    try:
        with urlopen(jwks_url, timeout=5) as response:
            if response.status != 200:
                raise ValueError("JWKS endpoint returned an unsuccessful response")
            data = json.loads(response.read(256_000))
    except (OSError, URLError, json.JSONDecodeError, TimeoutError) as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Authentication provider is temporarily unavailable",
        ) from exc

    if not isinstance(data, dict) or not isinstance(data.get("keys"), list):
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Authentication provider returned invalid signing keys",
        )
    return data


def _unauthorized(
    detail: str = "Invalid or expired authentication token",
) -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail=detail,
        headers={"WWW-Authenticate": "Bearer"},
    )


def verify_clerk_token(token: str) -> str:
    """Verify a Clerk RS256 session JWT and return its trusted subject."""
    if len(token) > MAX_TOKEN_LENGTH:
        raise _unauthorized()

    if not settings.clerk_issuer or not settings.clerk_jwks_url:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Clerk authentication is not fully configured",
        )

    try:
        header_segment, payload_segment, signature_segment = token.split(".")
        header = json.loads(_decode_segment(header_segment))
        claims = json.loads(_decode_segment(payload_segment))
        signature = _decode_segment(signature_segment)

        if not isinstance(header, dict) or not isinstance(claims, dict):
            raise ValueError("Invalid JWT structure")
        if header.get("alg") != "RS256" or not isinstance(header.get("kid"), str):
            raise ValueError("Unsupported JWT signing algorithm")

        keys = _get_jwks(settings.clerk_jwks_url)["keys"]
        jwk = next(
            (
                key for key in keys
                if isinstance(key, dict)
                and key.get("kid") == header["kid"]
                and key.get("kty") == "RSA"
                and key.get("use", "sig") == "sig"
            ),
            None,
        )
        if jwk is None:
            # Refresh once to allow signing-key rotation.
            _get_jwks.cache_clear()
            keys = _get_jwks(settings.clerk_jwks_url)["keys"]
            jwk = next(
                (
                    key for key in keys
                    if isinstance(key, dict)
                    and key.get("kid") == header["kid"]
                    and key.get("kty") == "RSA"
                    and key.get("use", "sig") == "sig"
                ),
                None,
            )
        if jwk is None:
            raise ValueError("Unknown signing key")

        modulus = int.from_bytes(_decode_segment(jwk["n"]), "big")
        exponent = int.from_bytes(_decode_segment(jwk["e"]), "big")
        public_key = rsa.RSAPublicNumbers(exponent, modulus).public_key()
        public_key.verify(
            signature,
            f"{header_segment}.{payload_segment}".encode("ascii"),
            padding.PKCS1v15(),
            hashes.SHA256(),
        )

        now = time.time()
        if claims.get("iss") != settings.clerk_issuer:
            raise ValueError("Invalid issuer")
        if not isinstance(claims.get("sub"), str) or not claims["sub"]:
            raise ValueError("Missing subject")
        if not isinstance(claims.get("exp"), (int, float)):
            raise ValueError("Missing expiration")
        if claims["exp"] < now - CLOCK_SKEW_SECONDS:
            raise ValueError("Expired token")
        if "nbf" in claims and (
            not isinstance(claims["nbf"], (int, float))
            or claims["nbf"] > now + CLOCK_SKEW_SECONDS
        ):
            raise ValueError("Token is not yet valid")

        if settings.clerk_audience:
            audience = claims.get("aud")
            audiences = audience if isinstance(audience, list) else [audience]
            if settings.clerk_audience not in audiences:
                raise ValueError("Invalid audience")

        if settings.clerk_authorized_party:
            if claims.get("azp") != settings.clerk_authorized_party:
                raise ValueError("Invalid authorized party")

        return claims["sub"]
    except HTTPException:
        raise
    except (
        ValueError,
        KeyError,
        TypeError,
        IndexError,
        UnicodeDecodeError,
        json.JSONDecodeError,
    ):
        raise _unauthorized() from None
    except Exception as exc:
        # Cryptographic verification errors are deliberately indistinguishable
        # from other invalid-token failures to callers.
        if exc.__class__.__module__.startswith("cryptography"):
            raise _unauthorized() from None
        raise


def get_owner_id(
    authorization: str | None = Header(default=None),
) -> str:
    """Resolve the owner from local development or a verified Clerk session."""
    if settings.auth_provider == "local":
        return DEV_OWNER_ID

    if settings.auth_provider != "clerk":
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Unsupported authentication provider",
        )

    if not authorization:
        raise _unauthorized("Missing Clerk bearer token")

    scheme, separator, token = authorization.partition(" ")
    if scheme.lower() != "bearer" or not separator or not token.strip():
        raise _unauthorized("Invalid authorization header")

    return verify_clerk_token(token.strip())
