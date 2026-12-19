from uuid import UUID
from sqlalchemy.orm import Session

from warden.models import Agent, AuditEvent


def record_audit_event(
    db: Session,
    *,
    event_type: str,
    outcome: str,
    agent_id: UUID | None = None,
    capability_id: UUID | None = None,
    execution_id: UUID | None = None,
    resource: str | None = None,
    action: str | None = None,
    reason: str | None = None,
    details: dict | None = None,
    owner_id: str | None = None
) -> AuditEvent:
    if owner_id is None and agent_id is not None:
        agent = db.get(Agent, agent_id)
        if agent is not None:
            owner_id = agent.owner_id

    event = AuditEvent(
        event_type=event_type,
        outcome=outcome,
        agent_id=agent_id,
        capability_id=capability_id,
        execution_id=execution_id,
        resource=resource,
        action=action,
        reason=reason,
        details=details,
        owner_id=owner_id,
    )

    db.add(event)
    db.flush()

    return event