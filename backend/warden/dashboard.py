from datetime import datetime, timedelta, timezone
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from sqlalchemy import desc, distinct, func, select
from sqlalchemy.orm import Session

from warden.admin import require_admin
from warden.database import get_db
from warden.execution import ExecutionRequest, ExecutionResponse, perform_execution
from warden.identity import get_owner_id
from warden.models import Agent, AuditEvent, Capability, Credential, Permission
from warden.operations import REGISTRY
from warden.ownership import get_owned_capability

router = APIRouter(dependencies=[Depends(require_admin)], tags=["dashboard"])


class AgentStats(BaseModel):
    total: int
    active: int


class ExecutionStats(BaseModel):
    total: int
    succeeded: int
    denied: int
    blocked: int


class StatsResponse(BaseModel):
    agents: AgentStats
    credentials: int
    active_capabilities: int
    permissions: int
    executions_24h: ExecutionStats


class OperationInfo(BaseModel):
    name: str
    resource: str
    action: str
    description: str
    params: dict[str, str]


class ActivityItem(BaseModel):
    execution_id: UUID
    agent_id: UUID | None
    agent_name: str | None
    operation: str | None
    resource: str | None
    action: str | None
    outcome: str
    reason: str | None
    source: str | None
    created_at: datetime


def _active_capability_filters(now: datetime):
    return (Capability.revoked_at.is_(None), Capability.expires_at > now)


@router.get("/stats", response_model=StatsResponse)
def get_stats(
    db: Session = Depends(get_db),
    owner_id: str = Depends(get_owner_id),
):
    now = datetime.now(timezone.utc)
    since = now - timedelta(hours=24)

    def count(statement) -> int:
        return db.scalar(statement) or 0

    agents_total = count(
        select(func.count()).select_from(Agent).where(Agent.owner_id == owner_id)
    )
    agents_active = count(
        select(func.count())
        .select_from(Agent)
        .where(Agent.owner_id == owner_id, Agent.status == "active")
    )
    credentials = count(
        select(func.count())
        .select_from(Credential)
        .join(Agent, Credential.agent_id == Agent.id)
        .where(Agent.owner_id == owner_id)
    )
    active_capabilities = count(
        select(func.count())
        .select_from(Capability)
        .join(Agent, Capability.agent_id == Agent.id)
        .where(Agent.owner_id == owner_id, *_active_capability_filters(now))
    )
    permissions = count(
        select(func.count())
        .select_from(Permission)
        .join(Capability, Permission.capability_id == Capability.id)
        .join(Agent, Capability.agent_id == Agent.id)
        .where(Agent.owner_id == owner_id, *_active_capability_filters(now))
    )

    recent = (AuditEvent.owner_id == owner_id, AuditEvent.created_at >= since)

    def count_events(event_type: str, outcome: str) -> int:
        return count(
            select(func.count())
            .select_from(AuditEvent)
            .where(
                *recent,
                AuditEvent.event_type == event_type,
                AuditEvent.outcome == outcome,
            )
        )

    executions_total = count(
        select(func.count(distinct(AuditEvent.execution_id))).where(
            *recent, AuditEvent.execution_id.is_not(None)
        )
    )

    return StatsResponse(
        agents=AgentStats(total=agents_total, active=agents_active),
        credentials=credentials,
        active_capabilities=active_capabilities,
        permissions=permissions,
        executions_24h=ExecutionStats(
            total=executions_total,
            succeeded=count_events("execution", "success"),
            denied=count_events("authorization", "denied"),
            blocked=count_events("execution", "blocked"),
        ),
    )


@router.get("/activity", response_model=list[ActivityItem])
def list_activity(
    agent_id: UUID | None = None,
    limit: int = 10,
    db: Session = Depends(get_db),
    owner_id: str = Depends(get_owner_id),
):
    """One row per execution, showing how it ended."""
    limit = min(max(limit, 1), 50)

    statement = select(AuditEvent).where(
        AuditEvent.owner_id == owner_id, AuditEvent.execution_id.is_not(None)
    )
    if agent_id is not None:
        statement = statement.where(AuditEvent.agent_id == agent_id)

    # Newest first, so the first event seen per execution is how it ended.
    statement = (
        statement.order_by(desc(AuditEvent.created_at), desc(AuditEvent.id))
        .limit(limit * 6)
    )

    final_events: dict[UUID, AuditEvent] = {}
    for event in db.scalars(statement):
        if event.execution_id in final_events:
            continue
        final_events[event.execution_id] = event
        if len(final_events) == limit:
            break

    names = dict(
        db.execute(select(Agent.id, Agent.name).where(Agent.owner_id == owner_id)).all()
    )

    items = []
    for execution_id, event in final_events.items():
        details = event.details or {}

        if event.event_type == "authorization":
            outcome = "denied" if event.outcome == "denied" else "in_progress"
        else:
            outcome = event.outcome

        items.append(
            ActivityItem(
                execution_id=execution_id,
                agent_id=event.agent_id,
                agent_name=names.get(event.agent_id),
                operation=details.get("operation"),
                resource=event.resource,
                action=event.action,
                outcome=outcome,
                reason=event.reason,
                source=details.get("source"),
                created_at=event.created_at,
            )
        )

    return items


@router.get("/operations", response_model=list[OperationInfo])
def list_operations():
    return [
        OperationInfo(
            name=op.name,
            resource=op.resource,
            action=op.action,
            description=op.description,
            params={key: kind.__name__ for key, kind in op.params_schema.items()},
        )
        for op in REGISTRY.values()
    ]


@router.post("/capabilities/{capability_id}/test-run", response_model=ExecutionResponse)
def run_as_capability(
    capability_id: UUID,
    request: ExecutionRequest,
    db: Session = Depends(get_db),
    owner_id: str = Depends(get_owner_id),
):
    """Runs the exact agent flow (permissions, vault, guard, audit) for a capability
    the caller owns. Lets the dashboard demo what an agent would experience."""
    capability = get_owned_capability(db, capability_id, owner_id)
    agent = db.get(Agent, capability.agent_id)

    expires_at = capability.expires_at
    if expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=timezone.utc)

    if (
        capability.revoked_at is not None
        or expires_at <= datetime.now(timezone.utc)
        or agent is None
        or agent.status != "active"
    ):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Capability is not active")

    return perform_execution(
        db,
        agent_id=capability.agent_id,
        capability_id=capability.id,
        request=request,
        source="dashboard",
    )
