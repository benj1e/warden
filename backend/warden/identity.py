from fastapi import Header, HTTPException, status

from warden.config import settings


DEV_OWNER_ID = "local-dev-user"


def verify_clerk_token(token: str) -> str:
    """Verify a Clerk JWT and return its trusted subject.

    TODO: implement signature verification against the configured Clerk JWKS,
    issuer/expiry/not-before validation, and audience/authorized-party checks.
    Never decode an unverified token and trust its sub claim.
    """
    del token
    raise HTTPException(
        status_code=status.HTTP_501_NOT_IMPLEMENTED,
        detail="Clerk JWT verification has not been implemented",
    )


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
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing Clerk bearer token",
            headers={"WWW-Authenticate": "Bearer"},
        )

    scheme, separator, token = authorization.partition(" ")
    if scheme.lower() != "bearer" or not separator or not token.strip():
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid authorization header",
            headers={"WWW-Authenticate": "Bearer"},
        )

    return verify_clerk_token(token.strip())
