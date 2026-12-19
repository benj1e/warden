# Warden private beta runbook

This guide prepares Warden for a small, invited private beta. It is not a production security certification. Complete the release gates at the end before opening access to external testers.

## 1. Clerk application

Use the existing Warden Clerk application. Do not create a second application.

In the Clerk Dashboard:

1. Enable the sign-in methods you want to support (email, Google, and GitHub are sufficient for the initial beta).
2. Configure the allowed redirect/origin URLs for the dashboard domain.
3. For local testing, allow `http://localhost:3000`.
4. Copy the publishable key and secret key into the appropriate local or deployment environment files. Never commit the secret key or paste it into chat.
5. Record the instance issuer URL and JWKS endpoint from Clerk. They are not the publishable key or secret key.

For a deployed dashboard, use the exact HTTPS dashboard origin as the authorized party. The backend verifies the JWT signature, issuer, expiry, not-before, and configured authorized party. Leave `CLERK_AUDIENCE` empty unless you have configured and verified a matching audience claim in Clerk.

## 2. Local Clerk sign-in test

Keep PostgreSQL and the Mock CRM running using the normal local setup in the README. Configure the repository-root `.env`:

```dotenv
AUTH_PROVIDER=clerk
CLERK_ISSUER=https://your-instance.clerk.accounts.dev
CLERK_JWKS_URL=https://your-instance.clerk.accounts.dev/.well-known/jwks.json
CLERK_AUTHORIZED_PARTY=http://localhost:3000
CLERK_AUDIENCE=
MASTER_ENCRYPTION_KEY=your-base64-encoded-32-byte-key
```

Configure `frontend/.env.local`:

```dotenv
WARDEN_AUTH_PROVIDER=clerk
WARDEN_API_URL=http://localhost:8000
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=pk_test_replace_me
CLERK_SECRET_KEY=sk_test_replace_me
NEXT_PUBLIC_CLERK_SIGN_IN_URL=/sign-in
NEXT_PUBLIC_CLERK_SIGN_UP_URL=/sign-up
NEXT_PUBLIC_CLERK_SIGN_IN_FALLBACK_REDIRECT_URL=/
NEXT_PUBLIC_CLERK_SIGN_UP_FALLBACK_REDIRECT_URL=/
```

Start the API, Mock CRM, and frontend. Visit `http://localhost:3000/sign-in` and sign in with a real test account in your Clerk development instance. Verify that:

- Email sign-in works.
- Google sign-in works.
- GitHub sign-in works.
- A successful sign-in returns to the Warden dashboard.
- The profile menu appears.
- Signing out returns protected dashboard routes to the sign-in flow.
- An authenticated user can register an agent and see only their own workspace data.
- A second test user sees a separate, empty workspace.

The application uses the Clerk user's verified `sub` claim as the Warden owner ID. Agent capability tokens remain independent from Clerk sessions.

## 3. Prepare deployment environment files

The Docker Compose beta stack expects three untracked environment files. Copy the examples and fill in real values:

- `.env.beta.example` → `.env.beta`
- `backend/.env.beta.example` → `backend/.env.beta`
- `frontend/.env.beta.example` → `frontend/.env.beta`

Generate a fresh encryption key:

```bash
openssl rand -base64 32
```

Use the output for `MASTER_ENCRYPTION_KEY`. Keep a securely stored backup of this key: losing it makes existing encrypted credentials unrecoverable. Do not rotate it without a migration plan.

Use a long, URL-safe alphanumeric PostgreSQL password in `.env.beta`; the Compose file uses it in `DATABASE_URL`. Do not use a password containing URL-reserved characters unless you URL-encode it correctly.

Set the following values:

- Root `.env.beta`: PostgreSQL user/password/database and `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`.
- `backend/.env.beta`: database URL, master encryption key, `AUTH_PROVIDER=clerk`, Clerk issuer/JWKS/authorized party, and `MOCK_CRM_ORIGIN=http://mock-crm:8001`.
- `frontend/.env.beta`: `WARDEN_AUTH_PROVIDER=clerk`, `WARDEN_API_URL=http://backend:8000`, Clerk publishable key, and Clerk secret key.

Use Clerk production-instance keys and the actual issuer/JWKS URLs when moving beyond a local development test. Set `CLERK_AUTHORIZED_PARTY` to the exact HTTPS dashboard origin, without a path or trailing slash.

## 4. Start the Docker beta stack

From the repository root:

```bash
docker compose --env-file .env.beta -f docker-compose.beta.yml up -d --build
docker compose --env-file .env.beta -f docker-compose.beta.yml ps
```

The stack includes:

- PostgreSQL with a persistent named volume.
- The Mock CRM on the internal Compose network.
- FastAPI, which applies Alembic migrations before starting.
- The Next.js dashboard, which forwards authenticated requests to FastAPI over the internal network.

The dashboard is bound to host loopback port 3000 and the API to host loopback port 8000. Put both behind a TLS-terminating reverse proxy:

- Dashboard hostname → `127.0.0.1:3000`
- Agent API hostname → `127.0.0.1:8000`

The API needs a publicly reachable HTTPS hostname for remote agent SDK clients. Keep the Mock CRM internal; do not publish port 8001. Configure DNS and TLS before inviting testers. The Compose file does not configure a reverse proxy, DNS, firewall, backups, or monitoring.

The frontend dependency lockfile still needs a refresh after the Clerk SDK addition. The Docker build currently uses `npm install` for that reason. Before a stable production release, run `npm install` in `frontend`, commit the regenerated `package-lock.json`, and change the Docker build to `npm ci` for reproducible installs.

After the reverse proxy is configured, set `CLERK_AUTHORIZED_PARTY` to the dashboard hostname and update Clerk's allowed origins/redirect URLs. Remote Python SDK clients should use the API HTTPS hostname.

Useful commands:

```bash
docker compose --env-file .env.beta -f docker-compose.beta.yml logs -f backend frontend
docker compose --env-file .env.beta -f docker-compose.beta.yml down
```

Do not use `down -v` unless you intentionally want to delete the PostgreSQL data volume.

## 5. Private beta acceptance checklist

- [ ] CI is green for every pull request merged to `main`.
- [ ] Clerk email, Google, and GitHub sign-in work against the configured instance.
- [ ] Sign-out and protected-route redirects work.
- [ ] Two separate Clerk users cannot view or modify each other's agents, capabilities, credentials, or audit events.
- [ ] Credential API responses, logs, errors, and frontend never expose plaintext secrets.
- [ ] Capability expiry and revocation are verified.
- [ ] Read-only operations cannot submit writes; write operations are restricted to their declared methods and paths.
- [ ] PostgreSQL backups and a restore test are in place.
- [ ] Encryption key backup and recovery are documented and tested.
- [ ] HTTPS, firewall rules, host updates, and database access restrictions are configured.
- [ ] Error monitoring and operational logs are available without recording secrets or bearer tokens.

## 6. Release gates still outstanding

The Compose files are deployment scaffolding, not evidence that the deployment is secure. Before external testers use real credentials, Warden still needs a documented review of:

- Browser runtime isolation, sandboxing, CPU/memory/process limits, and outbound network restrictions.
- Rate limiting and abuse protection for human and agent endpoints.
- Master encryption key rotation, backup, recovery, and credential re-encryption.
- Tamper-evident audit retention and operational monitoring.
- Production Clerk configuration, TLS/reverse-proxy headers, backup/restore, and incident response.
- A full security review of every management route and tenant boundary.

Use the Mock CRM for the first beta workflow. Its demo login is not a production credential and the included CRM is not a real third-party integration.
