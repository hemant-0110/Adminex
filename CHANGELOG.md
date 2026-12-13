# Changelog

All notable changes to Adminex will be documented in this file.

## [1.0.1] - 2026-12-13 (Graphite + Electric Indigo Theme Migration)
### Changed
- **Centralized Design Tokens (`frontend/src/styles/index.css`, `frontend/src/styles/chartTheme.ts`):** Migrated Adminex's Tailwind v4 CSS variables and Recharts palette from legacy navy/blue to the **Graphite + Electric Indigo** dark-first & light-mode system, including `.adx-input`, semantic status variables, surface elevations, dividers, and focus rings.
- **Application-Wide UI Migration:** Updated `BrandMark`, `public/adminex-mark.svg`, `Button`, `Badge`, `Card`, `StatePanel`, `AuthLayout`, `Sidebar`, `TopBar`, `CommandSearchModal`, `CreateWorkspaceModal`, `RegisterApplicationModal`, `BillingPortalPanel`, `ConnectedAppUsersPanel`, `PublicLayout`, public marketing pages, auth pages, and every console page (`Overview`, `Applications`, `ApplicationDetail`, `Monitoring`, `AiIntelligence`, `UsersAccess`, `Revenue`, `Incidents`, `SecurityAudit`, `Integrations`, `Settings`, `ModulePlaceholder`) to consume centralized design tokens while preserving semantic status indicators and existing functionality.
- **Documentation (`ARCHITECTURE.md`, `PROGRESS.md`):** Documented light/dark palettes, token usage, `.adx-input`, `chartTheme.ts` consumption, and semantic status color rules.

## [1.0.0] - 2026-12-13 (Phase 12 — Production Readiness)
### Added
- **Security Hardening & Readiness:** Added `sanitizeInputMiddleware` (blocking `$` operator injection & prototype pollution), global `apiRateLimiter`, reverse-proxy `trust proxy`, `403` CORS rejection, and `GET /api/v1/health/ready`.
- **Frontend Performance Optimization:** Configured `vite.config.ts` `manualChunks` (`vendor-charts`, `vendor-icons`, `vendor-query`, `vendor-react`) to split large runtime chunks.
- **Deployment & CI/CD Baseline:** Added `backend/Dockerfile`, `frontend/Dockerfile`, `frontend/nginx.conf`, `docker-compose.yml`, `.dockerignore`, `frontend/vercel.json`, `.github/workflows/ci.yml`, and `docs/DEPLOYMENT_GUIDE.md`.
- **Production Verification Suite:** Added `backend/tests/phase12.production-readiness.test.ts` testing readiness, security headers, CORS, NoSQL sanitization, E2E telemetry-to-automation flow, and full cross-tenant isolation across all 13 protected workspace endpoints.

## [0.12.0] - 2026-12-13 (Phase 11 — Multi-Tenant SaaS & Commercialization)
### Added
- **Centralized Entitlements (`plans.ts`, `Subscription.ts`, `UsageRecord.ts`, `billing.service.ts`):** Defined `free`, `pro`, `team`, and `enterprise` tiers with retention windows, trial lengths, and quota limits enforced server-side (`403 PLAN_LIMIT_EXCEEDED`) across application creation, member invitations, integrations, and automations.
- **Subscription Lifecycle & Metering:** Built `/api/v1/workspaces/:workspaceId/billing` APIs for live usage metering (`UsageRecord`), upgrades, downgrades, 14-day trials, cancellations, and `AuditLog` tracking, plus `billing:read` and `billing:manage` RBAC permissions.
- **Public SaaS Website (`PublicLayout.tsx`, `PublicPages.tsx`):** Added Landing (`/` when signed out or `/welcome`), Features, Integrations Catalog, live Pricing (`/pricing`), Developer Docs, and working Contact form (`/contact` → `/api/v1/public/contact`).
- **Billing Portal UI (`BillingPortalPanel.tsx`, `/billing`, `SettingsPage.tsx`):** Added metered quota bars, monthly/yearly billing toggle, self-serve trial & plan management, cancellation controls, and subscription history.
- **Tests:** Added `backend/tests/phase11.saas-billing.test.ts` verifying public catalog/contact endpoints, Free-tier quota enforcement across apps/members/automations, 14-day trial unlock, yearly upgrade, immediate cancellation reversion, and viewer RBAC.

