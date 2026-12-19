from warden.browser import _make_guard
from warden.operations import CRM_ORIGIN, REGISTRY


class FakeRequest:
    def __init__(self, url: str, method: str):
        self.url = url
        self.method = method


class FakeRoute:
    def __init__(self, url: str, method: str):
        self.request = FakeRequest(url, method)
        self.aborted = False
        self.continued = False

    def abort(self):
        self.aborted = True

    def continue_(self):
        self.continued = True


def run_guard(operation_name: str, url: str, method: str, logging_in=False):
    violations = []
    state = {"logging_in": logging_in}
    route = FakeRoute(url, method)
    _make_guard(REGISTRY[operation_name], state, violations)(route)
    return route, violations


def test_read_operation_allows_same_origin_get():
    route, violations = run_guard(
        "crm.demo_blocked_write",
        f"{CRM_ORIGIN}/customers/1",
        "GET",
    )

    assert route.continued
    assert not route.aborted
    assert violations == []


def test_read_operation_blocks_write_attempt():
    route, violations = run_guard(
        "crm.demo_blocked_write",
        f"{CRM_ORIGIN}/customers/1/email",
        "POST",
    )

    assert route.aborted
    assert not route.continued
    assert violations == ["blocked POST /customers/1/email"]


def test_login_post_is_allowed_only_during_login():
    route, violations = run_guard(
        "crm.demo_blocked_write",
        f"{CRM_ORIGIN}/login",
        "POST",
        logging_in=True,
    )
    assert route.continued
    assert violations == []

    route, violations = run_guard(
        "crm.demo_blocked_write",
        f"{CRM_ORIGIN}/login",
        "POST",
        logging_in=False,
    )
    assert route.aborted
    assert violations == ["blocked POST /login"]


def test_read_operation_blocks_other_origins():
    route, violations = run_guard(
        "crm.demo_blocked_write",
        "https://example.com/customers/1",
        "GET",
    )

    assert route.aborted
    assert violations == ["blocked origin https://example.com"]


def test_write_operation_can_submit_only_to_its_declared_route():
    route, violations = run_guard(
        "crm.update_customer_email",
        f"{CRM_ORIGIN}/customers/1/email",
        "POST",
    )
    assert route.continued
    assert not route.aborted
    assert violations == []

    route, violations = run_guard(
        "crm.update_customer_email",
        f"{CRM_ORIGIN}/customers/1/email",
        "DELETE",
    )
    assert route.aborted
    assert violations == ["blocked DELETE /customers/1/email"]

    route, violations = run_guard(
        "crm.update_customer_email",
        f"{CRM_ORIGIN}/customers/1/admin",
        "POST",
    )
    assert route.aborted
    assert violations == ["blocked POST /customers/1/admin"]
