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

### Phase 3 — Telemetry & SDK Ingestion Collections
10. **`applicationHealthChecks`**
    - `_id`, `workspaceId` (indexed), `applicationId` (indexed), `environmentId` (indexed), `environment`, `source` (`sdk` | `probe`), `status` (`healthy` | `degraded` | `unhealthy`), `latencyMs`, `uptimeSeconds`, `version`, `checks`, `recordedAt`.
    - Compound index `{ applicationId: 1, environmentId: 1, recordedAt: -1 }`; 30-day TTL index on `recordedAt`.
11. **`applicationEvents`**
    - `_id`, `workspaceId` (indexed), `applicationId` (indexed), `environmentId` (indexed), `environment`, `name`, `externalUserId`, `properties` (scrubbed), `recordedAt`.
    - Compound index `{ applicationId: 1, recordedAt: -1 }`; 30-day TTL index on `recordedAt`.
12. **`errorEvents`**
    - `_id`, `workspaceId` (indexed), `applicationId` (indexed), `environmentId` (indexed), `environment`, `fingerprintHash`, `name`, `message`, `category`, `severity`, `stack`, `context` (scrubbed), `occurrenceCount`, `resolutionStatus`, `firstSeenAt`, `lastSeenAt`.
    - Grouping index `{ applicationId: 1, environmentId: 1, fingerprintHash: 1, resolutionStatus: 1 }`.
13. **`apiMetrics`**
    - `_id`, `workspaceId` (indexed), `applicationId` (indexed), `environmentId` (indexed), `environment`, `endpoint`, `method`, `statusCode`, `durationMs`, `recordedAt`.
    - Compound index `{ applicationId: 1, recordedAt: -1 }`; 30-day TTL index on `recordedAt`.

### Phase 4 — Monitoring, Probe State & Alerting Collections
14. **`applicationEnvironments` (Extended)**
    - Added probe tracking fields: `healthStatus` (`unknown` | `healthy` | `degraded` | `unhealthy`), `consecutiveFailures`, `lastCheckedAt`, `lastSuccessAt`, `lastStatusCode`, `lastLatencyMs`, `lastError`.
15. **`alertRules`**
    - `_id`, `workspaceId` (indexed), `applicationId`, `environment`, `name`, `metric` (`downtime` | `error_rate` | `high_latency` | `traffic_spike`), `threshold`, `windowMinutes`, `enabled`, `lastTriggeredAt`, `createdBy`, `createdAt`, `updatedAt`.
16. **`alertEvents`**
    - `_id`, `workspaceId` (indexed), `ruleId` (indexed), `applicationId` (indexed), `environment`, `metric`, `state` (`triggered` | `resolved`), `observedValue`, `threshold`, `message`, `recordedAt` (30-day TTL index).

### Phase 5 — AI & API Cost Intelligence Collections
17. **`aiUsageRecords`**
    - `_id`, `workspaceId` (indexed), `applicationId` (indexed), `environmentId`, `environment`, `provider` (`openai` | `google` | `anthropic` | `groq` | `other`), `modelName`, `requestCount`, `inputTokens`, `outputTokens`, `totalTokens`, `estimatedCostUsd`, `costSource` (`estimated` | `provider_verified` | `app_reported`), `pricingKnown`, `status`, `latencyMs`, `recordedAt` (90-day TTL index).
18. **`aiBudgets`**
    - `_id`, `workspaceId` (indexed), `name`, `scope` (`workspace` | `application` | `provider`), `applicationId`, `provider`, `monthlyLimitUsd`, `warningThresholdPct`, `enabled`, `createdBy`, `createdAt`, `updatedAt`.

### Phase 6 — Centralized External User Management Collections
19. **`externalAppUsers`** (strictly separate from Adminex platform `users`)
    - `_id`, `workspaceId` (indexed), `applicationId` (indexed), `environment`, `externalUserId`, `displayName`, `email`, `status` (`active` | `suspended` | `pending` | `disabled`), `metadata` (scrubbed), `registeredAt`, `lastActivityAt`, `sessionsRevokedAt`, `createdAt`, `updatedAt`.
    - Compound unique index `{ applicationId: 1, externalUserId: 1 }`; query index `{ workspaceId: 1, status: 1, lastActivityAt: -1 }`.
20. **`externalUserActions`**
    - `_id`, `workspaceId` (indexed), `applicationId` (indexed), `externalAppUserId` (indexed), `externalUserId`, `actorId`, `actorName`, `action` (`suspend` | `reactivate` | `revoke_sessions`), `reason`, `webhookStatus`, `createdAt`.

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
