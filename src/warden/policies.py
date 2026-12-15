from uuid import UUID

from fastapi import Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from warden.auth import get_current_capability
from warden.database import get_db
from warden.models import Capability, Permission


def has_permission(
    db: Session, capability_id: UUID, resource: str, action: str
) -> bool:
    statement = select(Permission.id).where(
        Permission.capability_id == capability_id,
        Permission.resource == resource,
        Permission.action == action,
    )

    return db.scalar(statement) is not None


def grant_permission(
    db: Session, capability_id: UUID, resource: str, action: str
) -> Permission:
    permission = Permission(
        capability_id=capability_id,
        resource=resource,
        action=action,
    )

    db.add(permission)
    db.flush()

    return permission


def require_permission(resource: str, action: str):
    def permission_dependency(
        capability: Capability = Depends(get_current_capability),
        db: Session = Depends(get_db),
    ) -> Capability:
        allowed = has_permission(
            db,
            capability.id,
            resource,
            action,
        )

        if not allowed:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Insufficient permissions",
            )

        return capability

    return permission_dependency
