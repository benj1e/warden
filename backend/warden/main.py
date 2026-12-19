from fastapi import FastAPI, Depends, HTTPException, status, APIRouter
from fastapi.middleware.cors import CORSMiddleware
from uuid import UUID, uuid4
from datetime import datetime, timezone

from sqlalchemy import select, desc, func
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from warden.database import get_db
from warden.models import Agent, Permission, Capability, Credential, AuditEvent
from warden.auth import get_current_capability, create_capability
from warden.schemas import (
    AgentCreate,
    AgentResponse,
    AgentUpdate,
    PermissionCreate,
    PermissionResponse,
    CapabilityCreate,
    CapabilityIssued,
    CapabilityResponse,
    CredentialCreate,
    CredentialResponse,
    AuditEventResponse,
    StatsResponse,
)
from warden.policies import grant_permission
from warden.vault import CURRENT_KEY_VERSION, credential_aad, encrypt_credential
from warden.execution import router as execution_router
from warden.admin import require_admin
from warden.identity import get_owner_id
from warden.ownership import (
    get_owned_agent,
    get_owned_capability,
    get_owned_credential,
)

app = FastAPI(
    title="Warden",
    description="The security layer between AI agents and the applications they access.",
    version="0.1.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

admin_router = APIRouter(dependencies=[Depends(require_admin)])


def commit_changes(db: Session) -> None:
    try:
        db.commit()
    except Exception:
        db.rollback()
        raise


@app.get("/health")
async def health_check():
    return {"status": "healthy"}


"""AGENTS ENDPOINTS"""


@app.get("/agent/me")
async def get_agent_info(
    capability: Capability = Depends(get_current_capability),
):
    return {
        "agent_id": str(capability.agent_id),
        "capability_id": str(capability.id),
    }


@admin_router.post(
    "/agents",
    response_model=AgentResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_agent(
    agent_data: AgentCreate,
    db: Session = Depends(get_db),
    owner_id: str = Depends(get_owner_id),
):
    agent = Agent(
        name=agent_data.name, description=agent_data.description, owner_id=owner_id
    )

    try:
        db.add(agent)
        commit_changes(db)
        db.refresh(agent)
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An agent with this name already exists",
        )

    return agent


@admin_router.get("/agents", response_model=list[AgentResponse])
def list_agents(db: Session = Depends(get_db), owner_id: str = Depends(get_owner_id)):
    return db.scalars(select(Agent).where(Agent.owner_id == owner_id)).all()


@admin_router.get("/agents/{agent_id}", response_model=AgentResponse)
def get_agent(
    agent_id: UUID,
    db: Session = Depends(get_db),
    owner_id: str = Depends(get_owner_id),
):
    return get_owned_agent(db, agent_id, owner_id)


@admin_router.patch("/agents/{agent_id}", response_model=AgentResponse)
def update_agent(
    agent_id: UUID,
    agent_data: AgentUpdate,
    db: Session = Depends(get_db),
    owner_id: str = Depends(get_owner_id),
):
    agent = get_owned_agent(db, agent_id, owner_id)

    updates = agent_data.model_dump(exclude_unset=True)

    for field, value in updates.items():
        setattr(agent, field, value)

    try:
        commit_changes(db)
        db.refresh(agent)
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An agent with this name already exists",
        )

    return agent


"""CAPABILITIES ENDPOINTS"""


@admin_router.post(
    "/agents/{agent_id}/capabilities",
    response_model=CapabilityIssued,
    status_code=status.HTTP_201_CREATED,
)
def issue_capability(
    agent_id: UUID,
    capability_data: CapabilityCreate,
    db: Session = Depends(get_db),
    owner_id: str = Depends(get_owner_id),
):
    agent = get_owned_agent(db, agent_id, owner_id)

    if agent.status != "active":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot issue capabilities to inactive agents",
        )

    if capability_data.expires_at <= datetime.now(timezone.utc):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Expiration date must be in the future",
        )

    token, capability = create_capability(
        db,
        agent_id,
        capability_data.expires_at,
    )

    commit_changes(db)
    db.refresh(capability)

    return {
        "id": capability.id,
        "agent_id": capability.agent_id,
        "expires_at": capability.expires_at,
        "revoked_at": capability.revoked_at,
        "created_at": capability.created_at,
        "token": token,
    }


