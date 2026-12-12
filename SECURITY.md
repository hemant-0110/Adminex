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

---

## Planned Security Controls (Phase 4+)
- **Phase 3–4:** SDK payload PII/secret scrubbing; ingestion rate limiting per application credential.
- **Phase 6–7:** Cryptographic webhook signature verification (Stripe/Razorpay); zero raw card data storage; auditable external user management actions.
- **Phase 9:** Append-only audit logging protected from modification/deletion via normal API routes.
