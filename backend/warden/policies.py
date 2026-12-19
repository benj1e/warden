from uuid import UUID

from fastapi import Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from warden.auth import get_current_capability
from warden.audit import record_audit_event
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
    ):
        allowed = has_permission(
            db,
            capability.id,
            resource,
            action,
        )

        if not allowed:
            record_audit_event(
                db,
                event_type="authorization",
                outcome="denied",
                agent_id=capability.agent_id,
                capability_id=capability.id,
                resource=resource,
                action=action,
                reason="Capability does not have the required permission",
            )
            db.commit()

            raise HTTPException(
                status_code=403,
                detail="Insufficient permissions",
            )

        record_audit_event(
            db,
            event_type="authorization",
            outcome="allowed",
            agent_id=capability.agent_id,
            capability_id=capability.id,
            resource=resource,
            action=action,
            reason="Permission granted",
        )

        return capability

    return permission_dependency