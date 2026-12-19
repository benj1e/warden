import httpx
import pytest

from warden_sdk import WardenClient, WardenError


def test_get_agent_sends_capability_token():
    def handler(request: httpx.Request) -> httpx.Response:
        assert request.method == "GET"
        assert request.url.path == "/agent/me"
        assert request.headers["Authorization"] == "Bearer test-capability"
        return httpx.Response(200, json={"agent_id": "agent-1", "capability_id": "cap-1"})

    with WardenClient(
        "http://warden.test/",
        "test-capability",
        transport=httpx.MockTransport(handler),
    ) as client:
        assert client.get_agent() == {
            "agent_id": "agent-1",
            "capability_id": "cap-1",
        }


def test_execute_sends_operation_and_params():
    def handler(request: httpx.Request) -> httpx.Response:
        assert request.method == "POST"
        assert request.url.path == "/executions"
        assert request.read() == b'{"operation":"crm.get_customer","params":{"customer_id":1}}'
        return httpx.Response(
            200,
            json={
                "execution_id": "execution-1",
                "operation": "crm.get_customer",
                "result": {"name": "Ada"},
            },
        )

    with WardenClient(
        "http://warden.test",
        "test-capability",
        transport=httpx.MockTransport(handler),
    ) as client:
        result = client.execute("crm.get_customer", {"customer_id": 1})

    assert result["result"]["name"] == "Ada"


def test_api_errors_keep_status_and_detail():
    def handler(_: httpx.Request) -> httpx.Response:
        return httpx.Response(403, json={"detail": "Insufficient permissions"})

    with WardenClient(
        "http://warden.test",
        "test-capability",
        transport=httpx.MockTransport(handler),
    ) as client:
        with pytest.raises(WardenError) as error:
            client.execute("crm.update_customer_email", {"customer_id": 1, "email": "a@b.com"})

    assert error.value.status_code == 403
    assert error.value.detail == "Insufficient permissions"


def test_missing_configuration_is_rejected():
    with pytest.raises(ValueError):
        WardenClient("", "token")

    with pytest.raises(ValueError):
        WardenClient("http://warden.test", "")
