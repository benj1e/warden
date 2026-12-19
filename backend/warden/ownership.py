from uuid import UUID

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from warden.models import Agent, Capability, Credential

# A resource that belongs to someone else returns 404, the same as one that
# does not exist, so callers cannot probe for other users' IDs.


def get_owned_agent(db: Session, agent_id: UUID, owner_id: str) -> Agent:
    agent = db.scalar(
        select(Agent).where(Agent.id == agent_id, Agent.owner_id == owner_id)
    )

    if agent is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Agent not found")

    return agent


def get_owned_capability(db: Session, capability_id: UUID, owner_id: str) -> Capability:
    capability = db.scalar(
        select(Capability)
        .join(Agent, Capability.agent_id == Agent.id)
        .where(Capability.id == capability_id, Agent.owner_id == owner_id)
    )

    if capability is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Capability not found")

    return capability


def get_owned_credential(db: Session, credential_id: UUID, owner_id: str) -> Credential:
    credential = db.scalar(
        select(Credential)
        .join(Agent, Credential.agent_id == Agent.id)
        .where(Credential.id == credential_id, Agent.owner_id == owner_id)
    )

    if credential is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Credential not found")

    return credential