import pytest
from sqlalchemy.exc import IntegrityError

from warden.identity import get_owner_id
from warden.main import app
from warden.models import Agent


def test_same_agent_name_allowed_for_different_owners(db_session):
    db_session.add_all(
        [
            Agent(name="CRM Bot", owner_id="user_a"),
            Agent(name="CRM Bot", owner_id="user_b"),
        ]
    )
    db_session.commit()


def test_duplicate_agent_name_rejected_for_same_owner(db_session):
    db_session.add(Agent(name="CRM Bot", owner_id="user_a"))
    db_session.commit()

    db_session.add(Agent(name="CRM Bot", owner_id="user_a"))
    with pytest.raises(IntegrityError):
        db_session.commit()


def test_agent_requires_an_owner(db_session):
    db_session.add(Agent(name="Orphan"))
    with pytest.raises(IntegrityError):
        db_session.commit()


def test_created_agent_belongs_to_caller_and_is_listed_only_for_them(client):
    assert client.post("/agents", json={"name": "Mine"}).status_code == 201
    assert [a["name"] for a in client.get("/agents").json()] == ["Mine"]

    app.dependency_overrides[get_owner_id] = lambda: "someone-else"
    assert client.get("/agents").json() == []
