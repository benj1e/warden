import secrets

from fastapi import Header, HTTPException, status

from warden.config import settings
from warden.identity import get_owner_id


def require_admin(
    x_admin_key: str | None = Header(default=None),
    authorization: str | None = Header(default=None),
) -> None:
    """Protect management routes with a user session in hosted mode.

    The shared development key is retained only for local development.
    """
    if settings.auth_provider == "clerk":
        get_owner_id(authorization)
        return

    if settings.auth_provider != "local":
        raise HTTPException(
            status.HTTP_503_SERVICE_UNAVAILABLE,
            "Unsupported authentication provider",
        )

    if not settings.admin_api_key:
        raise HTTPException(
            status.HTTP_503_SERVICE_UNAVAILABLE,
            "Admin API key is not configured",
        )

    if x_admin_key is None or not secrets.compare_digest(
        x_admin_key.encode("utf-8"),
        settings.admin_api_key.encode("utf-8"),
    ):
        raise HTTPException(
            status.HTTP_401_UNAUTHORIZED,
            "Invalid admin key",
        )