## [0.11.0] - 2026-12-13 (Phase 10 — Integrations & Automation)
### Added
- **Integration Registry (`Integration.ts`, `integration.service.ts`):** Added 11-provider catalog (`GitHub`, `GitLab`, `Vercel`, `AWS`, `Google Cloud`, `MongoDB Atlas`, `Sentry`, `Slack`, `Discord`, `Stripe`, `Razorpay`) with live verification checks, AES-256-GCM encrypted credential storage (`INTEGRATION_ENCRYPTION_KEY`), masked credential hints, connectivity re-testing, and disconnect auditing.
- **Declarative Automation Engine (`AutomationRule.ts`, `AutomationExecution.ts`, `automation.service.ts`):** Added rule-based WHEN → IF → THEN automation engine supporting `application.unavailable`, `application.recovered`, `ai.budget_exceeded`, `monitoring.alert_triggered`, and `security.suspicious_activity` triggers, typed conditions, curated safe actions (`create_incident`, `notify_admins`, `notify_owner`, `notify_workspace`, `record_event`, `dispatch_integration`), execution history, partial-failure tracking, and enable/disable controls.
- **Platform Event Wiring:** Wired automation evaluation into `healthProbe.service.ts`, `aiIntelligence.service.ts` / `ingestion.service.ts` (AI budget threshold checks), and `audit.service.ts`.
- **Frontend Console (`IntegrationsPage.tsx`):** Added verified connection management, provider connection modal, automation workflow builder with presets, execution history log viewer, and RBAC permission gating.
- **Tests:** Added `backend/tests/phase10.integrations-automations.test.ts` verifying provider connection gating, encrypted secret masking, production outage automation escalation, 80% AI budget automation trigger, partial-failure resilience, enable/disable toggle, and viewer RBAC.

## [0.10.0] - 2026-12-13 (Phase 9 — Security & Audit Management)
### Added
- **Append-Only Audit Trails (`AuditLog`, `requestContext.ts`):** Added `AuditLog` schema protected against updates and deletions via Mongoose mutation hooks and `403 AUDIT_LOG_IMMUTABLE` endpoints, enriched via `AsyncLocalStorage` (`requestId`, `ipAddress`, `userAgent`) with recursive secret scrubbing.
- **Login History & Suspicious Activity Detection (`LoginEvent`, `audit.service.ts`):** Tracked successful, failed, and blocked authentication attempts, flagging repeated failed logins (`>=3` in 15m) and unfamiliar IP/client logins while emitting `security_event` notifications.
- **RBAC Access Denial & Administrative Auditing:** Instrumented auth/session changes, workspace/member mutations, application/credential rotations, external user suspensions, integrations, incidents, notification channels, plus automatic `security.rbac_denied` and `security.access_denied` logging.
- **Security Governance APIs & UI (`SecurityAuditPage.tsx`):** Added `/api/v1/workspaces/:workspaceId/audit` and `/api/v1/workspaces/:workspaceId/security` (`security:read` / `security:manage` restricted to `owner` and `admin`), live member session revocation, credential age inventory, posture checklist, and RBAC matrix.
- **Tests:** Added `backend/tests/phase9.security-audit.test.ts` verifying audit trails, request context capture, immutability enforcement, suspicious login alerts, session revocation, and RBAC/tenant blocking.

## [0.9.0] - 2026-12-13 (Phase 8 — Notifications & Incident Management)
### Added
- **Incident & Notification Models:** Added `Notification`, `NotificationChannel` (`email`, `slack`, `discord`, `webhook`), and `Incident` (`open` | `investigating` | `identified` | `resolved`) schemas with RBAC permissions (`incident:read`, `incident:manage`).
- **Automated Outage & Alert Pipelines:** Connected `healthProbe.service.ts` failure/recovery cycles and alert threshold breaches to automatically open/update `health_probe` incidents, store in-app notifications, and dispatch to configured Email, Slack, Discord, and Webhook channels.
- **Incident Triage & Notification Center APIs:** Implemented `/api/v1/workspaces/:workspaceId/incidents` and `/api/v1/workspaces/:workspaceId/notifications` endpoints for incident creation, assignment, status transitions, investigation notes, read/unread tracking, and external channel management.
- **Live UI Integration (`IncidentsPage.tsx`, `TopBar.tsx`, `OverviewPage.tsx`):** Added live unread badge and quick-read controls in the global TopBar Notification Center, real active incident & unread counts on Overview, and full Incident Triage + Notification Feed + Channel management workspace UI.
- **Tests:** Added `backend/tests/phase8.incidents-notifications.test.ts` verifying simulated `/health` downtime -> automatic incident + in-app notification + live webhook POST delivery, incident lifecycle, read/unread tracking, tenant isolation, and viewer RBAC enforcement.

