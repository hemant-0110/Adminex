# Adminex — Security Architecture & Policies

## Core Security Principles
1. **Security-first defaults:** Least privilege, explicit allowlists, server-side enforcement, and zero trust in client-supplied tenant or role identifiers.
2. **Secret hygiene:** No API keys, JWT secrets, database URIs, or SMTP credentials in source control. Environment variables are validated at startup via Zod.
3. **Tenant isolation:** All workspace resources enforce `workspaceId` validation against authenticated `WorkspaceMember` records on the backend.

---

## Implemented Controls (Phase 0 & Phase 1)
- **HTTP Security Headers & CORS:** `helmet` enabled; CORS restricted to `CORS_ORIGIN` with `credentials: true`.
- **Body Size Caps & Request Tracing:** JSON/URL-encoded payloads bounded (`100kb`) and correlated via `X-Request-Id`.
- **Error Sanitization:** Centralized error handler hides stack traces and internal errors when `NODE_ENV=production`.
- **Cookie-Based JWT Sessions:** Short-lived access tokens (`15m` default) and rotating refresh tokens (`7d` default) stored in `HttpOnly`, `SameSite=Lax`, `Secure` (prod/flag) cookies.
- **Immediate Session Revocation:** Refresh tokens are SHA-256 hashed in `sessions`; `requireAuth` checks active unrevoked session status on every authenticated request so revoking a session or resetting a password invalidates access immediately.
- **Password Hashing & Token Security:** Passwords hashed via `bcryptjs` (cost 12); email verification, password reset, and workspace invitation tokens are stored exclusively as SHA-256 hashes with expiration timestamps.
- **Rate Limiting:** `express-rate-limit` protects `/api/v1/auth/*` endpoints, with stricter limits on `/login`.
- **Multi-Tenant Isolation & RBAC:** `requireWorkspaceMember` validates workspace membership server-side and `requireWorkspacePermission` enforces `owner`, `admin`, `member`, and `viewer` permissions.

---

## Planned Security Controls (Phase 2+)
- **Phase 2:** One-time display of application secret keys; salted SHA-256 / HMAC key hashing at rest.
- **Phase 3–4:** SDK payload PII/secret scrubbing; ingestion rate limiting per application credential.
- **Phase 6–7:** Cryptographic webhook signature verification (Stripe/Razorpay); zero raw card data storage; auditable external user management actions.
- **Phase 9:** Append-only audit logging protected from modification/deletion via normal API routes.
