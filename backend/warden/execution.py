import json
from typing import Any
from uuid import UUID, uuid4

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from warden.audit import record_audit_event
from warden.auth import get_current_capability
from warden.browser import LoginFailed, PolicyViolation, run_operation
from warden.database import get_db
from warden.models import Agent, Capability, Credential
from warden.operations import REGISTRY, RecordNotFound, validate_params
from warden.policies import has_permission
from warden.vault import credential_aad, decrypt_credential

router = APIRouter(tags=["executions"])


class ExecutionRequest(BaseModel):
    operation: str = Field(min_length=1, max_length=100)
    params: dict[str, Any] = Field(default_factory=dict, max_length=20)

    model_config = ConfigDict(extra="forbid")


class ExecutionResponse(BaseModel):
    execution_id: UUID
    operation: str
    result: dict[str, Any]


def _load_login(db: Session, agent_id: UUID, provider: str) -> tuple[str, str] | None:
    credential = db.scalars(
        select(Credential)
        .where(Credential.agent_id == agent_id, Credential.provider == provider)
        .order_by(Credential.created_at.desc())
        .limit(1)
    ).first()

    if credential is None:
        return None

    secret = decrypt_credential(
        credential.ciphertext,
        credential.nonce,
        credential_aad(credential.id, credential.agent_id),
        credential.key_version,
    )
    data = json.loads(secret)

    return data["username"], data["password"]


@router.post("/executions", response_model=ExecutionResponse)
def create_execution(
    request: ExecutionRequest,
    capability: Capability = Depends(get_current_capability),
    db: Session = Depends(get_db),
):
    return perform_execution(
        db,
        agent_id=capability.agent_id,
        capability_id=capability.id,
        request=request,
        source="agent",
    )


def perform_execution(
    db: Session,
    *,
    agent_id: UUID,
    capability_id: UUID,
    request: ExecutionRequest,
    source: str,
) -> ExecutionResponse:
    """The whole gateway flow. `source` is "agent" or "dashboard" and is audited."""
    execution_id = uuid4()
    owner_id = db.scalar(select(Agent.owner_id).where(Agent.id == agent_id))

    def log(event_type, outcome, reason, op=None, details=None):
        record_audit_event(
            db,
            event_type=event_type,
            outcome=outcome,
            agent_id=agent_id,
            capability_id=capability_id,
            execution_id=execution_id,
            owner_id=owner_id,
            resource=op.resource if op else None,
            action=op.action if op else None,
            reason=reason,
            details={**(details or {}), "source": source},
        )
        db.commit()

    op = REGISTRY.get(request.operation)
    if op is None:
        log(
            "execution",
            "rejected",
            "Unknown operation",
            details={"operation": request.operation},
        )
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Unknown operation")

    # Resource and action come from the registry, never from the request.
    if not has_permission(db, capability_id, op.resource, op.action):
        log(
            "authorization",
            "denied",
            "Capability does not have the required permission",
            op,
            {"operation": op.name},
        )
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Insufficient permissions")

    log("authorization", "allowed", "Permission granted", op, {"operation": op.name})

    try:
        validate_params(op, request.params)
    except ValueError as exc:
        log("execution", "rejected", str(exc), op, {"operation": op.name})
        raise HTTPException(422, str(exc))

    try:
        login = _load_login(db, agent_id, op.provider)
    except Exception as exc:
        log(
            "execution",
            "failed",
            "Stored credential could not be read",
            op,
            {"operation": op.name, "error_type": type(exc).__name__},
        )
        raise HTTPException(
            status.HTTP_500_INTERNAL_SERVER_ERROR, "Credential could not be read"
        )

    if login is None:
        log(
            "execution",
            "failed",
            "No credential stored for this provider",
            op,
            {"operation": op.name, "provider": op.provider},
        )
        raise HTTPException(
            status.HTTP_409_CONFLICT, "No credential stored for this provider"
        )

    username, password = login

    try:
        result = run_operation(op, request.params, username, password)
    except PolicyViolation as exc:
        log(
            "execution",
            "blocked",
            "Browser attempted a request the operation does not allow",
            op,
            {"operation": op.name, "violations": str(exc)},
        )
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Operation blocked by policy")
    except RecordNotFound:
        log(
            "execution",
            "failed",
            "Target record not found",
            op,
            {"operation": op.name},
        )
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Record not found")
    except LoginFailed:
        log(
            "execution",
            "failed",
            "Target application rejected the stored credentials",
            op,
            {"operation": op.name},
        )
        raise HTTPException(
            status.HTTP_502_BAD_GATEWAY,
            "Target application rejected the stored credentials",
        )
    except Exception as exc:
        # Log the exception type only, never its message.
        log(
            "execution",
            "failed",
            "Execution error",
            op,
            {"operation": op.name, "error_type": type(exc).__name__},
        )
        raise HTTPException(status.HTTP_500_INTERNAL_SERVER_ERROR, "Execution failed")

    log(
        "execution",
        "success",
        "Operation completed",
        op,
        {"operation": op.name, "params": sorted(request.params)},
    )

    return ExecutionResponse(
        execution_id=execution_id,
        operation=op.name,
        result=result,
    )
