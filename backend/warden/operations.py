from dataclasses import dataclass
from typing import Any, Callable

from playwright.sync_api import Page

from warden.config import settings

CRM_ORIGIN = settings.mock_crm_origin.rstrip("/")


class RecordNotFound(Exception):
    pass


@dataclass(frozen=True)
class Operation:
    name: str
    resource: str
    action: str  # "read" or "write", declared here, never by the agent
    provider: str  # which stored credential this operation uses
    origin: str
    login_path: str
    params_schema: dict[str, type]
    handler: Callable[[Page, dict[str, Any]], dict[str, Any]]
    description: str = ""
    write_methods: frozenset[str] = frozenset()
    write_path_pattern: str | None = None


def validate_params(op: Operation, params: dict[str, Any]) -> None:
    if set(params) != set(op.params_schema):
        raise ValueError("Invalid parameters")

    for key, expected in op.params_schema.items():
        value = params[key]
        if isinstance(value, bool) or not isinstance(value, expected):
            raise ValueError(f"Parameter '{key}' must be {expected.__name__}")

    for value in params.values():
        if isinstance(value, str) and len(value) > 200:
            raise ValueError("Parameter too long")


def _open_customer(page: Page, customer_id: int) -> None:
    response = page.goto(f"{CRM_ORIGIN}/customers/{customer_id}")
    if response is not None and response.status == 404:
        raise RecordNotFound("Customer not found")


def get_customer(page: Page, params: dict[str, Any]) -> dict[str, Any]:
    _open_customer(page, params["customer_id"])
    return {
        "name": page.inner_text("#name"),
        "email": page.inner_text("#email"),
        "plan": page.inner_text("#plan"),
    }


def update_customer_email(page: Page, params: dict[str, Any]) -> dict[str, Any]:
    _open_customer(page, params["customer_id"])
    page.fill("#email-input", params["email"])
    with page.expect_navigation():
        page.click("#save")
    return {"email": page.inner_text("#email")}


REGISTRY: dict[str, Operation] = {
    op.name: op
    for op in [
        Operation(
            name="crm.get_customer",
            resource="crm",
            action="read",
            provider="mock_crm",
            origin=CRM_ORIGIN,
            login_path="/login",
            params_schema={"customer_id": int},
            handler=get_customer,
            description="Read a customer record from the CRM.",
        ),
        Operation(
            name="crm.update_customer_email",
            resource="crm",
            action="update",
            provider="mock_crm",
            origin=CRM_ORIGIN,
            login_path="/login",
            params_schema={"customer_id": int, "email": str},
            handler=update_customer_email,
            description="Update a customer's email address in the CRM.",
            write_methods=frozenset({"POST"}),
            write_path_pattern=r"/customers/\d+/email",
        ),
        Operation(
            name="crm.demo_blocked_write",
            resource="crm",
            action="read",
            provider="mock_crm",
            origin=CRM_ORIGIN,
            login_path="/login",
            params_schema={"customer_id": int, "email": str},
            handler=update_customer_email,
            description="Demonstrates a write attempt blocked by the browser policy.",
        ),
    ]
}