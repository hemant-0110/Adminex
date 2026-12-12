# Adminex — Security Architecture & Policies

## Core Security Principles
1. **Security-first defaults:** Least privilege, explicit allowlists, server-side enforcement, and zero trust in client-supplied tenant or role identifiers.
2. **Secret hygiene:** No API keys, JWT secrets, database URIs, or SMTP credentials in source control. Environment variables are validated at startup via Zod.
3. **Tenant isolation:** All workspace resources enforce `workspaceId` validation against authenticated `WorkspaceMember` records on the backend.

---

## Implemented Controls (Phases 0–3)
- **HTTP Security Headers & CORS:** `helmet` enabled; CORS restricted to `CORS_ORIGIN` with `credentials: true`.
- **Body Size Caps & Request Tracing:** JSON/URL-encoded payloads bounded (`100kb`) and correlated via `X-Request-Id`.
- **Error Sanitization:** Centralized error handler hides stack traces and internal errors when `NODE_ENV=production`.
- **Cookie-Based JWT Sessions:** Short-lived access tokens (`15m` default) and rotating refresh tokens (`7d` default) stored in `HttpOnly`, `SameSite=Lax`, `Secure` (prod/flag) cookies.
- **Immediate Session Revocation:** Refresh tokens are SHA-256 hashed in `sessions`; `requireAuth` checks active unrevoked session status on every authenticated request so revoking a session or resetting a password invalidates access immediately.
- **Password Hashing & Token Security:** Passwords hashed via `bcryptjs` (cost 12); email verification, password reset, and workspace invitation tokens are stored exclusively as SHA-256 hashes with expiration timestamps.
- **Rate Limiting:** `express-rate-limit` protects `/api/v1/auth/*` endpoints (stricter limits on `/login`) and `/api/v1/ingest/*` telemetry endpoints.
- **Multi-Tenant Isolation & RBAC:** `requireWorkspaceMember` validates workspace membership server-side and `requireWorkspacePermission` enforces `owner`, `admin`, `member`, and `viewer` permissions across workspaces and applications.
- **Application Credential Protection (Phase 2):** Secret API keys (`sk_dev_*`, `sk_stg_*`, `sk_prd_*`) are displayed only once at generation/rotation and stored exclusively as SHA-256 hashes (`secretHash` with `select: false`) alongside safe `keyPrefix` + `lastFour` metadata.
- **SDK & Ingestion Data Hygiene (Phase 3):** `requireSdkAuth` verifies active credentials and rejects mismatched application IDs or environment claims (`403`). Sensitive keys (`password`, `token`, `secret`, `apiKey`, `authorization`, `cookie`, `ssn`, `cardNumber`) are scrubbed both inside `@adminex/sdk` prior to transport and again server-side before persistence.
- **External User Management Isolation (Phase 6):** Connected application end-users are stored in `externalAppUsers` completely isolated from Adminex `users`, keyed by `(applicationId, externalUserId)` without cross-application email merging. Remote administrative actions (`suspend`, `reactivate`, `revoke_sessions`) require explicit per-application webhook configuration, `app_user:manage` RBAC authorization, `HMAC-SHA256` payload signing (`X-Adminex-Signature`), and immutable `ExternalUserAction` audit records.
- **Payment Webhook Verification & PCI Hygiene (Phase 7):** Incoming Stripe (`Stripe-Signature`) and Razorpay (`X-Razorpay-Signature`) webhooks are verified against raw request bodies via `HMAC-SHA256` and `crypto.timingSafeEqual`, deduplicated via unique `{ provider, externalEventId }`, and never store raw payment card details.
- **Immutable Audit Logs, Anomaly Detection & Governance (Phase 9):** All security-sensitive operations record scrubbed, append-only `AuditLog` entries enriched with `AsyncLocalStorage` request context (`requestId`, `ipAddress`, `userAgent`). Mongoose `pre` hooks and `403 AUDIT_LOG_IMMUTABLE` route guards prevent modification or deletion. Authentication monitoring records `LoginEvent` outcomes, flags repeated failed attempts (`>=3` in 15m) and unfamiliar IP/client sign-ins with `security_event` notifications, audits RBAC/cross-tenant denials (`403`), restricts `/audit` and `/security` to `owner` and `admin` roles (`security:read` / `security:manage`), and lets admins immediately revoke workspace member sessions.

---

## Implemented Controls (Phase 10)
- **AES-256-GCM Secret Encryption & Verification-First Connections:** Stored third-party integration credentials (`Integration.encryptedCredentials` with `select: false`) are encrypted with `AES-256-GCM` keyed from `INTEGRATION_ENCRYPTION_KEY`, never returned after creation, and only advertised as `connected` after live verification succeeds.
- **Zero Code Execution in Automation Workflows:** `AutomationRule` supports strictly declarative field/operator conditions and curated platform action handlers without `eval`, dynamic scripts, or shell execution.

---

## Implemented Controls (Phase 12 — Production Readiness)
- **Global API Rate Limiting & Reverse Proxy Awareness:** Configured `app.set("trust proxy", 1)` and global `apiRateLimiter` across `/api/v1` alongside tighter auth, login, and ingestion rate limiters.
- **NoSQL Injection & Prototype Pollution Defense:** Added `sanitizeInputMiddleware` to strip `$`-prefixed MongoDB operator keys and prototype properties (`__proto__`, `constructor`, `prototype`) from JSON request bodies and query parameters before route handlers run.
- **Explicit CORS Rejection & Nginx Hardening:** Untrusted CORS origins receive explicit `403` responses, while static Nginx deployments enforce `X-Content-Type-Options`, `X-Frame-Options`, and `Referrer-Policy`.
