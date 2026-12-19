import re
from typing import Any
from urllib.parse import urlparse

from playwright.sync_api import Page, Route, sync_playwright

from warden.operations import Operation

SAFE_METHODS = {"GET", "HEAD"}


class LoginFailed(Exception):
    """The target application rejected the stored credentials."""


class PolicyViolation(Exception):
    """The browser tried to do something the operation is not allowed to do."""


def _make_guard(op: Operation, state: dict[str, bool], violations: list[str]):
    def guard(route: Route) -> None:
        request = route.request
        parsed = urlparse(request.url)
        origin = f"{parsed.scheme}://{parsed.netloc}"

        if origin != op.origin:
            violations.append(f"blocked origin {origin}")
            route.abort()
            return

        if request.method not in SAFE_METHODS:
            is_login = (
                state["logging_in"]
                and request.method == "POST"
                and parsed.path == op.login_path
            )
            is_permitted_write = (
                op.action != "read"
                and request.method in op.write_methods
                and op.write_path_pattern is not None
                and re.fullmatch(op.write_path_pattern, parsed.path) is not None
            )

            if not (is_login or is_permitted_write):
                violations.append(f"blocked {request.method} {parsed.path}")
                route.abort()
                return

        route.continue_()

    return guard


def _login(page: Page, op: Operation, username: str, password: str) -> None:
    page.goto(op.origin + op.login_path)
    page.fill("#username", username)
    page.fill("#password", password)

    with page.expect_navigation():
        page.click("#submit")

    if urlparse(page.url).path == op.login_path:
        raise LoginFailed("Login to target application failed")


def run_operation(
    op: Operation,
    params: dict[str, Any],
    username: str,
    password: str,
    headless: bool = True,
) -> dict[str, Any]:
    violations: list[str] = []
    state = {"logging_in": True}

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=headless)
        try:
            context = browser.new_context(
                accept_downloads=False,
                service_workers="block",
            )
            context.route("**/*", _make_guard(op, state, violations))

            page = context.new_page()
            page.set_default_timeout(10_000)
            page.set_default_navigation_timeout(10_000)

            _login(page, op, username, password)
            state["logging_in"] = False

            result = op.handler(page, params)

        except Exception as exc:
            if violations:
                raise PolicyViolation("; ".join(violations)) from None
            raise
        finally:
            browser.close()

    if violations:
        raise PolicyViolation("; ".join(violations))

    return result