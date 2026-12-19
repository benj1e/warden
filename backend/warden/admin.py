import secrets

from fastapi import Header, HTTPException, status

from warden.config import settings


def require_admin(x_admin_key: str | None = Header(default=None)) -> None:
    """Gate for management routes. Fails closed if no key is configured."""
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