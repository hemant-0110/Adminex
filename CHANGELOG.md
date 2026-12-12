# Changelog

All notable changes to Adminex will be documented in this file.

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
