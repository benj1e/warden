# Clerk authentication

Warden uses Clerk for human dashboard sessions in the hosted beta. Agent authentication remains separate: agents use short-lived, revocable Warden capability tokens.

## Request flow

1. A user signs in through the Next.js dashboard using Clerk.
2. The Next.js server-side API proxy forwards the Clerk session JWT as a Bearer token to FastAPI.
3. FastAPI verifies the JWT signature against the configured Clerk JWKS, then validates the issuer, expiry, not-before time, and authorized party.
4. The verified JWT `sub` is the Warden owner ID. The API never accepts an owner ID supplied by the browser.
5. In Clerk mode, management endpoints require this verified session. The shared `X-Admin-Key` is not accepted as a substitute.

The local development mode remains available and uses the development admin key. Do not enable local mode in a hosted deployment.

## Backend configuration

Set these server-side environment variables:

| Variable | Value |
| --- | --- |
| `AUTH_PROVIDER` | `clerk` |
| `CLERK_ISSUER` | Exact issuer URL from the Clerk session token |
| `CLERK_JWKS_URL` | The Clerk instance's JWKS endpoint |
| `CLERK_AUTHORIZED_PARTY` | Exact dashboard origin, e.g. `https://warden.example.com` |
| `CLERK_AUDIENCE` | Optional expected JWT audience; only set when the issued session token contains it |

For local dashboard development, the authorized party is normally `http://localhost:3000`. For a deployed dashboard, use its exact HTTPS origin. Do not include a path or trailing slash.

The JWKS response is cached in-process. An unknown key ID triggers one cache refresh to accommodate Clerk signing-key rotation. If Clerk is unavailable or the configuration is incomplete, authentication fails closed.

## Frontend configuration

The Next.js app must use Clerk's official Next.js SDK. The root layout must provide `ClerkProvider`; the Next.js 16 `src/proxy.ts` file must register `clerkMiddleware()`; dashboard routes must require a signed-in session; and the server-side Warden API proxy must obtain the session token with Clerk's server-side `auth()` helper and forward it as `Authorization: Bearer ...`.

The browser must never receive the Warden admin key or Clerk secret key. The proxy must reject unauthenticated requests rather than falling back to a shared key.

## Security notes

- The JWT verifier accepts RS256 signing keys of type RSA only.
- Issuer, signature, expiration, optional not-before, and authorized-party checks are mandatory.
- Audience validation is enforced when `CLERK_AUDIENCE` is configured.
- Do not trust decoded JWT claims until signature verification succeeds.
- Do not log bearer tokens or Clerk secret keys.
- Clerk authentication does not replace per-resource ownership checks in Warden.

## Current implementation status

The FastAPI verifier and management-route authentication switch are implemented in the beta foundation branch. The Next.js SDK/provider, protected dashboard routes, and token-forwarding proxy are still to be completed. Do not deploy with `AUTH_PROVIDER=clerk` until the frontend work is merged and tested end to end.