@admin_router.get(
    "/agents/{agent_id}/capabilities",
    response_model=list[CapabilityResponse],
)
def list_capabilities(
    agent_id: UUID,
    db: Session = Depends(get_db),
    owner_id: str = Depends(get_owner_id),
):
    get_owned_agent(db, agent_id, owner_id)

    statement = select(Capability).where(Capability.agent_id == agent_id)

    return db.scalars(statement).all()


@admin_router.patch(
    "/capabilities/{capability_id}/revoke",
    response_model=CapabilityResponse,
)
def revoke_capability(
    capability_id: UUID,
    db: Session = Depends(get_db),
    owner_id: str = Depends(get_owner_id),
):
    capability = get_owned_capability(db, capability_id, owner_id)

    if capability.revoked_at is None:
        capability.revoked_at = datetime.now(timezone.utc)
        commit_changes(db)
        db.refresh(capability)

    return capability


"""PERMISSIONS ENDPOINTS"""


@admin_router.post(
    "/capabilities/{capability_id}/permissions",
    response_model=PermissionResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_permission(
    capability_id: UUID,
    permission_data: PermissionCreate,
    db: Session = Depends(get_db),
    owner_id: str = Depends(get_owner_id),
):
    capability = get_owned_capability(db, capability_id, owner_id)

    if capability.revoked_at is not None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot modify a revoked capability",
        )

    try:
        permission = grant_permission(
            db,
            capability_id,
            permission_data.resource,
            permission_data.action,
        )
        commit_changes(db)
        db.refresh(permission)

    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Permission already exists",
        )

    return permission


@admin_router.get(
    "/capabilities/{capability_id}/permissions",
    response_model=list[PermissionResponse],
)
def list_permissions(
    capability_id: UUID,
    db: Session = Depends(get_db),
    owner_id: str = Depends(get_owner_id),
):
    get_owned_capability(db, capability_id, owner_id)

    statement = select(Permission).where(Permission.capability_id == capability_id)

    return db.scalars(statement).all()


@admin_router.delete(
    "/capabilities/{capability_id}/permissions/{permission_id}",
    status_code=status.HTTP_204_NO_CONTENT,
)
def delete_permission(
    capability_id: UUID,
    permission_id: UUID,
    db: Session = Depends(get_db),
    owner_id: str = Depends(get_owner_id),
):
    get_owned_capability(db, capability_id, owner_id)
    permission = db.get(Permission, permission_id)

    if permission is None or permission.capability_id != capability_id:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Permission not found",
        )

    db.delete(permission)
    commit_changes(db)


"""CREDENTIALS ENDPOINTS"""


@admin_router.post(
    "/agents/{agent_id}/credentials",
    response_model=CredentialResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_agent_credential(
    agent_id: UUID,
    payload: CredentialCreate,
    db: Session = Depends(get_db),
    owner_id: str = Depends(get_owner_id),
):
    agent = get_owned_agent(db, agent_id, owner_id)

    if agent.status != "active":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot add credentials to an inactive agent",
        )

    credential_id = uuid4()
    ciphertext, nonce = encrypt_credential(
        payload.secret, credential_aad(credential_id, agent_id)
    )
    credential = Credential(
        id=credential_id,
        agent_id=agent_id,
        provider=payload.provider,
        ciphertext=ciphertext,
        nonce=nonce,
        key_version=CURRENT_KEY_VERSION,
    )

    db.add(credential)
    commit_changes(db)
    db.refresh(credential)

    return credential


@admin_router.get(
    "/agents/{agent_id}/credentials",
    response_model=list[CredentialResponse],
)
def list_agent_credentials(
    agent_id: UUID,
    db: Session = Depends(get_db),
    owner_id: str = Depends(get_owner_id),
):
    get_owned_agent(db, agent_id, owner_id)

    statement = select(Credential).where(Credential.agent_id == agent_id)

    return db.scalars(statement).all()


