# Clerk authentication

Warden uses Clerk for human dashboard sessions in the hosted beta. Agent authentication remains separate: agents use short-lived, revocable Warden capability tokens.

## Request flow

1. A user signs in through the Next.js dashboard using Clerk.
2. The Next.js 16 `src/proxy.ts` protects dashboard pages and the dashboard API proxy.
3. The server-side API proxy obtains the current Clerk session token with `auth()` and forwards it as a Bearer token to FastAPI.
4. FastAPI verifies the RS256 JWT signature against the configured Clerk JWKS, then validates issuer, expiry, not-before, and authorized party.
5. The verified JWT `sub` is the Warden owner ID. The API never accepts an owner ID supplied by the browser.
6. In Clerk mode, management endpoints require this verified session. The shared `X-Admin-Key` is not accepted as a substitute.

The local development mode remains available and uses the development admin key. Do not enable local mode in a hosted deployment.

## Frontend configuration

Set these variables in the Next.js environment:

| Variable | Value |
| --- | --- |
| `WARDEN_AUTH_PROVIDER` | `clerk` for hosted beta, `local` for development |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | Clerk publishable key |
| `CLERK_SECRET_KEY` | Clerk secret key; server-side only |
| `WARDEN_API_URL` | FastAPI origin |
| `NEXT_PUBLIC_CLERK_SIGN_IN_URL` | `/sign-in` |
| `NEXT_PUBLIC_CLERK_SIGN_UP_URL` | `/sign-up` |

The shared admin key is used only when `WARDEN_AUTH_PROVIDER=local`. It must not be set in the hosted frontend deployment.

The Next.js root layout provides `ClerkProvider` when a publishable key is configured. The sign-in and sign-up pages use Clerk's hosted UI components. The dashboard and its API proxy are protected by `src/proxy.ts`. The API proxy does not trust or forward a browser-supplied Authorization header; it obtains the session token server-side.

## Backend configuration

Set these server-side environment variables on FastAPI:

| Variable | Value |
| --- | --- |
| `AUTH_PROVIDER` | `clerk` |
| `CLERK_ISSUER` | Exact issuer URL from a Clerk session token |
| `CLERK_JWKS_URL` | The Clerk instance's JWKS endpoint |
| `CLERK_AUTHORIZED_PARTY` | Exact dashboard origin, e.g. `https://warden.example.com` |
| `CLERK_AUDIENCE` | Optional expected JWT audience; only set when the issued session token contains it |

For local dashboard development, the authorized party is normally `http://localhost:3000`. For a deployed dashboard, use its exact HTTPS origin. Do not include a path or trailing slash.

The JWKS response is cached in-process. An unknown key ID triggers one cache refresh to accommodate Clerk signing-key rotation. If Clerk is unavailable or configuration is incomplete, authentication fails closed.

## Security notes

- The JWT verifier accepts RS256 signing keys of RSA type only.
- Issuer, signature, expiration, optional not-before, and configured authorized-party checks are enforced.
- Audience validation is enforced when `CLERK_AUDIENCE` is configured.
- Do not trust decoded JWT claims until signature verification succeeds.
- Do not log bearer tokens or Clerk secret keys.
- Clerk authentication does not replace per-resource ownership checks in Warden.
- The local development key must never be used as the hosted beta's human authentication mechanism.

## Current implementation status

The backend verifier and management-route authentication switch are implemented. The Next.js SDK, provider, sign-in/sign-up routes, protected dashboard proxy, and server-side session-token forwarding are now implemented in the beta frontend branch. End-to-end validation with a real Clerk application and hosted deployment remains outstanding.
