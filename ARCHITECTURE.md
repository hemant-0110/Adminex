# Adminex — System Architecture

## 1. Architectural Style
Adminex is structured as a **Modular Monolith** with strict separation between the presentation layer (`frontend/`), REST API & domain services (`backend/`), and external client telemetry SDK (`sdk/`). This minimizes operational complexity in early phases while keeping clear domain boundaries that can later extract high-volume ingestion workers without rewriting core business logic.

```
┌──────────────────────────┐        HTTPS / JSON + Cookies        ┌──────────────────────────────┐
│   Adminex Web Console    │ ◄──────────────────────────────────► │   Adminex REST API (/api/v1) │
│ React + TS + Vite + TW   │                                      │   Express + TS + Zod         │
└──────────────────────────┘                                      └──────────────┬───────────────┘
                                                                                 │
┌──────────────────────────┐        HTTPS / App API Key                          │
│ External Connected Apps  │ ────────────────────────────────────►               ▼
│ (@adminex/sdk / REST)    │                                      ┌──────────────────────────────┐
└──────────────────────────┘                                      │  Domain Services & Policies  │
                                                                  │  (Auth, Tenant, Monitoring)  │
                                                                  └──────────────┬───────────────┘
                                                                                 │
                                                   ┌─────────────────────────────┼─────────────────────────────┐
                                                   ▼                             ▼                             ▼
                                        ┌────────────────────┐        ┌────────────────────┐        ┌────────────────────┐
                                        │  MongoDB/Mongoose  │        │  Redis (Phase 1+)  │        │  Resend / Webhooks │
                                        │  Tenant-Isolated   │        │  Cache & Queues    │        │  Notifications     │
                                        └────────────────────┘        └────────────────────┘        └────────────────────┘
```

---

## 2. Application Boundaries

### Frontend (`frontend/`)
- **Responsibility:** UI rendering, client-side routing, server-state caching via TanStack Query, form validation, theme state (`dark` / `light`), and workspace context selection.
- **Rules:**
  - Never holds authoritative authorization logic (backend enforces all RBAC and tenant checks).
  - No business rules or secret tokens in `localStorage`.
  - Communicates exclusively with `/api/v1/*` via a centralized HTTP client configured with `credentials: 'include'`.

### Backend (`backend/`)
- **Layered Structure:**
  - `config/` — Validated environment variables (`zod`), database connector, logger configuration.
  - `middleware/` — Request ID injection, structured logging, global error handler, rate limiters, auth & tenant isolation guards (Phase 1+).
  - `routes/` — Versioned route tables under `/api/v1`.
  - `controllers/` — HTTP transport parsing, input validation, response formatting.
  - `services/` — Pure domain logic, database queries, cross-module orchestration.
  - `models/` — Mongoose schemas, hooks, and compound indexes.
  - `utils/` — Typed `AppError` hierarchy, async handler wrapper, crypto/pagination helpers.

### Developer SDK (`sdk/` — Phase 3)
- Lightweight, zero-blocking TypeScript package (`@adminex/sdk`) using batched asynchronous delivery, bounded retries, configurable sampling, and safe failure defaults.

---

## 3. Multi-Tenancy & Isolation Strategy
Every tenant-owned document stores a mandatory `workspaceId` (and optional `organizationId` / `applicationId`).
1. **Never trust client-supplied IDs blindly:** Every authenticated workspace route resolves the workspace and validates the user's active `WorkspaceMember` record server-side.
2. **Scoped queries:** Service methods require an explicit `workspaceId` parameter derived from verified membership context, never from unvalidated request body fields alone.
3. **Environment isolation:** Application credentials, metrics, errors, and alerts are scoped by `(workspaceId, applicationId, environment)`.

---

## 4. Authentication & Authorization Architecture (Phase 1+)
- **Authentication:** Short-lived JWT access token + rotating refresh token stored in `HttpOnly`, `SameSite=Lax`, `Secure` (in production) cookies. Refresh tokens are hashed at rest inside `sessions` to support instant revocation and "Sign out all devices".
- **RBAC:** Four core workspace roles (`owner`, `admin`, `member`, `viewer`) checked via declarative route middleware against a centralized permission matrix.

---

## 5. API Conventions
- **Base Path:** `/api/v1`
- **Envelope Format:**
  - Success: `{ success: true, data: ..., meta?: { requestId, timestamp, pagination? } }`
  - Error: `{ success: false, error: { code, message, details? }, meta: { requestId, timestamp } }`
- **Tracing:** Every request receives an `X-Request-Id` header (reused if provided cleanly or generated via `crypto.randomUUID()`).

---

## 6. Error-Handling Strategy
1. Synchronous and async route errors funnel through `asyncHandler` into a centralized `errorHandler` middleware.
2. Known domain/validation failures throw `AppError` subclasses (`BadRequestError`, `UnauthorizedError`, `ForbiddenError`, `NotFoundError`, `ConflictError`, `RateLimitError`).
3. Unexpected errors return `500 INTERNAL_SERVER_ERROR` without leaking stack traces or internal details in production.

---

## 7. Background Processing & High-Volume Data (Future Phases)
- **Phase 4+:** High-frequency ingestion endpoints will validate, normalize, and enqueue telemetry batches using Redis-backed workers (e.g., BullMQ) or buffered writes, paired with MongoDB TTL indexes and pre-aggregated time-series rollups.
- **Retention:** Granular raw events will use configurable retention windows per subscription tier (Phase 11).

---

## 8. Technical Risks & Mitigations
| Risk | Impact | Mitigation |
| --- | --- | --- |
| Cross-tenant data leakage | Critical security breach | Mandatory server-side `workspaceId` scoping + automated tenant-isolation tests |
| High-volume telemetry flooding MongoDB | Query degradation | Payload size caps, rate limiting, sampling in SDK, TTL indexes, rollup aggregations |
| Local dev without MongoDB running | Blocked startup during setup | Graceful DB status reporting in `/api/v1/health` during Phase 0; strict fail-fast option in production |
| UI bloat / fake metrics | Violates product integrity | Explicit "Awaiting Phase X" / zero-state cards until real data pipelines exist |
