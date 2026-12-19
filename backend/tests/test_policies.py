from datetime import datetime, timedelta, timezone

from tests.conftest import db_session
from warden.models import Agent, Capability
from warden.policies import grant_permission, has_permission


def test_permission_grant_and_denial(db_session):
    agent = Agent(name="research-agent", owner_id="test-owner")
    db_session.add(agent)
    db_session.flush()

    capability = Capability(
        agent_id=agent.id,
        token_hash="a" * 64,
        expires_at=datetime.now(timezone.utc) + timedelta(hours=1),
    )
    db_session.add(capability)
    db_session.flush()

    grant_permission(
        db_session,
        capability.id,
        "customers",
        "read",
    )

    assert has_permission(db_session, capability.id, "customers", "read")

    assert not has_permission(db_session, capability.id, "customers", "delete")
