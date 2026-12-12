# Adminex — API Documentation

**Base URL:** `/api/v1`  
**Format:** JSON (`Content-Type: application/json`)  
**Auth Transport:** `HttpOnly`, `SameSite=Lax` cookies (`adminex_access_token`, `adminex_refresh_token`) with optional `Authorization: Bearer <token>` header fallback.

---

## 1. Standard Response Envelopes

### Success Response
```json
{
  "success": true,
  "data": {},
  "meta": {
    "requestId": "6f9d2b74-...",
    "timestamp": "2026-12-12T18:11:15.000Z"
  }
}
```

### Error Response
```json
{
  "success": false,
  "error": {
    "code": "FORBIDDEN",
    "message": "Role 'viewer' lacks 'member:invite' permission"
  },
  "meta": {
    "requestId": "6f9d2b74-...",
    "timestamp": "2026-12-12T18:11:15.000Z"
  }
}
```

---

## 2. System Endpoints (Phases 0 & 12)

- `GET /api/v1/health` — Backend service status, uptime, version, and database state.
- `GET /api/v1/health/ready` — Readiness probe returning `200` when MongoDB is connected or `503` otherwise.
- `GET /api/v1/meta` — Active phase metadata and capability flags.

---

## 3. Authentication & Session Endpoints (Phase 1)

| Method | Path | Auth | Rate Limited | Description |
| --- | --- | --- | --- | --- |
| `POST` | `/api/v1/auth/register` | Public | Yes | Register user, create default personal workspace, set auth cookies |
| `POST` | `/api/v1/auth/login` | Public | Strict | Authenticate credentials, create session, set auth cookies |
| `POST` | `/api/v1/auth/refresh` | Refresh Cookie | Yes | Rotate refresh token and issue fresh access token |
| `POST` | `/api/v1/auth/logout` | Optional/Cookie | No | Revoke current session and clear cookies |
| `POST` | `/api/v1/auth/verify-email` | Public | Yes | Verify email via token and activate account |
| `POST` | `/api/v1/auth/resend-verification` | `requireAuth` | Yes | Issue new email verification token |
| `POST` | `/api/v1/auth/forgot-password` | Public | Yes | Request password reset token |
| `POST` | `/api/v1/auth/reset-password` | Public | Yes | Reset password and revoke all active sessions |
| `GET` | `/api/v1/auth/me` | `requireAuth` | No | Return authenticated user profile & workspace memberships |
| `PATCH` | `/api/v1/auth/profile` | `requireAuth` | No | Update current user's name and avatar URL |
| `GET` | `/api/v1/auth/sessions` | `requireAuth` | No | List active unrevoked sessions |
| `DELETE` | `/api/v1/auth/sessions/:sessionId` | `requireAuth` | No | Revoke a specific session immediately |
| `POST` | `/api/v1/auth/logout-all` | `requireAuth` | No | Revoke all active sessions for current user |

---

## 4. Workspace & RBAC Endpoints (Phase 1)

All workspace endpoints require `requireAuth`. Workspace-scoped routes enforce `requireWorkspaceMember` and `requireWorkspacePermission(...)` server-side.

| Method | Path | Permission | Description |
| --- | --- | --- | --- |
| `GET` | `/api/v1/workspaces` | Authenticated | List workspaces the user belongs to |
| `POST` | `/api/v1/workspaces` | Authenticated | Create a new personal or organization workspace |
| `POST` | `/api/v1/workspaces/invitations/accept` | Authenticated | Accept a workspace invitation token matching user email |
| `GET` | `/api/v1/workspaces/:workspaceId` | `workspace:read` | Fetch workspace details & permissions |
| `PATCH` | `/api/v1/workspaces/:workspaceId` | `workspace:update` | Update workspace name or type (Owner/Admin) |
| `DELETE` | `/api/v1/workspaces/:workspaceId` | `workspace:delete` | Delete workspace (Owner only, >1 workspace required) |
| `GET` | `/api/v1/workspaces/:workspaceId/overview` | `overview:read` | Real workspace counts, role breakdown, and activity |
| `GET` | `/api/v1/workspaces/:workspaceId/members` | `member:read` | List workspace members |
| `PATCH` | `/api/v1/workspaces/:workspaceId/members/:memberId` | `member:update_role` | Update member role or transfer ownership |
| `DELETE` | `/api/v1/workspaces/:workspaceId/members/:memberId` | `member:remove` | Remove a member from workspace |
| `GET` | `/api/v1/workspaces/:workspaceId/invitations` | `member:invite` | List active pending invitations |
| `POST` | `/api/v1/workspaces/:workspaceId/invitations` | `member:invite` | Invite user by email (`admin`, `member`, `viewer`) |
| `DELETE` | `/api/v1/workspaces/:workspaceId/invitations/:invitationId` | `member:invite` | Revoke a pending invitation |

