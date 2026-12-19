from uuid import uuid4

from warden.audit import record_audit_event
from warden.models import AuditEvent


def test_record_audit_event(db_session):
    event = record_audit_event(
        db_session,
        event_type="authorization",
        outcome="denied",
        resource="crm",
        action="read",
        reason="Permission denied",
    )

    db_session.commit()

    saved_event = db_session.get(AuditEvent, event.id)

    assert saved_event is not None
    assert saved_event.event_type == "authorization"
    assert saved_event.outcome == "denied"
    assert saved_event.resource == "crm"
    assert saved_event.action == "read"

    
def test_audit_event_does_not_require_agent_or_capability(db_session):
    event = record_audit_event(
        db_session,
        event_type="execution",
        outcome="failed",
        reason="Browser worker failed",
    )

    db_session.commit()

    saved_event = db_session.get(AuditEvent, event.id)

    assert saved_event is not None
    assert saved_event.agent_id is None
    assert saved_event.capability_id is None
    assert saved_event.outcome == "failed"


def test_audit_event_details_are_persisted(db_session):
    event = record_audit_event(
        db_session,
        event_type="execution",
        outcome="succeeded",
        details={"operation": "get_customer"},
    )

    db_session.commit()

    saved_event = db_session.get(AuditEvent, event.id)

    assert saved_event.details == {"operation": "get_customer"}