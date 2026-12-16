import hashlib, secrets
from datetime import datetime, timezone
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.orm import Session

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from warden.database import get_db
from warden.models import Agent, Capability


def generate_token() -> str:
    return secrets.token_urlsafe(32)


def hash_token(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def create_capability(
    db: Session, agent_id: UUID, expires_at: datetime
) -> tuple[str, Capability]:
    token = generate_token()

    capability = Capability(
        agent_id=agent_id,
        token_hash=hash_token(token),
        expires_at=expires_at,
    )

    db.add(capability)
    db.flush()

    return token, capability


def validate_token(db: Session, token: str) -> Capability | None:
    statement = (
        select(Capability)
        .join(Agent, Capability.agent_id == Agent.id)
        .where(
            Capability.token_hash == hash_token(token),
            Capability.revoked_at.is_(None),
            Capability.expires_at > datetime.now(timezone.utc),
            Agent.status == "active",
        )
    )

    return db.scalar(statement)


bearer_scheme = HTTPBearer(auto_error=False)


def get_current_capability(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> Capability:
    if credentials is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing authentication credentials",
            headers={"WWW-Authenticate": "Bearer"},
        )

    capability = validate_token(db, credentials.credentials)

    if capability is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired access token",
            headers={"WWW-Authenticate": "Bearer"},
        )

    return capability