## [0.8.0] - 2026-12-13 (Phase 7 — Revenue & Subscription Analytics)
### Added
- **Payment Webhook Verification & Idempotency:** Added `PaymentIntegration`, `RevenueEvent` (unique `{ provider, externalEventId }`), and `AppSubscription` schemas, plus `POST /api/v1/webhooks/payments/:provider/:webhookEndpointId` verifying Stripe (`Stripe-Signature`) and Razorpay (`X-Razorpay-Signature`) HMAC-SHA256 signatures against raw request bodies.
- **Revenue Analytics & SDK Tracking:** Added `adminex.trackRevenue(...)` in `@adminex/sdk`, `POST /api/v1/ingest/revenue`, and `GET /api/v1/workspaces/:workspaceId/revenue` computing MRR, ARR, active/cancelled/past_due subscriptions, payment failures, daily trends, LTV (only when churn data exists), and explicit `provider_confirmed` vs `app_reported` vs `estimated` breakdown.
- **Revenue Dashboard (`RevenuePage.tsx`):** Added stacked Recharts daily revenue breakdown, Stripe/Razorpay webhook connector modal, subscriptions table, and deduplicated transaction ledger.
- **Tests:** Added `backend/tests/phase7.revenue.test.ts` verifying invalid signature rejection (`401`), Stripe & Razorpay webhook processing, duplicate replay deduplication, SDK revenue reporting, and MRR/ARR/LTV math.

## [0.7.0] - 2026-12-13 (Phase 6 — Centralized User Management)
### Added
- **App-Scoped External User Directory:** Added `ExternalAppUser` and `ExternalUserAction` schemas strictly separated from Adminex `users`, keyed uniquely by `(applicationId, externalUserId)`.
- **SDK & Ingestion Support:** Added `adminex.identifyUser(...)` to `@adminex/sdk` and `POST /api/v1/ingest/users` endpoint with automatic sensitive metadata scrubbing.
- **HMAC-Signed Management Actions:** Added `PATCH /applications/:id/management` to configure per-application management webhooks with one-time `whsec_*` signing secrets, and `POST /app-users/:id/{suspend,reactivate,revoke-sessions}` executing signed requests and recording `ExternalUserAction` audit trails.
- **Frontend Console:** Added `ConnectedAppUsersPanel` (search, app/status filters, pagination, metadata & activity inspection modal, audited admin actions) in `UsersAccessPage` and webhook configuration in `ApplicationDetailPage`.
- **Tests:** Added `backend/tests/phase6.app-users.test.ts` verifying cross-app identity isolation, scrubbed metadata, signed webhook verification, and viewer RBAC enforcement.

## [0.6.0] - 2026-12-13 (Phase 5 — AI & API Cost Intelligence)
### Added
- **AI Usage Ingestion & Pricing:** Added `AiUsageRecord` model, `aiPricing.ts` reference estimator (OpenAI, Google Gemini, Anthropic, Groq), `@adminex/sdk` `trackAiUsage()`, and `/api/v1/ingest/ai-usage` endpoint.
- **Cost Analytics & Budgets:** Implemented `aiIntelligence.service.ts` and `AiBudget` with clear separation of `estimated`, `app_reported`, and `provider_verified` costs, breakdowns by application/provider/model, daily spend trends, and month-to-date budget alerts.
- **Grounded AI Operational Assistant:** Built read-only `aiAssistant.service.ts` answering operational questions from real MongoDB telemetry and blocking destructive action requests.
- **AI Intelligence Console (`AiIntelligencePage.tsx`):** Added Recharts daily spend chart, cost breakdowns, monthly budget progress manager, and interactive operational assistant UI.
- **Tests:** Added `backend/tests/phase5.ai-intelligence.test.ts` and SDK `trackAiUsage` unit tests.

## [0.5.0] - 2026-12-13 (Phase 4 — Monitoring & Observability)
### Added
- **Active Health Probe Runner:** Implemented `healthProbe.service.ts` with configurable environment intervals, failure/recovery tracking (`consecutiveFailures`, `lastSuccessAt`, `health.failed`, `health.recovered`), and manual "Probe Now" triggers.
- **Monitoring Aggregations & Error Triage:** Built `monitoring.service.ts` computing uptime %, request throughput, 5xx error rates, slow requests, Avg/P95/P99 latency, time-series buckets (`1h`, `24h`, `7d`), endpoint breakdowns, and error group resolution transitions (`open`, `acknowledged`, `resolved`).
- **Threshold Alerting:** Added `AlertRule` and `AlertEvent` models with evaluation for `downtime`, `error_rate`, `high_latency`, and `traffic_spike`.
- **Monitoring Dashboard (`MonitoringPage.tsx`):** Added interactive Recharts `AreaChart` and `LineChart` visualizations, environment probe controls, endpoint performance table, error stack inspection & triage, and alert rule management.
- **Automated Tests:** Added `backend/tests/phase4.monitoring.test.ts` simulating service outage, consecutive failure alert triggering, recovery detection, and P95/P99 metric aggregation.

