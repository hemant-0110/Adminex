# Adminex — Master Project Plan

> **Product:** Adminex — Universal Application & Business Operations Management Platform  
> **Tagline:** "Your entire digital ecosystem. One control center."

---

## Phase-by-Phase Roadmap (Phases 0–12)

### Phase 0 — Repository Audit & Greenfield Technical Planning *(Current)*
- **Objectives:** Establish project structure, architectural boundaries, visual design system, frontend/backend foundations, health checks, and living documentation.
- **Gate:** Verified frontend & backend builds, working `/api/v1/health` endpoint, frontend-to-backend connectivity, zero secrets committed, and user approval before Phase 1.

### Phase 1 — Adminex Core Platform
- **Objectives:** Authentication, user profiles, multi-tenant organizations & workspaces, RBAC (`Owner`, `Administrator`, `Member`, `Viewer`), complete dashboard shell, and genuine Overview metrics.
- **Backend:** JWT access + refresh tokens in `HttpOnly` cookies, session revocation store, password hashing (Argon2/bcrypt), login rate limiting, email verification & password reset flows, workspace/membership CRUD, strict server-side tenant isolation middleware.
- **Frontend:** Auth pages (login, register, verify email, forgot/reset password), workspace switcher & creation modal, member invitations & role management, Overview dashboard wired to real backend data.
- **Database:** `users`, `organizations`, `workspaces`, `workspaceMembers`, `sessions`, `verificationTokens`.
- **Testing & Acceptance:** Registration, login, session revocation, workspace creation/switching, RBAC enforcement, cross-tenant access denial tests, dark/light theme persistence.

### Phase 2 — Application Management System
- **Objectives:** Register and manage external applications across `development`, `staging`, and `production` environments.
- **Features:** App CRUD, archive/restore/delete with confirmation, environment isolation, app IDs, public keys, secret API keys (shown once, hashed at rest), credential rotation and revocation, per-app overview dashboard.
- **Database:** `applications`, `applicationEnvironments`, `applicationCredentials`.

### Phase 3 — Application Connectivity & Developer SDK
- **Objectives:** Enable external applications to send real telemetry to Adminex.
- **Features:** Versioned public ingestion APIs (`/api/v1/ingest/*`), `@adminex/sdk` TypeScript/JS package (async queue, sampling, retry with backoff, zero host-app blocking), integration guides for React, Node.js, and Express.
- **Acceptance:** Connect an independent test application and verify live events appear in Adminex.

### Phase 4 — Monitoring & Observability
- **Objectives:** Real-time and historical operational visibility across connected applications.
- **Features:** Active health checks (configurable intervals, consecutive failure tracking, recovery events), API request & latency monitoring (P95/P99, status codes, throughput), grouped error tracking, alert threshold rules.
- **Database:** `applicationHealthChecks`, `apiMetrics`, `errorEvents`, `alertRules`.

### Phase 5 — AI & API Cost Intelligence
- **Objectives:** Track AI model usage, token consumption, latency, and budgets across providers (OpenAI, Google Gemini, Anthropic, Groq) plus a grounded AI Operational Assistant.
- **Features:** Usage ingestion & cost estimation (clearly distinguishing estimated vs verified provider billing), workspace/app/provider budgets, AI assistant backed by real Adminex queries (read-only by default, explicit confirmation for any actions).

### Phase 6 — Centralized User Management
- **Objectives:** Unified view of end-users belonging to connected applications (strictly separated from Adminex platform users).
- **Features:** External user directory, identity mapping per app, search/filter/pagination, auditable administrative actions (suspend, reactivate, revoke sessions) via explicit management webhooks/APIs.

### Phase 7 — Revenue & Subscription Analytics
- **Objectives:** Track business performance across connected apps and payment providers (Stripe, Razorpay).
- **Features:** Verified webhook ingestion with idempotency, MRR/ARR, active/cancelled subscriptions, payment failures, LTV (when sufficient data exists), distinguishing reported vs provider-confirmed vs estimated revenue.

### Phase 8 — Notifications & Incident Management
- **Objectives:** Centralized alerting and incident lifecycle management.
- **Features:** Notification center (in-app + email via Resend; extensible for Slack/Discord/webhooks), incident workflow (`Open` -> `Investigating` -> `Identified` -> `Resolved`), assignments, notes, resolution logs.

### Phase 9 — Security & Audit Management
- **Objectives:** Tamper-resistant audit logging and team security governance.
- **Features:** Append-only audit logs for all sensitive actions (logins, failed logins, role changes, credential rotations, suspensions), login history, suspicious activity detection, session management.

### Phase 10 — Integrations & Automation
- **Objectives:** Extensible integration registry (GitHub, GitLab, Vercel, AWS, GCP, MongoDB Atlas, Sentry, Slack, Discord, Stripe, Razorpay) and safe rule-based automation engine (trigger -> conditions -> bounded actions, no arbitrary code execution).

### Phase 11 — Multi-Tenant SaaS & Commercialization
- **Objectives:** Public marketing website, centralized entitlement & plan enforcement engine (`Free`, `Pro`, `Team`, `Enterprise`), usage metering, billing portal integration, trials, upgrades/downgrades.

### Phase 12 — Production Readiness
- **Objectives:** Full test pyramid (unit, integration, tenant-isolation, SDK, E2E), comprehensive security audit, performance & index tuning, Docker + CI/CD workflows, backup/rollback strategy, and complete operational documentation.

---

## Detailed Plan for Phase 1 (Pending Approval)

Once Phase 0 is approved, Phase 1 will implement:
1. **Database Connection & Models:** Strict Mongoose connection bootstrap, `User`, `Session`, `Workspace`, `WorkspaceMember`, and `Invitation` models with compound tenant indexes.
2. **Auth & Session Pipeline:** `POST /api/v1/auth/register`, `login`, `logout`, `refresh`, `verify-email`, `forgot-password`, `reset-password`, `me`, and `sessions` revocation using `HttpOnly`, `SameSite=Lax` cookies and rate-limited auth routes.
3. **Workspace & RBAC Engine:** `GET/POST /api/v1/workspaces`, `PATCH /api/v1/workspaces/:id`, member invitations & role updates, server-side `requireAuth`, `requireWorkspaceMember`, and `requireRole(...)` middleware.
4. **Frontend Integration:** Auth context with silent refresh, protected routes, Workspace context synced to `X-Workspace-Id` / route params, Settings & Users & Access pages, and real-time Overview statistics.
5. **Automated Tests:** Backend integration test suite (Vitest/Supertest + MongoDB Memory Server) verifying auth, session revocation, RBAC, and strict cross-tenant isolation.
