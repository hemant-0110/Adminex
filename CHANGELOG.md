# Changelog

All notable changes to Adminex will be documented in this file.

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
