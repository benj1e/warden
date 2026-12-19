"""Standalone check, no database or API needed.

Terminal 1: uv run uvicorn --app-dir backend mock_crm.app:app --port 8001
Terminal 2: uv run python backend/try_browser.py
"""
from dataclasses import replace

from warden.browser import LoginFailed, PolicyViolation, run_operation
from warden.operations import REGISTRY

USER, PASSWORD = "demo", "demo-password"

read_op = REGISTRY["crm.get_customer"]
write_op = REGISTRY["crm.update_customer_email"]

print("read:", run_operation(read_op, {"customer_id": 1}, USER, PASSWORD))

print(
    "write:",
    run_operation(
        write_op,
        {"customer_id": 1, "email": "ada.new@example.com"},
        USER,
        PASSWORD,
    ),
)

# Same write handler, but declared read-only. The guard must block it.
disguised = replace(write_op, action="read")
try:
    run_operation(disguised, {"customer_id": 1, "email": "evil@example.com"}, USER, PASSWORD)
    print("FAIL: write was not blocked")
except PolicyViolation as exc:
    print("blocked as expected:", exc)

# Wrong password must fail cleanly.
try:
    run_operation(read_op, {"customer_id": 1}, USER, "wrong")
except LoginFailed as exc:
    print("bad login handled:", exc)