## [0.4.0] - 2026-12-13 (Phase 3 — Application Connectivity & Developer SDK)
### Added
- **Telemetry Models & Ingestion API:** Added `ApplicationHealthCheck`, `ApplicationEvent`, `ErrorEvent` (fingerprint-grouped), and `ApiMetric` collections with 30-day TTL indexes and `/api/v1/ingest/*` endpoints authenticated via `requireSdkAuth` and protected by `ingestRateLimiter`.
- **Developer SDK (`@adminex/sdk`):** Built zero-dependency TypeScript/ESM package in `sdk/` supporting `reportHealth`, `trackEvent`, `captureError`, `recordMetric`, `expressMiddleware`, `getMetadata`, `flush`, and `shutdown`, with async batching, sampling, exponential backoff retries, and recursive sensitive-field scrubbing.
- **Live Dashboard Telemetry:** Wired `GET /api/v1/workspaces/:workspaceId/applications/:applicationId/telemetry` and updated `ApplicationDetailPage` and `OverviewPage` to show live SDK connectivity, health status, recent events, grouped errors, API metrics, and an environment-aware SDK setup snippet.
- **Documentation & Tests:** Added `docs/SDK_INTEGRATION_GUIDE.md`, `sdk/tests/sdk.test.ts` (3/3 passing), and `backend/tests/phase3.sdk-ingest.test.ts` connecting an independent Express test app to Adminex via `@adminex/sdk`.

## [0.3.0] - 2026-12-13 (Phase 2 — Application Management System)
### Added
- **Application Registry & Models:** Implemented `Application`, `ApplicationEnvironment`, and `ApplicationCredential` schemas with workspace-scoped uniqueness and indexing.
- **Environments & Credentials:** Added isolated `development`, `staging`, and `production` environments per application with environment-specific settings and `pk_*/sk_*` credentials. Secret keys are returned only once upon creation or rotation and stored as SHA-256 hashes.
- **Application Lifecycle & RBAC:** Implemented create, edit, archive, restore, and name-confirmed delete endpoints protected by workspace RBAC (`application:*`, `credential:*`).
- **Frontend Applications Console:** Added `ApplicationsPage`, `RegisterApplicationModal` (with one-time secret key reveal), and `ApplicationDetailPage` (environment switcher, config editor, credential generation/rotation/revocation, lifecycle controls), plus live application counts on `OverviewPage`.
- **Automated Tests:** Added `backend/tests/phase2.applications.test.ts` verifying multi-app registration, one-time secret handling, rotation/revocation, lifecycle actions, cross-tenant isolation, and viewer RBAC boundaries.

## [0.2.0] - 2026-12-12 (Phase 1 — Adminex Core Platform)
### Added
- **Authentication & Sessions:** Registration, login, logout, refresh token rotation, email verification, password reset, active session listing, single-session revocation, and logout-all-devices using `HttpOnly` JWT cookies and `express-rate-limit`.
- **Database Models:** Implemented `User`, `Session`, `Workspace`, `WorkspaceMember`, `WorkspaceInvitation`, and `WorkspaceActivity` Mongoose schemas with compound unique and TTL indexes.
- **Multi-Tenant Workspaces & RBAC:** Personal and organization workspaces, workspace switching and creation, email invitations with hashed tokens, member role updates, ownership transfer, and server-side RBAC enforcement (`owner`, `admin`, `member`, `viewer`).
- **Frontend Auth & Core Console:** Login, registration, forgot/reset password, email verification, and accept-invite pages; route guards; real workspace switcher and creator modal; `Users & Access` page; `Settings` page; and genuine `Overview` dashboard.
- **Automated Tests:** Added Vitest + Supertest integration suite (`backend/tests/phase1.auth-workspace.test.ts`) verifying auth cookies, refresh rotation, immediate session revocation, email/password tokens, cross-tenant isolation, and RBAC enforcement.

## [0.1.0] - 2026-12-12 (Phase 0 — Greenfield Initialization)
### Added
- Created core repository structure (`frontend/`, `backend/`, `sdk/`, `docs/`).
- Added master documentation suite (`README.md`, `PROJECT_PLAN.md`, `ARCHITECTURE.md`, `PROGRESS.md`, `DATABASE_SCHEMA.md`, `API_DOCUMENTATION.md`, `SECURITY.md`).
- Initialized Express + TypeScript backend and React + Vite + Tailwind CSS frontend with Adminex design system and live `/api/v1/health` verification.
