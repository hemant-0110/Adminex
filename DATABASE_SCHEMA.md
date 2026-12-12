# Adminex — Database Schema Design

**Database Engine:** MongoDB + Mongoose ODM  
**Design Principle:** Progressive schema implementation per phase, strict multi-tenant isolation via indexed `workspaceId` references, and explicit separation between Adminex platform users and external connected application users.

---

## Collection Roadmap

### Phase 1 — Core Platform Collections
1. **`users`**
   - `_id`, `name`, `email` (unique, lowercase, indexed), `passwordHash`, `avatarUrl`, `status` (`pending_verification` | `active` | `suspended`), `emailVerifiedAt`, `lastLoginAt`, `createdAt`, `updatedAt`.
2. **`sessions`**
   - `_id`, `userId` (indexed), `refreshTokenHash` (unique), `userAgent`, `ipAddress`, `expiresAt` (TTL index), `revokedAt`, `createdAt`.
3. **`workspaces`**
   - `_id`, `name`, `slug` (unique), `type` (`personal` | `organization`), `ownerId` (indexed), `planTier` (`free` | `pro` | `team` | `enterprise`), `createdAt`, `updatedAt`.
4. **`workspaceMembers`**
   - `_id`, `workspaceId`, `userId`, `role` (`owner` | `admin` | `member` | `viewer`), `invitedBy`, `joinedAt`.
   - Compound unique index: `{ workspaceId: 1, userId: 1 }`.
5. **`workspaceInvitations`**
   - `_id`, `workspaceId` (indexed), `email` (indexed), `role`, `tokenHash` (unique), `expiresAt` (TTL index), `acceptedAt`, `revokedAt`, `invitedBy`.
6. **`workspaceActivities`**
   - `_id`, `workspaceId` (indexed), `actorId`, `actorName`, `action`, `summary`, `metadata`, `createdAt`.
   - Compound index: `{ workspaceId: 1, createdAt: -1 }`.

### Phase 2 — Application Management Collections
7. **`applications`**
   - `_id`, `workspaceId` (indexed), `publicAppId` (unique), `name`, `slug`, `description`, `logoUrl`, `appUrl`, `type` (`web` | `backend_api` | `mobile_backend` | `saas` | `internal_tool` | `other`), `techStack` (`string[]`), `version`, `status` (`active` | `archived`), `ownerId`, `archivedAt`, `lastActivityAt`, `createdAt`, `updatedAt`.
   - Compound unique index: `{ workspaceId: 1, slug: 1 }`; query index `{ workspaceId: 1, status: 1, createdAt: -1 }`.
8. **`applicationEnvironments`**
   - `_id`, `workspaceId` (indexed), `applicationId` (indexed), `name` (`development` | `staging` | `production`), `healthCheckUrl`, `healthCheckIntervalSec`, `allowedOrigins`, `createdAt`, `updatedAt`.
   - Compound unique index: `{ applicationId: 1, name: 1 }`.
9. **`applicationCredentials`**
   - `_id`, `workspaceId` (indexed), `applicationId` (indexed), `environmentId` (indexed), `label`, `publicKey` (unique), `secretHash` (unique, `select: false`), `keyPrefix`, `lastFour`, `status` (`active` | `revoked`), `lastUsedAt`, `createdBy`, `revokedAt`, `revokedBy`, `createdAt`, `updatedAt`.

### Phase 3–4 — Telemetry, Monitoring & Errors
9. **`applicationEvents`** (SDK custom events — TTL indexed by retention tier)
10. **`applicationHealthChecks`** (uptime probe results, latency, consecutive failures)
11. **`apiMetrics`** (status codes, duration buckets, endpoint summaries — scrubbed of PII/secrets)
12. **`errorEvents`** (grouped via `fingerprintHash`, occurrence counts, resolution status)

### Phase 5 — AI & API Cost Intelligence
13. **`aiUsageRecords`** (`workspaceId`, `applicationId`, `provider`, `model`, `inputTokens`, `outputTokens`, `estimatedCostUsd`, `billingSource`: `'estimated'` | `'verified'`, `latencyMs`, `status`, `timestamp`)
14. **`aiBudgets`** (workspace, app, and provider thresholds)

### Phase 6 — Centralized External User Management
15. **`externalAppUsers`** (strictly separate from `users`: `workspaceId`, `applicationId`, `externalUserId`, `email`, `displayName`, `status`, `metadata`, `lastSeenAt` — compound unique index `{ applicationId: 1, externalUserId: 1 }`)

### Phase 7 — Revenue & Subscriptions (Connected Apps)
16. **`revenueEvents`** (`workspaceId`, `applicationId`, `provider`, `externalEventId` unique per provider for webhook idempotency, `amount`, `currency`, `verificationLevel`: `'app_reported'` | `'provider_confirmed'` | `'estimated'`)

### Phase 8–10 — Notifications, Incidents, Audit & Automation
17. **`notifications`**
18. **`incidents`** (`status`: `'open'` | `'investigating'` | `'identified'` | `'resolved'`)
19. **`auditLogs`** (append-only; indexed on `{ workspaceId: 1, createdAt: -1 }`, `{ actorId: 1 }`)
20. **`integrations`** (encrypted provider tokens/config)
21. **`automationRules`** & **`automationExecutions`**

### Phase 11 — Platform SaaS Billing
22. **`subscriptions`** & **`usageRecords`**