---

## 5. Application Management Endpoints (Phase 2)

Mounted at `/api/v1/workspaces/:workspaceId/applications`. Every route enforces `requireAuth`, `requireWorkspaceMember`, and `requireWorkspacePermission(...)`.

| Method | Path | Permission | Description |
| --- | --- | --- | --- |
| `GET` | `/` | `application:read` | List workspace applications (`?status=&type=&search=`) |
| `POST` | `/` | `application:create` | Register app, provision environments & return initial secret keys **once** |
| `GET` | `/:applicationId` | `application:read` | Fetch app detail, environments & masked credential metadata (no secret) |
| `PATCH` | `/:applicationId` | `application:update` | Update app name, description, type, tech stack, version, URL, or owner |
| `POST` | `/:applicationId/archive` | `application:archive` | Archive an active application |
| `POST` | `/:applicationId/restore` | `application:archive` | Restore an archived application |
| `DELETE` | `/:applicationId` | `application:delete` | Permanently delete app, environments, and credentials (`{ confirmName }`) |
| `PATCH` | `/:applicationId/environments/:environmentId` | `application:update` | Update environment health-check URL, interval, or allowed origins |
| `POST` | `/:applicationId/environments/:environmentId/credentials` | `credential:manage` | Generate new environment API key (secret returned **once**) |
| `POST` | `/:applicationId/credentials/:credentialId/rotate` | `credential:manage` | Revoke existing key and issue replacement secret **once** |
| `POST` | `/:applicationId/credentials/:credentialId/revoke` | `credential:manage` | Permanently revoke an active API key |
| `GET` | `/:applicationId/telemetry` | `application:read` | Fetch ingested health reports, events, grouped errors & API metrics (`?environment=`) |
| `PATCH` | `/:applicationId/management` | `credential:manage` | Configure HMAC-signed external user management webhook (`{ managementWebhookUrl, rotateSecret? }`) |

---

## 6. Public SDK Ingestion API (Phase 3)

