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

### Phase 7 — Revenue & Subscriptions Collections
21. **`paymentIntegrations`**
    - `_id`, `workspaceId` (indexed), `applicationId` (indexed), `provider` (`stripe` | `razorpay`), `label`, `webhookEndpointId` (unique), `webhookSecret` (`select: false`), `enabled`, `lastEventAt`, `createdBy`, `createdAt`, `updatedAt`.
22. **`revenueEvents`**
    - `_id`, `workspaceId` (indexed), `applicationId` (indexed), `provider` (`stripe` | `razorpay` | `app_sdk` | `manual`), `externalEventId`, `eventType`, `amountCents`, `currency`, `verificationLevel` (`provider_confirmed` | `app_reported` | `estimated`), `externalCustomerId`, `externalSubscriptionId`, `planName`, `billingInterval`, `recordedAt`.
    - Compound unique index `{ provider: 1, externalEventId: 1 }` for webhook idempotency.
23. **`appSubscriptions`**
    - `_id`, `workspaceId` (indexed), `applicationId` (indexed), `provider`, `externalSubscriptionId`, `externalCustomerId`, `planName`, `status` (`active` | `cancelled` | `past_due`), `billingInterval` (`monthly` | `yearly`), `amountCents`, `mrrCents`, `currency`, `verificationLevel`, `startedAt`, `cancelledAt`.
    - Compound unique index `{ applicationId: 1, externalSubscriptionId: 1 }`.

### Phase 8 — Notifications & Incident Management Collections
24. **`notifications`**
    - `_id`, `workspaceId` (indexed), `applicationId` (indexed), `incidentId`, `category` (`downtime` | `api_error` | `high_latency` | `ai_budget` | `usage_threshold` | `security_event` | `integration_failure` | `incident`), `severity` (`info` | `warning` | `critical`), `title`, `message`, `readByUserIds`, `channelsDelivered`, `createdAt` (60-day TTL index).
25. **`notificationChannels`**
    - `_id`, `workspaceId` (indexed), `name`, `type` (`email` | `slack` | `discord` | `webhook`), `target`, `minSeverity` (`info` | `warning` | `critical`), `enabled`, `lastDispatchedAt`, `lastError`, `createdBy`, `createdAt`, `updatedAt`.
26. **`incidents`**
    - `_id`, `workspaceId` (indexed), `applicationId` (indexed), `environment`, `title`, `description`, `severity` (`low` | `medium` | `high` | `critical`), `status` (`open` | `investigating` | `identified` | `resolved`), `source` (`manual` | `health_probe` | `alert_rule`), `assigneeId`, `resolutionSummary`, `notes` (`authorId`, `authorName`, `body`, `createdAt`), `timeline` (`actorName`, `event`, `createdAt`), `createdBy`, `resolvedAt`, `createdAt`, `updatedAt`.

### Phase 9 — Security & Audit Management Collections
27. **`auditLogs`** *(append-only; pre-hooks reject update/delete/replace operations)*
    - `_id`, `workspaceId` (indexed), `applicationId` (indexed), `actorId` (indexed), `actorEmail`, `actorName`, `action` (indexed), `resource` (indexed), `resourceId`, `outcome` (`success` | `failure` | `blocked`), `severity` (`info` | `warning` | `critical`), `summary`, `metadata` (scrubbed), `requestContext` (`ipAddress`, `userAgent`, `requestId`), `createdAt`.
    - Indexes: `{ workspaceId: 1, createdAt: -1 }`, `{ workspaceId: 1, action: 1, createdAt: -1 }`, `{ workspaceId: 1, resource: 1, createdAt: -1 }`, `{ workspaceId: 1, severity: 1, createdAt: -1 }`.
28. **`loginEvents`**
    - `_id`, `userId` (indexed), `email` (indexed), `outcome` (`success` | `failed` | `blocked`), `failureReason`, `ipAddress`, `userAgent`, `requestId`, `isSuspicious` (indexed), `suspiciousReason`, `createdAt` (90-day TTL index).

### Phase 10 — Integrations & Automation Collections
29. **`integrations`**
    - `_id`, `workspaceId` (indexed), `provider` (`github` | `gitlab` | `vercel` | `aws` | `gcp` | `mongodb_atlas` | `sentry` | `slack` | `discord` | `stripe` | `razorpay`), `name`, `status` (`connected` | `error`), `encryptedCredentials` (AES-256-GCM, `select: false`), `credentialHint`, `config`, `verificationSummary`, `lastVerifiedAt`, `lastError`, `connectedBy`, `createdAt`, `updatedAt`.
30. **`automationRules`**
    - `_id`, `workspaceId` (indexed), `name`, `description`, `triggerType` (`application.unavailable` | `application.recovered` | `ai.budget_exceeded` | `monitoring.alert_triggered` | `security.suspicious_activity`), `conditions` (`[{ field, operator, value }]`), `actions` (`[{ type, severity, titleTemplate, messageTemplate, integrationId }]`), `enabled`, `executionCount`, `lastExecutedAt`, `lastStatus`, `lastError`, `createdBy`, `createdAt`, `updatedAt`.
31. **`automationExecutions`**
    - `_id`, `workspaceId` (indexed), `ruleId` (indexed), `ruleName`, `triggerType`, `triggerPayload`, `status` (`succeeded` | `partial_failure` | `failed`), `actionResults` (`[{ actionType, status, detail, error }]`), `durationMs`, `executedAt` (60-day TTL index).

### Phase 11 — Platform SaaS Billing Collections
32. **`subscriptions`**
    - `_id`, `workspaceId` (unique), `planTier` (`free` | `pro` | `team` | `enterprise`), `status` (`active` | `trialing` | `past_due` | `cancelled`), `billingCycle` (`monthly` | `yearly`), `trialEndsAt`, `currentPeriodStart`, `currentPeriodEnd`, `cancelAtPeriodEnd`, `cancelledAt`, `billingEmail`, `history` (`[{ action, fromPlan, toPlan, note, actorName, createdAt }]`), `createdAt`, `updatedAt`.
33. **`usageRecords`**
    - `_id`, `workspaceId`, `periodKey` (`YYYY-MM`), `applicationsCount`, `membersCount`, `integrationsCount`, `automationsCount`, `monthlyEventsCount`, `syncedAt`, `createdAt`, `updatedAt`.
    - Compound unique index `{ workspaceId: 1, periodKey: 1 }`.
