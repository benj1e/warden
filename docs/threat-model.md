# Warden Threat Model

**Version:** 0.3  
**Status:** Private beta in development — not production-ready  
**Last Updated:** December 19, 2026

## 1. Overview

Warden is an access-control gateway between AI agents and the applications they use. Agents request named operations; Warden authenticates the capability, checks its permissions, retrieves an encrypted credential, and runs a predefined operation through a controlled browser session.

The key security boundary is that agents do not receive application passwords, browser cookies, or unrestricted browser access.

This document describes the implementation currently in the repository. It is not a security certification or a substitute for a deployment-specific assessment.

## 2. Current Architecture

- **Agent clients** call the execution API with opaque bearer capability tokens.
- **Warden API** authenticates capabilities and checks resource/action permissions before retrieving credentials or starting browser execution.
- **Management API** requires a verified Clerk session in hosted Clerk mode. The static admin API key is retained only for local development mode.
- **Owner identity** is the verified Clerk JWT `sub` claim in Clerk mode. Local development uses the fixed `local-dev-user` owner.
- **Database** stores agents, capabilities, permissions, encrypted credentials, and audit events. Alembic migrations define the schema.
- **Credential vault** encrypts credentials using AES-256-GCM. Credential ID and agent ID are bound as authenticated additional data; a key-version field is stored with each credential.
- **Browser worker** launches a Playwright browser for an operation, creates a fresh browser context, blocks service workers and applies an operation-specific request guard.
- **Operation registry** defines each permitted operation, resource/action requirement, target origin, parameter schema, handler, and (for write operations) allowed HTTP methods and path patterns.
- **Mock CRM** is a local demonstration application, not a production integration.
- **Next.js dashboard** uses Clerk for human sessions and a server-side API proxy that obtains the Clerk session token and forwards it to FastAPI. The browser does not supply the backend bearer token or local admin key.

The dashboard exposes owner-scoped counts, recent execution activity, operation metadata, audit logs, credentials, and a capability test-run endpoint. Dashboard test runs call the same execution function as agent requests.

## 3. Assets to Protect

| Asset | Security concern |
|---|---|
| Application credentials | Must not be exposed to agents, dashboard responses, logs, or unauthorized users. |
| Master encryption key | Allows decryption of stored credentials. |
| Capability tokens | Allow an agent to invoke operations within granted permissions. |
| Clerk session tokens | Establish a human user's dashboard identity and owner scope. |
| Agent and capability records | Define identity, ownership, status, expiry, and access. |
| Permission records | Define which resource/action pairs a capability may use. |
| Browser sessions and cookies | Provide authenticated access to protected applications. |
| Audit events | Record authorization decisions and execution outcomes. |
| Local admin API key | Grants management access only in local development mode. |
| Owner identity | Separates one user's resources and audit events from another's. |

## 4. Trust Boundaries

### 4.1 Agent to Execution API

Agents are untrusted clients. They must provide a valid capability token. Resource and action requirements come from the operation registry, not from agent-supplied fields. Request parameters are validated against the selected operation's schema and bounded in size.

### 4.2 Dashboard to Management API

In Clerk mode, Next.js protects dashboard pages and the dashboard API proxy. The proxy obtains the current Clerk session token server-side and forwards it as a Bearer token. FastAPI verifies the RS256 JWT against the configured Clerk JWKS and validates issuer, expiry, not-before, optional audience, and configured authorized party. The verified subject becomes the owner ID. A browser-supplied owner ID or Authorization header is not trusted.

In local mode, the dashboard proxy uses the development admin key and FastAPI resolves the fixed development owner. Local mode is not suitable for hosted multi-user use.

### 4.3 Warden to Database and Credential Vault

The backend reads and writes the database. Credentials are encrypted before persistence and decrypted only when an operation needs them. The master key is supplied through configuration and must remain outside source control and the database.

### 4.4 Browser Worker to Protected Application

Each operation gets a new browser context. The request guard permits requests only to the operation's configured origin. Login POST is allowed only during the login phase and only at the configured login path. Read-only operations block non-safe methods. Write operations must explicitly declare allowed methods and a path pattern; a broad update permission alone does not permit arbitrary same-origin writes.

This is an application-level guard. It is not a network-level egress firewall or a complete browser sandbox.

## 5. Threats and Current Mitigations

### 5.1 Unauthorized Agent Access

**Threat:** An unauthenticated client or a client with an invalid, expired, or revoked token attempts to invoke an operation.

**Current controls:**
- Opaque random capability tokens.
- SHA-256 token hashes stored instead of plaintext tokens.
- Expiry and revocation checks.
- Inactive-agent checks.

**Status:** Implemented; continue testing lifecycle edge cases and token handling.

### 5.2 Privilege Escalation

**Threat:** An agent attempts an operation outside its granted resource/action permissions.

**Current controls:**
- Permissions belong to individual capabilities.
- Resource and action are defined by the operation registry.
- Authorization occurs before credential retrieval and browser execution.
- Denials are recorded in the audit log.
- Execution request fields and parameter counts are bounded; unknown request fields are rejected.

**Status:** Implemented for registered operations.

### 5.3 Cross-Workspace Access

**Threat:** A dashboard user attempts to read or modify another owner's agent, capability, credential, or audit events.

**Current controls:**
- Hosted owner identity is derived from the verified Clerk subject.
- Owned-resource lookup helpers scope agents, capabilities, and credentials by owner.
- List, dashboard metrics, activity, and audit queries filter by owner.
- Unknown and other-owner resource IDs return the same 404 response.
- Audit events generated during execution carry the owning agent's owner ID.

