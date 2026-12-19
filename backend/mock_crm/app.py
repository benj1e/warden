import secrets
from html import escape

from fastapi import Cookie, FastAPI, Form
from fastapi.responses import HTMLResponse, RedirectResponse

app = FastAPI(title="Mock CRM")

USERS = {"demo": "demo-password"}
SESSIONS: set[str] = set()
CUSTOMERS = {
    1: {"name": "Ada Lovelace", "email": "ada@example.com", "plan": "pro"},
    2: {"name": "Alan Turing", "email": "alan@example.com", "plan": "free"},
    3: {"name": "Grace Hopper", "email": "grace@example.com", "plan": "enterprise"},
}

LOGIN_FORM = """
<h1>Mock CRM login</h1>
<form method="post" action="/login">
  <input id="username" name="username">
  <input id="password" name="password" type="password">
  <button id="submit" type="submit">Sign in</button>
</form>
"""


def html(body: str, status: int = 200) -> HTMLResponse:
    return HTMLResponse(
        f"<!doctype html><html><body>{body}</body></html>", status_code=status
    )


def to_login() -> RedirectResponse:
    return RedirectResponse("/login", status_code=303)


@app.get("/login")
def login_page():
    return html(LOGIN_FORM)


@app.post("/login")
def login(username: str = Form(), password: str = Form()):
    if USERS.get(username) != password:
        return html('<p id="error">Invalid credentials</p>' + LOGIN_FORM, 401)

    token = secrets.token_urlsafe(16)
    SESSIONS.add(token)

    response = RedirectResponse("/customers", status_code=303)
    response.set_cookie("crm_session", token, httponly=True, samesite="lax")
    return response


@app.get("/customers")
def list_customers(crm_session: str | None = Cookie(default=None)):
    if crm_session not in SESSIONS:
        return to_login()

    rows = "".join(
        f'<li><a href="/customers/{cid}">{escape(c["name"])}</a></li>'
        for cid, c in CUSTOMERS.items()
    )
    return html(f"<h1>Customers</h1><ul>{rows}</ul>")


@app.get("/customers/{customer_id}")
def get_customer(customer_id: int, crm_session: str | None = Cookie(default=None)):
    if crm_session not in SESSIONS:
        return to_login()

    customer = CUSTOMERS.get(customer_id)
    if customer is None:
        return html("<p>Customer not found</p>", 404)

    return html(
        f"""
<h1>Customer {customer_id}</h1>
<p>Name: <span id="name">{escape(customer["name"])}</span></p>
<p>Email: <span id="email">{escape(customer["email"])}</span></p>
<p>Plan: <span id="plan">{escape(customer["plan"])}</span></p>
<form method="post" action="/customers/{customer_id}/email">
  <input id="email-input" name="email">
  <button id="save" type="submit">Save</button>
</form>
"""
    )


@app.post("/customers/{customer_id}/email")
def update_email(
    customer_id: int,
    email: str = Form(),
    crm_session: str | None = Cookie(default=None),
):
    if crm_session not in SESSIONS:
        return to_login()

    customer = CUSTOMERS.get(customer_id)
    if customer is None:
        return html("<p>Customer not found</p>", 404)

    customer["email"] = email
    return RedirectResponse(f"/customers/{customer_id}", status_code=303)