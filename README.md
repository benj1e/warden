# Warden

Warden is an access-control gateway between AI agents and the applications they use. Agents request named operations; Warden authenticates the capability, checks its permissions, retrieves an encrypted credential, and executes a predefined operation through a guarded browser session.

> **Development prototype. Not production-ready.** The current dashboard uses a fixed development owner and a shared admin API key. Do not expose it publicly or use real customer credentials. See [the threat model](docs/threat-model.md).

## Current capabilities

- Register agents and issue expiring, revocable capability tokens.
- Grant resource/action permissions to each capability.
- Store application credentials encrypted with AES-256-GCM.
- Execute predefined browser operations through Playwright.
- Enforce operation-level origin and HTTP-method restrictions.
- Record authorization and execution outcomes in owner-scoped audit events.
- View workspace metrics, recent activity, audit logs, credentials, and operation metadata in the dashboard.
- Test an operation from an agent's page through the same execution pipeline used by agent clients.

The included Mock CRM is a local demonstration target, not a real integration.

## Architecture

- `backend/warden`: FastAPI API, SQLAlchemy models, capability auth, permission checks, credential vault, browser guard, and operation registry.
- `backend/mock_crm`: small local app used for the browser demo.
- `frontend`: Next.js dashboard and server-side API proxy.
- `backend/migrations`: Alembic database migrations.
- `docs/threat-model.md`: current security controls, limitations, and release-readiness requirements.

## Requirements

- Python 3.12+
- [uv](https://docs.astral.sh/uv/)
- Node.js 22+
- Docker (for the local PostgreSQL instance)
- Playwright Chromium

## Local setup

### 1. Configure environment

At the repository root:

```bash
cp .env.example .env
```

Set a unique admin key and generate a 32-byte master key. For example:

```bash
openssl rand -base64 32
```

Put the generated value in `MASTER_ENCRYPTION_KEY` and set `ADMIN_API_KEY` to a long random value in `.env`. Do not commit `.env`.

### 2. Start PostgreSQL

```bash
docker compose up -d db
```

### 3. Install backend dependencies and browser

```bash
uv sync --dev
uv run playwright install chromium
```

### 4. Apply migrations

```bash
uv run alembic upgrade head
```

### 5. Start the backend services

Use separate terminals from the repository root.

Warden API:

```bash
uv run uvicorn warden.main:app --app-dir backend --reload --port 8000
```

Mock CRM:

```bash
uv run uvicorn mock_crm.app:app --app-dir backend --reload --port 8001
```

The Mock CRM demo login is `demo` / `demo-password`. It is only for local development.

### 6. Configure and start the dashboard

Copy the frontend environment template and set `WARDEN_ADMIN_API_KEY` to the same local development key:

```bash
cd frontend
cp .env.example .env.local
npm ci
npm run dev
```

The Clerk variables in this template are placeholders only; Clerk is not active yet.

Open [http://localhost:3000](http://localhost:3000).

## Try the demo

1. Register an agent from the dashboard.
2. Issue an active capability and grant `crm` / `read`.
3. Open **Credentials** and add a credential for that agent:
   - Provider: `mock_crm`
   - Secret JSON: `{"username":"demo","password":"demo-password"}`
4. Open the agent and use **Test an operation**:
   - `crm.get_customer` with `{"customer_id":1}` should succeed.
   - `crm.update_customer_email` should be denied because the capability has only read access.
   - `crm.demo_blocked_write` is declared read-only but attempts a write; the browser guard should block it.
5. Review the outcome in **Overview** and **Audit logs**.

The dashboard test runner does not bypass agent permissions. It invokes the same execution function as a bearer-token request, and its source is recorded as `dashboard`.

## Python agent SDK

The SDK is a small synchronous client for agent capability tokens. It does not use the dashboard admin key or a human Clerk session.

From the repository root:

```bash
cd sdk
uv sync --dev
uv run pytest
```

After creating an agent in the dashboard, issue a capability, grant it `crm` / `read`, and store the `mock_crm` demo credential. Copy the capability token when it is issued; it is only shown once.

Run the example from the SDK directory:

```bash
export WARDEN_API_URL=http://localhost:8000
export WARDEN_CAPABILITY_TOKEN=your_capability_token
uv run python ../examples/demo_agent.py
```

The example demonstrates a successful customer read, a write denied by the capability's permissions, and a write attempt blocked by the browser policy.

## Clerk authentication

A fail-closed backend identity seam and environment placeholders are included, but Clerk authentication is **not enabled**. The dashboard still uses the development admin key. See [docs/clerk-integration.md](docs/clerk-integration.md) for the intended integration and the work still required.

## Tests and checks

Backend tests:

```bash
uv run pytest backend/tests
uv run ruff check backend/warden backend/tests
```

Frontend checks:

```bash
cd frontend
npm run lint
npx tsc --noEmit
```

GitHub Actions runs these backend and frontend checks on pushes and pull requests.

## Security

Read [docs/threat-model.md](docs/threat-model.md) before working on deployment or exposing Warden to other users. In particular, production authentication, tenant identity, secrets management and key recovery/rotation, browser isolation, network egress controls, rate limiting, and tamper-evident audit storage remain unfinished.
