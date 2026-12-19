# Warden Threat Model

**Version:** 0.2  
**Status:** Development prototype — not production-ready  
**Last Updated:** December 19, 2026

## 1. Overview

Warden is an access-control gateway between AI agents and the applications they use. Agents request named operations; Warden authenticates the agent, checks the capability's permissions, retrieves the required credential, and runs a predefined operation through a controlled browser session.

The key security boundary is that agents do not receive application passwords, browser cookies, or unrestricted browser access.

This document describes the implementation currently in the repository. It is not a security certification or a substitute for a deployment-specific assessment.

## 2. Current Architecture

- **Agent clients** call the execution API with opaque bearer capability tokens.
- **Warden API** authenticates capabilities and checks resource/action permissions.
- **Management API** creates agents, capabilities, permissions, and credentials. Management routes require the configured admin API key.
- **Owner identity** scopes management resources and audit events. The current identity provider is a fixed development owner, `local-dev-user`; user login and tenant identity are not implemented.
- **Database** stores agents, capabilities, permissions, encrypted credentials, and audit events.
- **Credential vault** encrypts credentials using AES-256-GCM. Credential ID and agent ID are bound as authenticated additional data; the key version is stored with each credential.
- **Browser worker** launches a Playwright browser for an operation, creates a fresh browser context, blocks service workers, and applies a request guard.
- **Operation registry** defines the permitted operations, their resource/action requirements, target origin, parameters, and handler.
- **Mock CRM** is a local demonstration application, not a production integration.
- **Next.js dashboard** uses a server-side API proxy to add the admin key; the key is not sent directly to browser JavaScript.

The dashboard exposes owner-scoped counts, recent execution activity, operation metadata, audit logs, and a capability test-run endpoint. Dashboard test runs call the same execution function as agent requests.

## 3. Assets to Protect

| Asset | Security concern |
|---|---|
| Application credentials | Must not be exposed to agents, dashboard responses, logs, or unauthorized users. |
| Master encryption key | Allows decryption of stored credentials. |
| Capability tokens | Allow an agent to invoke operations within granted permissions. |
| Agent and capability records | Define identity, ownership, status, expiry, and access. |
| Permission records | Define which resource/action pairs a capability may use. |
| Browser sessions and cookies | Provide authenticated access to protected applications. |
| Audit events | Record authorization decisions and execution outcomes. |
| Admin API key | Grants access to management and dashboard endpoints. |
| Owner identity | Separates one workspace's resources and audit events from another's. |

## 4. Trust Boundaries

### 4.1 Agent to Execution API

Agents are untrusted clients. They must provide a valid capability token. Resource and action requirements come from the operation registry, not from agent-supplied fields. Request parameters are validated against the selected operation's schema.

### 4.2 Dashboard to Management API

Management and dashboard routes require the admin API key. The frontend proxy adds this key server-side. The current owner identity is not derived from a logged-in user; all local dashboard access resolves to the development owner. This is suitable only for the current single-user development setup.

### 4.3 Warden to Database and Credential Vault

The backend reads and writes the database. Credentials are encrypted before persistence and decrypted only when an operation needs them. The master key is supplied through configuration and must remain outside source control and the database.

### 4.4 Browser Worker to Protected Application

Each operation gets a new browser context. The request guard permits requests only to the operation's configured origin. For operations declared read-only, non-safe HTTP methods are blocked except for the login POST. Operations declared with a write action may perform writes after Warden authorizes that action.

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

**Status:** Implemented for registered operations.

### 5.3 Cross-Workspace Access

**Threat:** A dashboard user attempts to read or modify another owner's agent, capability, credential, or audit events.

**Current controls:**
- Owned-resource lookup helpers scope agents, capabilities, and credentials by owner.
- List and audit queries filter by owner.
- Unknown and other-owner resource IDs return the same 404 response.
- Audit events generated during execution carry the owning agent's owner ID.

**Status:** Implemented at the API/data-query layer. Production user identity and authorization are not implemented, so this is not yet multi-user authentication.

### 5.4 Credential Exposure

**Threat:** Application credentials leak through API responses, logs, errors, or unauthorized database access.

**Current controls:**
- AES-256-GCM encryption at rest.
- Credential ID and agent ID are bound as authenticated additional data.
- Credential management responses expose metadata, not plaintext secrets.
- Execution errors log an error type rather than exception messages.
- Agent execution responses do not include stored credentials.