@admin_router.delete(
    "/credentials/{credential_id}",
    status_code=status.HTTP_204_NO_CONTENT,
)
def delete_credential(
    credential_id: UUID,
    db: Session = Depends(get_db),
    owner_id: str = Depends(get_owner_id),
):
    credential = get_owned_credential(db, credential_id, owner_id)

    db.delete(credential)
    commit_changes(db)


"""AUDIT EVENTS ENDPOINTS"""


@admin_router.get("/audit-events", response_model=list[AuditEventResponse])
def list_audit_events(
    agent_id: UUID | None = None,
    event_type: str | None = None,
    outcome: str | None = None,
    limit: int = 50,
    offset: int = 0,
    db: Session = Depends(get_db),
    owner_id: str = Depends(get_owner_id),
):
    limit = min(max(limit, 1), 100)
    offset = max(offset, 0)

    statement = select(AuditEvent).where(AuditEvent.owner_id == owner_id)

    if agent_id is not None:
        statement = statement.where(AuditEvent.agent_id == agent_id)

    if event_type is not None:
        statement = statement.where(AuditEvent.event_type == event_type)

    if outcome is not None:
        statement = statement.where(AuditEvent.outcome == outcome)

    statement = (
        statement.order_by(desc(AuditEvent.created_at), desc(AuditEvent.id))
        .limit(limit)
        .offset(offset)
    )

    return db.scalars(statement).all()


@admin_router.get("/stats", response_model=StatsResponse)
def dashboard_stats(
    db: Session = Depends(get_db), owner_id: str = Depends(get_owner_id)
):
    agents_total = (
        db.scalar(
            select(func.count()).select_from(Agent).where(Agent.owner_id == owner_id)
        )
        or 0
    )
    agents_active = (
        db.scalar(
            select(func.count())
            .select_from(Agent)
            .where(Agent.owner_id == owner_id, Agent.status == "active")
        )
        or 0
    )

    credentials_total = (
        db.scalar(
            select(func.count())
            .select_from(Credential)
            .join(Agent, Credential.agent_id == Agent.id)
            .where(Agent.owner_id == owner_id)
        )
        or 0
    )

    capabilities_active = (
        db.scalar(
            select(func.count())
            .select_from(Capability)
            .join(Agent, Capability.agent_id == Agent.id)
            .where(
                Agent.owner_id == owner_id,
                Capability.revoked_at.is_(None),
                Capability.expires_at > datetime.now(timezone.utc),
            )
        )
        or 0
    )

    permissions_total = (
        db.scalar(
            select(func.count())
            .select_from(Permission)
            .join(Capability, Permission.capability_id == Capability.id)
            .join(Agent, Capability.agent_id == Agent.id)
            .where(Agent.owner_id == owner_id)
        )
        or 0
    )

    today = datetime.now(timezone.utc).replace(
        hour=0, minute=0, second=0, microsecond=0
    )
    audit_events_today = (
        db.scalar(
            select(func.count())
            .select_from(AuditEvent)
            .where(AuditEvent.owner_id == owner_id, AuditEvent.created_at >= today)
        )
        or 0
    )
    audit_events_denied_today = (
        db.scalar(
            select(func.count())
            .select_from(AuditEvent)
            .where(
                AuditEvent.owner_id == owner_id,
                AuditEvent.created_at >= today,
                AuditEvent.outcome == "denied",
            )
        )
        or 0
    )

    return StatsResponse(
        agents_total=agents_total,
        agents_active=agents_active,
        credentials_total=credentials_total,
        capabilities_active=capabilities_active,
        permissions_total=permissions_total,
        audit_events_today=audit_events_today,
        audit_events_denied_today=audit_events_denied_today,
    )


# Include routers last so every route above is registered first.
app.include_router(admin_router)
app.include_router(execution_router)
