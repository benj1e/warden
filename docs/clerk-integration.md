# Clerk Integration Skeleton

**Status:** Not implemented. This document and the configuration placeholders are scaffolding only.

Warden currently uses a fixed development owner (`local-dev-user`) and a shared admin API key for dashboard management routes. The Python agent SDK uses capability bearer tokens; those tokens are separate from human dashboard authentication.

## Intended authentication flow

1. Clerk authenticates a human user in the Next.js dashboard.
2. The dashboard server-side proxy obtains a Clerk session token and forwards it to Warden as a bearer token.
3. Warden verifies the token signature using the configured Clerk JWKS, then validates issuer, expiry, not-before, and any configured audience/authorized-party constraints.
4. Warden uses the verified token's `sub` claim as the owner ID. Never accept an owner ID supplied by a browser request.
5. Every management and dashboard endpoint continues to scope resources by that owner ID.
6. Agent execution remains authenticated by Warden capability tokens and does not use the human's Clerk session.

## Backend skeleton

Configuration placeholders are in the root `.env.example`:

- `AUTH_PROVIDER=local`
- `CLERK_ISSUER=`
- `CLERK_JWKS_URL=`
- `CLERK_AUDIENCE=`

The backend identity dependency is the integration seam. The current local mode remains usable. Selecting Clerk mode should fail closed until JWT verification is implemented; do not treat a decoded but unverified JWT as identity.

When implementing verification:
- Verify the JWT signature against Clerk's trusted JWKS (including key rotation).
- Validate `iss`, `exp`, and `nbf`; validate `aud` when configured and `azp` against an explicit allowlist where applicable.
- Use only the verified `sub` as the stable owner identifier.
- Reject missing, malformed, expired, or invalid tokens with 401.
- Do not fall back to `local-dev-user` when Clerk mode is selected.
- Cache JWKS safely and handle key rotation.
- Keep capability-token authentication on `/executions` and `/agent/me` separate from dashboard user authentication.

## Frontend skeleton

The frontend environment template includes Clerk publishable/secret key placeholders and sign-in/sign-up route settings. The package is intentionally not added yet, so the current frontend remains installable and CI-clean before you configure Clerk.

After creating a Clerk application locally:

1. Install the current `@clerk/nextjs` package and commit the matching package-lock changes.
2. Add the Clerk provider to the root layout.
3. Add sign-in and sign-up routes.
4. Add the Next.js 16 proxy/middleware integration using the version-appropriate Clerk API.
5. Protect dashboard routes server-side.
6. Update the Warden API proxy to obtain the Clerk session token server-side and forward it as `Authorization: Bearer ...`.
7. Remove the static admin key from the browser-facing dashboard flow once backend Clerk verification is complete.

Do not expose `CLERK_SECRET_KEY` or any Warden admin secret to browser code.

## Migration and tests

Before enabling Clerk:
- Add tests for missing, invalid, expired, wrong-issuer, wrong-audience, and valid tokens.
- Add tests proving the verified `sub` scopes all management, dashboard, and audit queries.
- Test that two Clerk users can create agents with identical names but cannot read or mutate each other's resources.
- Test that a dashboard user token cannot be used as an agent capability and vice versa.
- Remove the development admin-key bypass in production mode.
- Confirm all management endpoints are protected, not just dashboard pages.

**Important:** The presence of these placeholders does not enable authentication, protect routes, or make Warden multi-user ready.
