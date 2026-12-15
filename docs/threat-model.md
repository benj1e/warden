
# Warden Threat Model

**Version:** 0.1  
**Status:** Initial development  
**Last Updated:** December 15, 2026

## 1. Overview

Warden is an AI agent security and access gateway designed to control how AI agents interact with external applications.

Agents may request operations on behalf of users, but they should never receive unrestricted access to application credentials or execution environments.

Warden acts as the enforcement layer between agents and protected applications. It authenticates agents, evaluates permissions, manages credentials, and eventually executes approved operations through controlled browser sessions.

This document identifies the assets, trust boundaries, potential threats, and security controls relevant to the current implementation.

## 2. System Architecture

The intended architecture consists of:

- **AI Agents:** External clients requesting operations.
- **Warden API:** Authenticates agents and enforces authorization policies.
- **PostgreSQL:** Stores agents, capabilities, permissions, and encrypted credentials.
- **Credential Vault:** Encrypts and decrypts application credentials.
- **Browser Worker:** Executes predefined operations against protected applications.
- **Protected Applications:** External services accessed through Warden.

The current implementation includes the backend foundation, database models, credential encryption, token authentication, and permission checks. Browser execution and the developer dashboard are planned components.

## 3. Assets to Protect

| Asset | Description |
|---|---|
| Application credentials | Passwords and other secrets used to access external applications. |
| Master encryption key | Key used to encrypt and decrypt stored credentials. |
| Agent API tokens | Secrets used to authenticate agents. |
| Agent identities | Records identifying registered agents. |
| Capabilities | Access grants associated with agents. |
| Permissions | Resource and action restrictions assigned to capabilities. |
| Audit records | Records of agent activity and security decisions. |

The master encryption key and plaintext application credentials are particularly sensitive.

## 4. Trust Boundaries

### 4.1 Agent to Warden API

Agents are external and must be treated as untrusted clients.

All protected requests must be authenticated and authorized. Agent-supplied resource names, actions, and parameters must not be trusted without validation.

### 4.2 Warden API to Database

The API communicates with PostgreSQL to retrieve identities, capabilities, permissions, and credentials.

Database access must be restricted to the application and authorized administrators.

### 4.3 Warden to Protected Applications

Warden will eventually interact with external applications through an isolated execution environment.

Agents must not receive direct access to browser sessions, application passwords, cookies, or session storage.

### 4.4 Administrative Environment

The Warden administrator controls deployment configuration and the master encryption key.

The key must never be exposed through agent-facing endpoints or committed to source control.

## 5. Threats and Mitigations

### 5.1 Unauthorized Agent Access

**Threat:** An unauthorized client attempts to access Warden resources.

**Mitigation:**
- Require bearer-token authentication for protected endpoints.
- Generate cryptographically random API tokens.
- Store SHA-256 hashes rather than plaintext tokens.
- Reject invalid, expired, or revoked capabilities.
- Reject requests from inactive agents.

**Implementation status:** Basic authentication implemented.

### 5.2 Privilege Escalation

**Threat:** An authenticated agent attempts to perform an operation outside its granted permissions.

**Mitigation:**
- Associate permissions with individual capabilities.
- Check resource and action permissions before protected operations.
- Deny requests when the required permission is absent.
- Avoid trusting permissions supplied by agents.

**Implementation status:** Basic authorization implemented.

### 5.3 Credential Exposure

**Threat:** Application credentials are exposed through database compromise, logs, API responses, or unauthorized access.

**Mitigation:**
- Encrypt credentials using AES-256-GCM.
- Keep the master encryption key outside the database.
- Never return plaintext credentials to agents.
- Avoid logging secrets or sensitive authentication data.

**Implementation status:** Encryption and decryption functions implemented; credential management and API protections remain to be integrated.

### 5.4 Master Key Compromise

**Threat:** An attacker obtains the master encryption key and gains the ability to decrypt stored credentials.

**Mitigation:**
- Keep the key outside the database.
- Exclude environment files from source control.
- Restrict access to deployment secrets.
- Use a secrets manager in hosted deployments.

**Implementation status:** Environment-based key configuration implemented. Production key management remains future work.

### 5.5 Token Theft

**Threat:** An attacker obtains an agent's API token and impersonates that agent.

**Mitigation:**
- Generate tokens using a cryptographically secure random generator.
- Store only token hashes.
- Support expiry and revocation.
- Enforce permissions associated with the compromised capability.

**Implementation status:** Token generation, hashing, expiry, and revocation checks implemented.

### 5.6 Malicious Agent Requests

**Threat:** An agent submits malicious parameters, attempts unauthorized operations, or manipulates execution behavior.

**Mitigation:**
- Validate incoming request data.
- Restrict operations to predefined, allowlisted actions.
- Avoid arbitrary agent-supplied browser scripts or shell commands.
- Enforce authorization before execution.

**Implementation status:** Execution restrictions are planned.

### 5.7 Browser Session Compromise

**Threat:** An agent or malicious website attempts to access another agent's browser session or application credentials.

**Mitigation:**
- Use isolated browser contexts.
- Avoid exposing browser control to agents.
- Restrict browser navigation to approved application origins.
- Avoid sharing cookies and session storage between executions.

**Implementation status:** Browser execution and isolation are planned.

## 6. Security Assumptions

The current design assumes:

- The Warden server and its runtime environment are trusted.
- The administrator protects deployment secrets.
- PostgreSQL access is restricted.
- Agents are potentially untrusted, even after authentication.
- Protected applications and their websites may contain malicious or manipulated content.
- The underlying host operating system and infrastructure are not compromised.

A compromise of the Warden host may expose application credentials and other sensitive information.

## 7. Known Limitations

Warden is currently a development prototype and is not production-ready.

Known limitations include:

- No production-grade secrets manager or key rotation.
- No completed browser execution isolation.
- No complete audit logging implementation.
- No administrative dashboard.
- No comprehensive rate limiting or abuse prevention.
- No formal security assessment or penetration testing.
- No production deployment hardening.

These limitations must be addressed before production use.

## 8. Future Security Improvements

Potential improvements include:

- Master key rotation and version management.
- Integration with cloud secrets managers or KMS.
- Rate limiting and abuse detection.
- Comprehensive audit trails.
- Approval workflows for sensitive operations.
- Stronger browser isolation and network restrictions.
- Security testing and penetration testing.
- Administrative access controls.

## 9. Security Design Principle

Warden follows a fundamental principle:

**Agents decide what they want to accomplish. Warden decides whether they are allowed to do it and controls how it happens.**

Agents should receive only the access necessary to perform their assigned tasks. Credentials and execution privileges remain under Warden's control.
