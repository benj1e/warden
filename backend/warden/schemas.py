from datetime import datetime
from uuid import UUID

from typing import Literal
from pydantic import BaseModel, ConfigDict, Field, field_validator


class AgentCreate(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    description: str | None = Field(default=None, max_length=1000)

    @field_validator("name")
    @classmethod
    def validate_name(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Agent name cannot be empty")
        return value


class AgentUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=100)
    description: str | None = Field(default=None, max_length=1000)
    status: Literal["active", "inactive"] | None = None

    @field_validator("name")
    @classmethod
    def validate_name(cls, value: str | None) -> str | None:
        if value is not None:
            value = value.strip()
            if not value:
                raise ValueError("Agent name cannot be empty")
        return value


class AgentResponse(BaseModel):
    id: UUID
    name: str
    description: str | None
    status: str
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class CapabilityCreate(BaseModel):
    expires_at: datetime

    @field_validator("expires_at")
    @classmethod
    def validate_expiry(cls, value: datetime) -> datetime:
        if value.tzinfo is None or value.utcoffset() is None:
            raise ValueError("Expiry must include a timezone")
        return value


class CapabilityResponse(BaseModel):
    id: UUID
    agent_id: UUID
    expires_at: datetime
    revoked_at: datetime | None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class CapabilityIssued(CapabilityResponse):
    token: str


class PermissionCreate(BaseModel):
    resource: str = Field(min_length=1, max_length=100)
    action: str = Field(min_length=1, max_length=100)

    @field_validator("resource", "action")
    @classmethod
    def validate_permission_values(cls, value: str) -> str:
        value = value.strip()

        if not value:
            raise ValueError("Permission values cannot be empty")

        return value


class PermissionResponse(BaseModel):
    id: UUID
    capability_id: UUID
    resource: str
    action: str

    model_config = ConfigDict(from_attributes=True)


class CredentialCreate(BaseModel):
    provider: str = Field(min_length=1, max_length=100)
    secret: str = Field(min_length=1, max_length=16_384)

    @field_validator("provider")
    @classmethod
    def validate_provider(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Credential provider cannot be empty")
        return value


class CredentialResponse(BaseModel):
    id: UUID
    agent_id: UUID
    provider: str
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class AuditEventResponse(BaseModel):
    id: UUID
    agent_id: UUID | None
    capability_id: UUID | None
    execution_id: UUID | None
    event_type: str
    resource: str | None
    action: str | None
    outcome: str
    reason: str | None
    details: dict | None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class StatsResponse(BaseModel):
    agents_total: int
    agents_active: int
    credentials_total: int
    capabilities_active: int
    permissions_total: int
    audit_events_today: int
    audit_events_denied_today: int
