from fastapi import FastAPI, Depends, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from uuid import UUID
from datetime import datetime, timezone

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from warden.database import get_db
from warden.models import Agent, Permission, Capability, Credential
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
)
from warden.policies import grant_permission
from warden.vault import encrypt_credential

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


@app.post(
    "/agents",
    response_model=AgentResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_agent(
    agent_data: AgentCreate,
    db: Session = Depends(get_db),
):
    agent = Agent(
        name=agent_data.name,
        description=agent_data.description,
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


@app.get("/agents", response_model=list[AgentResponse])
def list_agents(db: Session = Depends(get_db)):
    return db.scalars(select(Agent)).all()


@app.get("/agents/{agent_id}", response_model=AgentResponse)
def get_agent(
    agent_id: UUID,
    db: Session = Depends(get_db),
):
    agent = db.get(Agent, agent_id)

    if agent is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Agent not found",
        )

    return agent


@app.patch("/agents/{agent_id}", response_model=AgentResponse)
def update_agent(
    agent_id: UUID,
    agent_data: AgentUpdate,
    db: Session = Depends(get_db),
):
    agent = db.get(Agent, agent_id)

    if agent is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Agent not found",
        )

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


@app.post(
    "/agents/{agent_id}/capabilities",
    response_model=CapabilityIssued,
    status_code=status.HTTP_201_CREATED,
)
def issue_capability(
    agent_id: UUID,
    capability_data: CapabilityCreate,
    db: Session = Depends(get_db),
):
    agent = db.get(Agent, agent_id)

    if agent is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Agent not found",
        )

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


@app.get(
    "/agents/{agent_id}/capabilities",
    response_model=list[CapabilityResponse],
)
def list_capabilities(
    agent_id: UUID,
    db: Session = Depends(get_db),
):
    agent = db.get(Agent, agent_id)

    if agent is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Agent not found",
        )

    statement = select(Capability).where(Capability.agent_id == agent_id)

    return db.scalars(statement).all()


@app.patch(
    "/capabilities/{capability_id}/revoke",
    response_model=CapabilityResponse,
)
def revoke_capability(
    capability_id: UUID,
    db: Session = Depends(get_db),
):
    capability = db.get(Capability, capability_id)

    if capability is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Capability not found",
        )

    if capability.revoked_at is None:
        capability.revoked_at = datetime.now(timezone.utc)
        commit_changes(db)
        db.refresh(capability)

    return capability


"""PERMISSIONS ENDPOINTS"""


@app.post(
    "/capabilities/{capability_id}/permissions",
    response_model=PermissionResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_permission(
    capability_id: UUID,
    permission_data: PermissionCreate,
    db: Session = Depends(get_db),
):
    capability = db.get(Capability, capability_id)

    if capability is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Capability not found",
        )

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


@app.get(
    "/capabilities/{capability_id}/permissions",
    response_model=list[PermissionResponse],
)
def list_permissions(
    capability_id: UUID,
    db: Session = Depends(get_db),
):
    capability = db.get(Capability, capability_id)

    if capability is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Capability not found",
        )

    statement = select(Permission).where(Permission.capability_id == capability_id)

    return db.scalars(statement).all()


@app.delete(
    "/capabilities/{capability_id}/permissions/{permission_id}",
    status_code=status.HTTP_204_NO_CONTENT,
)
def delete_permission(
    capability_id: UUID,
    permission_id: UUID,
    db: Session = Depends(get_db),
):
    permission = db.get(Permission, permission_id)

    if permission is None or permission.capability_id != capability_id:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Permission not found",
        )

    db.delete(permission)
    commit_changes(db)


"""CREDENTIALS ENDPOINTS"""


@app.post(
    "/agents/{agent_id}/credentials",
    response_model=CredentialResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_agent_credential(
    agent_id: UUID,
    payload: CredentialCreate,
    db: Session = Depends(get_db),
):
    agent = db.get(Agent, agent_id)

    if agent is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Agent not found",
        )

    if agent.status != "active":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot add credentials to an inactive agent",
        )

    ciphertext, nonce = encrypt_credential(payload.secret)

    credential = Credential(
        agent_id=agent_id,
        provider=payload.provider,
        ciphertext=ciphertext,
        nonce=nonce,
        key_version=1,
    )

    db.add(credential)
    commit_changes(db)
    db.refresh(credential)

    return credential


@app.get(
    "/agents/{agent_id}/credentials",
    response_model=list[CredentialResponse],
)
def list_agent_credentials(
    agent_id: UUID,
    db: Session = Depends(get_db),
):
    agent = db.get(Agent, agent_id)

    if agent is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Agent not found",
        )

    statement = select(Credential).where(Credential.agent_id == agent_id)

    return db.scalars(statement).all()


@app.delete(
    "/credentials/{credential_id}",
    status_code=status.HTTP_204_NO_CONTENT,
)
def delete_credential(
    credential_id: UUID,
    db: Session = Depends(get_db),
):
    credential = db.get(Credential, credential_id)

    if credential is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Credential not found",
        )

    db.delete(credential)
    commit_changes(db)