**Remaining risks:** Plaintext credentials necessarily exist in process memory during execution. Production logging, tracing, crash reporting, and frontend behavior still require a dedicated secrecy review.

### 5.5 Master Key Compromise

**Threat:** An attacker obtains the master encryption key.

**Current controls:** The key is configuration-supplied and is not stored in the credential table.

**Remaining risks:** Production secret storage, backup, recovery, rotation, access controls, and incident procedures are not implemented. A key-version field alone does not provide key rotation.

### 5.6 Malicious Operation Parameters

**Threat:** An agent submits unexpected parameters or attempts to invoke an arbitrary operation.

**Current controls:**
- Only registered operations can run.
- Each operation has a fixed resource/action declaration.
- Parameter names and types are checked.
- String parameter lengths are bounded.
- Arbitrary browser scripts and shell commands are not accepted.

**Remaining risks:** Add broader input bounds, operation timeouts, concurrency limits, and resource quotas.

### 5.7 Browser Policy Bypass

**Threat:** An operation or page attempts to contact an unapproved origin or perform a write that its declared policy does not allow.

**Current controls:**
- Per-operation target origin.
- Fresh browser context for each run.
- Service workers blocked.
- Requests outside the configured origin aborted.
- Read-only operations block non-safe methods, apart from the login request.
- A demo operation intentionally attempts a write under a read-only declaration so the block can be exercised.

**Remaining risks:** The request guard must be tested against redirects, popups, downloads, DNS behavior, browser vulnerabilities, and alternate network paths. Container/process isolation and network-level egress restrictions are not implemented.

### 5.8 Audit Log Abuse

**Threat:** A malicious actor attempts to hide, alter, or access audit records.

**Current controls:**
- Authorization and execution outcomes are recorded.
- Events include owner scope when generated for an owned agent.
- Dashboard and audit queries are owner-scoped.

**Remaining risks:** The database is still able to alter or delete records. Tamper-evident storage, retention policy, alerting, and append-only controls are not implemented. Some non-agent events may have no owner ID.

### 5.9 Administrative API Abuse

**Threat:** An attacker obtains or reuses the admin API key to manage agents, credentials, permissions, or capabilities.

**Current controls:** Management and dashboard routes fail closed when no admin key is configured and compare the supplied key using a constant-time comparison. The Next.js proxy keeps the key out of browser JavaScript.

**Remaining risks:** The static shared key is a development mechanism, not user authentication. Replace it with verified user identity and per-owner authorization before multi-user hosting. Review CSRF, session handling, CORS, rate limiting, and management endpoint coverage.

## 6. Current Limitations

Warden is a development prototype and must not be exposed as a public service or used with real customer credentials.

Known gaps include:

- No Clerk or other production user authentication.
- Fixed development owner identity; no real multi-tenant identity mapping.
- Static admin API key rather than user-scoped sessions.
- No production secrets manager, key backup/recovery, or rotation process.
- No complete browser/container isolation or network-level egress firewall.
- No rate limiting, quotas, or comprehensive resource limits.
- No tamper-evident audit storage or retention/alerting policy.
- No comprehensive security assessment or penetration test.
- No production deployment hardening or operational monitoring.

## 7. Release-Readiness Requirements

Before Warden is publicly shared as a hosted service or opened to external users:

1. Implement verified user authentication and derive owner identity from the authenticated principal.
2. Verify every management/dashboard endpoint has authentication and owner authorization.
3. Move production secrets to an appropriate secrets manager and define key backup, rotation, and recovery.
4. Review credential secrecy across API responses, logs, errors, traces, crash reporting, and frontend state.
5. Add strict validation, request limits, execution timeouts, concurrency limits, and rate limiting.
6. Strengthen browser isolation and enforce network-level egress restrictions.
7. Add tamper-evident audit controls, retention, and monitoring.
8. Review CORS, CSRF/session handling, deployment configuration, and database permissions.
9. Run security-focused integration tests and an independent security review.

## 8. Security Design Principle

**Agents decide what they want to accomplish. Warden decides whether they are allowed to do it and controls how it happens.**

Agents should receive only the access necessary for their assigned tasks. Credentials and execution privileges remain under Warden's control.