Mounted at `/api/v1/ingest`. Authenticated via application secret API key (`X-Adminex-Api-Key: sk_*` or `Authorization: Bearer sk_*`), optional `X-Adminex-App-Id` and `X-Adminex-Environment` verification headers, and protected by `ingestRateLimiter`.

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/v1/ingest/metadata` | App API Key | Retrieve application metadata & active environment |
| `GET` | `/api/v1/ingest/stats` | App API Key | Retrieve 24h event/request/error counts for this app environment |
| `POST` | `/api/v1/ingest/health` | App API Key | Report application health (`healthy` \| `degraded` \| `unhealthy`) |
| `POST` | `/api/v1/ingest/events` | App API Key | Ingest single custom event or `{ events: [...] }` batch |
| `POST` | `/api/v1/ingest/errors` | App API Key | Ingest single error or `{ errors: [...] }` batch (auto-grouped by fingerprint) |
| `POST` | `/api/v1/ingest/metrics` | App API Key | Ingest API metric or `{ metrics: [...] }` batch |
| `POST` | `/api/v1/ingest/ai-usage` | App API Key | Ingest AI model/token/cost record or `{ records: [...] }` batch |
| `POST` | `/api/v1/ingest/users` | App API Key | Sync connected application user profiles (`{ externalUserId, displayName, email?, status?, metadata? }`) |
| `POST` | `/api/v1/ingest/revenue` | App API Key | Report app-level or estimated revenue/subscription events (`{ externalEventId, eventType, amountCents, ... }`) |
| `POST` | `/api/v1/ingest/batch` | App API Key | Combined batch ingestion (`{ health?, events?, errors?, metrics?, aiUsage? }`) |

---

## 7. Monitoring & Alerting Endpoints (Phase 4)

Mounted at `/api/v1/workspaces/:workspaceId/monitoring`. Protected by `requireAuth`, `requireWorkspaceMember`, and `monitoring:read` / `monitoring:manage`.

| Method | Path | Permission | Description |
| --- | --- | --- | --- |
| `GET` | `/` | `monitoring:read` | Fetch uptime, API metrics, time-series, endpoints, errors & alerts (`?range=1h\|24h\|7d&applicationId=&environment=`) |
| `PATCH` | `/errors/:errorId` | `monitoring:manage` | Update error group resolution status (`open` \| `acknowledged` \| `resolved`) |
| `POST` | `/alerts` | `monitoring:manage` | Create alert rule (`downtime` \| `error_rate` \| `high_latency` \| `traffic_spike`) |
| `PATCH` | `/alerts/:ruleId` | `monitoring:manage` | Enable or pause an alert rule |
| `DELETE` | `/alerts/:ruleId` | `monitoring:manage` | Delete an alert rule |
| `POST` | `/probes/:environmentId/run` | `monitoring:manage` | Trigger an immediate active HTTP health probe for an environment |

---

## 8. AI & API Cost Intelligence Endpoints (Phase 5)

Mounted at `/api/v1/workspaces/:workspaceId/ai`. Protected by `requireAuth`, `requireWorkspaceMember`, and `ai:read` / `ai:manage`.

| Method | Path | Permission | Description |
| --- | --- | --- | --- |
| `GET` | `/analytics` | `ai:read` | AI request/token/cost analytics (`estimated` vs `provider_verified`), breakdowns, trends & budget status (`?range=7d\|30d\|90d&applicationId=&provider=`) |
| `POST` | `/budgets` | `ai:manage` | Create monthly AI budget (`workspace` \| `application` \| `provider`) |
| `DELETE` | `/budgets/:budgetId` | `ai:manage` | Delete an AI budget |
| `POST` | `/assistant` | `ai:read` | Query the read-only grounded operational assistant |

---

## 9. Centralized External User Management Endpoints (Phase 6)

Mounted at `/api/v1/workspaces/:workspaceId/app-users`. Protected by `requireAuth`, `requireWorkspaceMember`, and `app_user:read` / `app_user:manage`.

| Method | Path | Permission | Description |
| --- | --- | --- | --- |
| `GET` | `/` | `app_user:read` | Paginated, searchable, filterable list of external connected app users (`?page=&limit=&applicationId=&status=&search=`) |
| `GET` | `/:appUserId` | `app_user:read` | User profile, scrubbed metadata, attributed events & admin action audit trail |
| `POST` | `/:appUserId/suspend` | `app_user:manage` | Dispatch signed `suspend` action to app management webhook & update status |
| `POST` | `/:appUserId/reactivate` | `app_user:manage` | Dispatch signed `reactivate` action to app management webhook & update status |
| `POST` | `/:appUserId/revoke-sessions` | `app_user:manage` | Dispatch signed `revoke_sessions` action to app management webhook |

---

## 10. Revenue, Subscriptions & Payment Webhooks (Phase 7)

Mounted at `/api/v1/workspaces/:workspaceId/revenue` (plus public verified webhook receiver under `/api/v1/webhooks`).

| Method | Path | Auth / Permission | Description |
| --- | --- | --- | --- |
| `GET` | `/api/v1/workspaces/:workspaceId/revenue` | `revenue:read` | Revenue overview (MRR, ARR, LTV, verified vs app-reported vs estimated, subscriptions, transactions) |
| `POST` | `/api/v1/workspaces/:workspaceId/revenue/integrations` | `revenue:manage` | Register Stripe or Razorpay webhook signing secret & generate endpoint URL |
| `DELETE` | `/api/v1/workspaces/:workspaceId/revenue/integrations/:integrationId` | `revenue:manage` | Remove a payment webhook integration |
| `POST` | `/api/v1/webhooks/payments/:provider/:webhookEndpointId` | HMAC Signature | Receive, cryptographically verify, and deduplicate Stripe or Razorpay webhook events |

---

## 11. Incidents & Notification Center (Phase 8)

Mounted at `/api/v1/workspaces/:workspaceId/incidents` and `/api/v1/workspaces/:workspaceId/notifications`. Protected by `requireAuth`, `requireWorkspaceMember`, and `incident:read` / `incident:manage` (read/mark-read actions require `incident:read`).

| Method | Path | Permission | Description |
| --- | --- | --- | --- |
| `GET` | `/incidents` | `incident:read` | List incidents filtered by `?status=`, `?severity=`, and `?applicationId=` along with workspace applications & members |
| `POST` | `/incidents` | `incident:manage` | Open a manual incident (`title`, `description?`, `severity`, `applicationId?`, `environment?`, `assigneeId?`) |
| `PATCH` | `/incidents/:incidentId` | `incident:manage` | Update incident status (`open` \| `investigating` \| `identified` \| `resolved`), severity, assignee, or resolution summary |
| `POST` | `/incidents/:incidentId/notes` | `incident:manage` | Append an investigation note and timeline entry to an incident |
| `GET` | `/notifications` | `incident:read` | Fetch recent workspace notifications and per-user `unreadCount` (`?unreadOnly=true`) |
| `POST` | `/notifications/:notificationId/read` | `incident:read` | Mark a single notification as read for the current user |
| `POST` | `/notifications/read-all` | `incident:read` | Mark all workspace notifications as read for the current user |
| `GET` | `/notifications/channels` | `incident:read` | List configured external alert delivery channels (`email`, `slack`, `discord`, `webhook`) |
| `POST` | `/notifications/channels` | `incident:manage` | Register a new external notification delivery channel with `minSeverity` filtering |
| `DELETE` | `/notifications/channels/:channelId` | `incident:manage` | Remove a notification delivery channel |

---

## 12. Security & Audit Management (Phase 9)

Mounted at `/api/v1/workspaces/:workspaceId/audit` and `/api/v1/workspaces/:workspaceId/security`. Protected by `requireAuth`, `requireWorkspaceMember`, and `security:read` / `security:manage` (restricted to `owner` and `admin`).

| Method | Path | Permission | Description |
| --- | --- | --- | --- |
| `GET` | `/audit` | `security:read` | Paginated, filterable, searchable immutable audit ledger (`?page=&limit=&action=&resource=&outcome=&severity=&applicationId=&search=`) |
| `PATCH` / `DELETE` | `/audit/:auditId` | `security:manage` | Explicitly blocked (`403 AUDIT_LOG_IMMUTABLE`) to enforce append-only integrity |
| `GET` | `/security/overview` | `security:read` | Security posture checklist, active member sessions, login & suspicious event history, credential age inventory, and RBAC matrix |
| `DELETE` | `/security/sessions/:sessionId` | `security:manage` | Admin revocation of an active session belonging to a workspace member |

---

## 13. Integrations & Automation (Phase 10)

Mounted at `/api/v1/workspaces/:workspaceId/integrations` and `/api/v1/workspaces/:workspaceId/automations`. Protected by `requireAuth`, `requireWorkspaceMember`, and `integration:read/manage` or `automation:read/manage`.

| Method | Path | Permission | Description |
| --- | --- | --- | --- |
| `GET` | `/integrations` | `integration:read` | Return provider catalog and connected/error integrations with masked credential hints |
| `POST` | `/integrations` | `integration:manage` | Authorize, verify, encrypt, and connect an external integration |
| `POST` | `/integrations/:integrationId/test` | `integration:manage` | Re-run live connectivity verification and update integration status |
| `DELETE` | `/integrations/:integrationId` | `integration:manage` | Disconnect and delete encrypted integration credentials |
| `GET` | `/automations` | `automation:read` | List workspace automation rules and recent execution history logs |
| `POST` | `/automations` | `automation:manage` | Create declarative trigger/condition/action workflow rule |
| `PATCH` | `/automations/:ruleId` | `automation:manage` | Enable, disable, or update conditions/actions on a rule |
| `DELETE` | `/automations/:ruleId` | `automation:manage` | Delete an automation rule |
| `POST` | `/automations/:ruleId/test` | `automation:manage` | Execute rule manually with synthetic trigger payload for verification |

---

## 14. Public SaaS & Workspace Billing Endpoints (Phase 11)

Public endpoints are mounted at `/api/v1/public` (no auth required), and workspace billing is mounted at `/api/v1/workspaces/:workspaceId/billing` (`billing:read` / `billing:manage`).

| Method | Path | Auth / Permission | Description |
| --- | --- | --- | --- |
| `GET` | `/api/v1/public/plans` | Public | Returns centralized `free`, `pro`, `team`, and `enterprise` tier definitions |
| `POST` | `/api/v1/public/contact` | Public (Rate-limited) | Validates and logs commercial contact inquiries (`{ name, email, company?, message }`) |
| `GET` | `/api/v1/workspaces/:workspaceId/billing` | `billing:read` | Returns active subscription, trial state, live metered usage vs plan limits, and usage history |
| `POST` | `/api/v1/workspaces/:workspaceId/billing/plan` | `billing:manage` | Upgrade, downgrade, or start 14-day trial (`{ planTier, billingCycle?, startTrial? }`) |
| `POST` | `/api/v1/workspaces/:workspaceId/billing/cancel` | `billing:manage` | Cancel subscription (`{ immediate?: boolean }`), reverting to Free tier when immediate |