**Status:** Authentication and API/data-query ownership checks are implemented. Continue expanding cross-tenant tests and review every management route before external beta access. This is not a claim of independent security verification.

### 5.4 Credential Exposure

**Threat:** Application credentials leak through API responses, logs, errors, or unauthorized database access.

**Current controls:**
- AES-256-GCM encryption at rest.
- Credential ID and agent ID are bound as authenticated additional data.
- Credential management responses expose metadata, not plaintext secrets.
- Execution errors log an error type rather than exception messages.
- Agent execution responses do not include stored credentials.
- Credential secret input is bounded and is not rendered back after storage.

**Remaining risks:** Plaintext credentials necessarily exist in process memory during execution. Production logging, tracing, crash reporting, backups, and frontend behavior still require a dedicated secrecy review.

### 5.5 Master Key Compromise

**Threat:** An attacker obtains the master encryption key.

**Current controls:** The key is configuration-supplied and is not stored in the credential table. The schema records a key version.

**Remaining risks:** Production secret storage, backup, recovery, rotation, re-encryption, access controls, and incident procedures are not implemented. A key-version field alone does not provide key rotation. The beta runbook requires a secure backup and explicitly warns that losing the key makes stored credentials unrecoverable.

### 5.6 Malicious Operation Parameters

**Threat:** An agent submits unexpected parameters or attempts to invoke an arbitrary operation.

**Current controls:**
- Only registered operations can run.
- Each operation has a fixed resource/action declaration.
- Parameter names and types are checked.
- String parameter lengths, credential secret size, agent description size, and parameter count are bounded.
- Unknown execution request fields are rejected.
- Arbitrary browser scripts and shell commands are not accepted.

**Remaining risks:** Add request-body size limits, broader operation timeouts, concurrency limits, and resource quotas.

### 5.7 Browser Policy Bypass

**Threat:** An operation or page attempts to contact an unapproved origin or perform a write that its declared policy does not allow.

**Current controls:**
- Per-operation target origin.
- Fresh browser context for each run.
- Service workers blocked and downloads disabled.
- Requests outside the configured origin aborted.
- Read-only operations block non-safe methods, apart from the login request.
- Write operations are restricted to operation-declared methods and path patterns.
- Page action and navigation timeouts are set.

**Remaining risks:** The request guard must be tested against redirects, popups, downloads, DNS behavior, browser vulnerabilities, and alternate network paths. The browser currently runs in the API service; dedicated process/container isolation, sandbox verification, concurrency/resource limits, and network-level egress restrictions are not implemented.

### 5.8 Audit Log Abuse

**Threat:** A malicious actor attempts to hide, alter, or access audit records.

**Current controls:**
- Authorization and execution outcomes are recorded.
- Events include owner scope when generated for an owned agent.
- Dashboard and audit queries are owner-scoped.

**Remaining risks:** The database is still able to alter or delete records. Tamper-evident storage, retention policy, alerting, and append-only controls are not implemented. Some non-agent events may have no owner ID.

### 5.9 Administrative API Abuse

**Threat:** An attacker obtains or reuses a management credential to manage agents, credentials, permissions, or capabilities.

**Current controls:**
- Hosted management routes require a verified Clerk session and derive the owner from the JWT subject.
- The frontend proxy obtains the Clerk token server-side and does not trust a browser-supplied Authorization header.
- The shared admin key is used only in local mode and does not bypass Clerk authentication in hosted mode.
- Missing/invalid Clerk configuration fails closed.

**Remaining risks:** Review all management endpoints for authorization coverage. Review CSRF/session handling, allowed origins, rate limiting, abuse protection, and production reverse-proxy headers.

## 6. Current Limitations

Warden is a private beta development project and must not be opened as a public service or used with real customer credentials until the release-readiness gates below are completed.

Known gaps include:

- No production deployment has been configured or smoke-tested against the user's host and domain.
- No production secrets manager, key backup/recovery, or key rotation/re-encryption process.
- No dedicated browser process/container isolation or network-level egress firewall.
- No rate limiting, quotas, or comprehensive execution resource limits.
- No tamper-evident audit storage or retention/alerting policy.
- No comprehensive security assessment or penetration test.
- No production operational monitoring or incident response process.
- Frontend `package-lock.json` needs regeneration after the Clerk SDK addition; CI and the current container build use `npm install` until that is refreshed.

## 7. Release-Readiness Requirements

Before Warden is publicly shared as a hosted service or opened to external users:

1. Complete a route-by-route review of Clerk authentication and owner authorization for every management/dashboard endpoint.
2. Move production secrets to an appropriate secrets manager and define key backup, rotation, recovery, and credential re-encryption.
3. Review credential secrecy across API responses, logs, errors, traces, crash reporting, backups, and frontend state.
4. Add strict request-body limits, execution timeouts, concurrency limits, quotas, and rate limiting.
5. Strengthen browser process/container isolation and enforce network-level egress restrictions; test redirects, DNS behavior, popups, downloads, and sandboxing.
6. Add tamper-evident audit controls, retention, alerting, and operational monitoring.
7. Review CORS, CSRF/session handling, reverse-proxy/TLS configuration, database permissions, and backup/restore.
8. Run security-focused integration tests with at least two independent Clerk users and an independent security review.
9. Complete a private beta smoke test using the actual deployed domain, Clerk instance, database, and Mock CRM.

## 8. Security Design Principle

**Agents decide what they want to accomplish. Warden decides whether they are allowed to do it and controls how it happens.**

Agents should receive only the access necessary for their assigned tasks. Credentials and execution privileges remain under Warden's control.
