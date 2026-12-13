export interface ApiMeta {
  requestId: string;
  timestamp: string;
}

export interface ApiSuccessResponse<T> {
  success: true;
  data: T;
  meta: ApiMeta;
}

export interface ApiErrorResponse {
  success: false;
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
  meta: ApiMeta;
}

export type DatabaseHealthStatus =
  | "connected"
  | "connecting"
  | "disconnected"
  | "not_configured"
  | "error";

export interface SystemHealthData {
  service: string;
  status: "ok" | "degraded";
  version: string;
  environment: string;
  uptimeSeconds: number;
  database: {
    status: DatabaseHealthStatus;
    requiredInCurrentPhase: boolean;
    inMemory?: boolean;
    lastError: string | null;
  };
}

export interface PlatformMetaData {
  product: string;
  tagline: string;
  currentPhase: {
    number: number;
    name: string;
    status: string;
  };
  capabilities: Record<string, boolean>;
}

export type WorkspaceRole = "owner" | "admin" | "member" | "viewer";
export type WorkspaceType = "personal" | "organization";
export type UserStatus = "pending_verification" | "active" | "suspended";

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  avatarUrl: string | null;
  status: UserStatus;
  emailVerifiedAt: string | null;
  lastLoginAt: string | null;
  createdAt: string;
}

export interface WorkspaceSummary {
  id: string;
  name: string;
  slug: string;
  type: WorkspaceType;
  planTier: string;
  role: WorkspaceRole;
  permissions: string[];
  ownerId: string;
  createdAt: string;
}

export interface EmailDeliveryInfo {
  delivered: boolean;
  mode: "resend" | "console_preview";
}

export interface AuthContextData {
  user: UserProfile;
  workspaces: WorkspaceSummary[];
  emailDelivery?: EmailDeliveryInfo;
}

export interface SessionInfo {
  id: string;
  userAgent: string;
  ipAddress: string;
  lastUsedAt: string;
  expiresAt: string;
  createdAt: string;
  isCurrent: boolean;
}

export interface WorkspaceMemberInfo {
  id: string;
  userId: string;
  name: string;
  email: string;
  avatarUrl: string | null;
  accountStatus: UserStatus;
  lastLoginAt: string | null;
  role: WorkspaceRole;
  joinedAt: string;
}

export interface WorkspaceInvitationInfo {
  id: string;
  email: string;
  role: Exclude<WorkspaceRole, "owner">;
  expiresAt: string;
  createdAt: string;
}

export interface WorkspaceActivityItem {
  id: string;
  actorName: string;
  action: string;
  summary: string;
  createdAt: string;
}

export interface WorkspaceOverviewData {
  workspace: {
    id: string;
    name: string;
    slug: string;
    type: WorkspaceType;
    planTier: string;
    createdAt: string;
  };
  stats: {
    memberCount: number;
    pendingInvitationsCount: number;
    roleBreakdown: Record<WorkspaceRole, number>;
    connectedApplicationsCount: number;
    archivedApplicationsCount?: number;
    sdkConnectedApplicationsCount?: number;
    healthyApplicationsCount: number;
    activeIncidentsCount: number;
    unreadNotificationsCount: number;
  };
  moduleAvailability: Record<string, { enabled: boolean; phase: number }>;
  recentActivity: WorkspaceActivityItem[];
}

export type ApplicationType =
  | "web"
  | "backend_api"
  | "mobile_backend"
  | "saas"
  | "internal_tool"
  | "other";

export type ApplicationStatus = "active" | "archived";
export type EnvironmentName = "development" | "staging" | "production";
export type CredentialStatus = "active" | "revoked";

export interface ApplicationSummary {
  id: string;
  publicAppId: string;
  name: string;
  slug: string;
  description: string;
  logoUrl: string | null;
  appUrl: string | null;
  type: ApplicationType;
  techStack: string[];
  version: string;
  status: ApplicationStatus;
  telemetryState: "connected" | "awaiting_sdk";
  owner: {
    id: string;
    name: string;
    email: string;
  };
  environments: Array<{ id: string; name: EnvironmentName }>;
  activeCredentialCount: number;
  lastActivityAt: string | null;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ApplicationEnvironmentInfo {
  id: string;
  name: EnvironmentName;
  healthCheckUrl: string | null;
  healthCheckIntervalSec: number;
  allowedOrigins: string[];
  createdAt: string;
  updatedAt: string;
}

export interface ApplicationCredentialMetadata {
  id: string;
  environmentId: string;
  label: string;
  publicKey: string;
  maskedSecret: string;
  keyPrefix: string;
  lastFour: string;
  status: CredentialStatus;
  lastUsedAt: string | null;
  revokedAt: string | null;
  createdAt: string;
}

export interface InitialCredentialPayload {
  environmentId: string;
  environmentName: EnvironmentName;
  credentialId: string;
  label: string;
  publicKey: string;
  secretKey: string;
  maskedSecret: string;
}

export interface CreateApplicationResult {
  application: {
    id: string;
    publicAppId: string;
    name: string;
    slug: string;
    description: string;
    logoUrl: string | null;
    appUrl: string | null;
    type: ApplicationType;
    techStack: string[];
    version: string;
    status: ApplicationStatus;
    telemetryState: "awaiting_sdk";
    createdAt: string;
  };
  environments: ApplicationEnvironmentInfo[];
  initialCredentials: InitialCredentialPayload[];
}

export interface ApplicationDetailData {
  application: Omit<ApplicationSummary, "environments" | "activeCredentialCount"> & {
    managementIntegration?: {
      configured: boolean;
      webhookUrl: string | null;
    };
  };
  environments: ApplicationEnvironmentInfo[];
  credentials: ApplicationCredentialMetadata[];
  monitoringSummary: {
    sdkConnected: boolean;
    recentErrorsCount: number;
    apiRequests24h: number;
    availableInPhase: number;
  };
}

export interface ApplicationTelemetryData {
  sdkConnected: boolean;
  lastActivityAt: string | null;
  latestHealth: {
    id: string;
    environment: EnvironmentName;
    status: "healthy" | "degraded" | "unhealthy";
    latencyMs: number | null;
    uptimeSeconds: number | null;
    version: string | null;
    checks: Record<string, unknown>;
    recordedAt: string;
  } | null;
  recentHealthChecks: Array<{
    id: string;
    environment: EnvironmentName;
    status: "healthy" | "degraded" | "unhealthy";
    latencyMs: number | null;
    recordedAt: string;
  }>;
  summary24h: {
    eventsCount: number;
    apiRequestsCount: number;
    serverErrorResponsesCount: number;
    avgLatencyMs: number | null;
    p95LatencyMs: number | null;
    openErrorGroupsCount: number;
  };
  recentEvents: Array<{
    id: string;
    environment: EnvironmentName;
    name: string;
    externalUserId: string | null;
    properties: Record<string, unknown>;
    recordedAt: string;
  }>;
  recentErrors: Array<{
    id: string;
    environment: EnvironmentName;
    name: string;
    message: string;
    category: string;
    severity: "low" | "medium" | "high" | "critical";
    occurrenceCount: number;
    resolutionStatus: "open" | "acknowledged" | "resolved";
    stack: string | null;
    firstSeenAt: string;
    lastSeenAt: string;
  }>;
  recentMetrics: Array<{
    id: string;
    environment: EnvironmentName;
    endpoint: string;
    method: string;
    statusCode: number;
    durationMs: number;
    recordedAt: string;
  }>;
}

export type MonitoringTimeRange = "1h" | "24h" | "7d";
export type AlertRuleMetric = "downtime" | "error_rate" | "high_latency" | "traffic_spike";
export type ErrorResolutionStatus = "open" | "acknowledged" | "resolved";

export interface MonitoringOverviewData {
  range: MonitoringTimeRange;
  applications: Array<{ id: string; name: string; publicAppId: string }>;
  summary: {
    totalRequests: number;
    clientErrorRequests4xx: number;
    errorRequests5xx: number;
    errorRatePct: number;
    slowRequestsCount: number;
    avgLatencyMs: number | null;
    p95LatencyMs: number | null;
    p99LatencyMs: number | null;
    uptimePct: number | null;
    totalHealthChecks: number;
    openErrorGroupsCount: number;
    activeAlertRulesCount: number;
    recentAlertTriggersCount: number;
  };
  timeSeries: Array<{
    label: string;
    requests: number;
    errors: number;
    errorRatePct: number;
    avgLatencyMs: number;
    p95LatencyMs: number;
  }>;
  endpoints: Array<{
    method: string;
    endpoint: string;
    requests: number;
    errors: number;
    errorRatePct: number;
    avgLatencyMs: number;
    p95LatencyMs: number;
  }>;
  environmentsHealth: Array<{
    environmentId: string;
    applicationId: string;
    applicationName: string;
    environment: EnvironmentName;
    healthCheckUrl: string | null;
    healthCheckIntervalSec: number;
    healthStatus: "unknown" | "healthy" | "degraded" | "unhealthy";
    consecutiveFailures: number;
    lastCheckedAt: string | null;
    lastSuccessAt: string | null;
    lastStatusCode: number | null;
    lastLatencyMs: number | null;
    lastError: string | null;
  }>;
  recentHealthChecks: Array<{
    id: string;
    applicationId: string;
    applicationName: string;
    environment: EnvironmentName;
    source: "sdk" | "probe";
    status: "healthy" | "degraded" | "unhealthy";
    latencyMs: number | null;
    recordedAt: string;
  }>;
  errors: Array<{
    id: string;
    applicationId: string;
    applicationName: string;
    environment: EnvironmentName;
    name: string;
    message: string;
    category: string;
    severity: "low" | "medium" | "high" | "critical";
    stack: string | null;
    occurrenceCount: number;
    resolutionStatus: ErrorResolutionStatus;
    firstSeenAt: string;
    lastSeenAt: string;
  }>;
  alertRules: Array<{
    id: string;
    applicationId: string | null;
    applicationName: string;
    environment: EnvironmentName | "all";
    name: string;
    metric: AlertRuleMetric;
    threshold: number;
    windowMinutes: number;
    enabled: boolean;
    lastTriggeredAt: string | null;
    createdAt: string;
  }>;
  recentAlertEvents: Array<{
    id: string;
    ruleId: string;
    applicationId: string;
    applicationName: string;
    environment: EnvironmentName;
    metric: AlertRuleMetric;
    state: "triggered" | "resolved";
    observedValue: number;
    threshold: number;
    message: string;
    recordedAt: string;
  }>;
}

export type AiProviderName = "openai" | "google" | "anthropic" | "groq" | "other";
export type AiAnalyticsRange = "7d" | "30d" | "90d";
export type AiBudgetScope = "workspace" | "application" | "provider";

export interface AiAnalyticsData {
  range: AiAnalyticsRange;
  applications: Array<{ id: string; name: string }>;
  summary: {
    totalRequests: number;
    totalInputTokens: number;
    totalOutputTokens: number;
    totalTokens: number;
    totalCostUsd: number;
    estimatedCostUsd: number;
    appReportedCostUsd: number;
    providerVerifiedCostUsd: number;
    avgLatencyMs: number | null;
    budgetsInWarningOrExceeded: number;
  };
  byApplication: Array<{
    applicationId: string;
    applicationName: string;
    requests: number;
    inputTokens: number;
    outputTokens: number;
    totalTokens: number;
    estimatedCostUsd: number;
    verifiedCostUsd: number;
    totalCostUsd: number;
  }>;
  byProvider: Array<{
    provider: AiProviderName;
    requests: number;
    totalTokens: number;
    estimatedCostUsd: number;
    verifiedCostUsd: number;
    totalCostUsd: number;
  }>;
  byModel: Array<{
    provider: AiProviderName;
    model: string;
    requests: number;
    totalTokens: number;
    costUsd: number;
    avgLatencyMs: number | null;
  }>;
  dailyTrend: Array<{
    date: string;
    requests: number;
    totalTokens: number;
    costUsd: number;
  }>;
  budgets: Array<{
    id: string;
    name: string;
    scope: AiBudgetScope;
    applicationId: string | null;
    applicationName: string | null;
    provider: AiProviderName | null;
    monthlyLimitUsd: number;
    warningThresholdPct: number;
    enabled: boolean;
    mtdSpendUsd: number;
    pctUsed: number;
    status: "ok" | "warning" | "exceeded";
  }>;
}

export interface AiAssistantReply {
  answer: string;
  dataWindow: string;
  actionBlocked: boolean;
  providerMode: "grounded_deterministic";
  citations: Array<{ label: string; value: string }>;
}

export type ExternalUserStatus = "active" | "suspended" | "pending" | "disabled";

export interface ExternalAppUserInfo {
  id: string;
  applicationId: string;
  applicationName: string;
  publicAppId: string;
  managementConfigured: boolean;
  environment: EnvironmentName;
  externalUserId: string;
  displayName: string;
  email: string | null;
  status: ExternalUserStatus;
  registeredAt: string;
  lastActivityAt: string | null;
  sessionsRevokedAt: string | null;
}

export interface ExternalAppUsersListData {
  users: ExternalAppUserInfo[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
  applications: Array<{
    id: string;
    name: string;
    managementConfigured: boolean;
  }>;
}

export interface ExternalAppUserDetailData {
  user: ExternalAppUserInfo & {
    metadata: Record<string, unknown>;
  };
  recentEvents: Array<{
    id: string;
    name: string;
    properties: Record<string, unknown>;
    environment: EnvironmentName;
    recordedAt: string;
  }>;
  adminActions: Array<{
    id: string;
    action: "suspend" | "reactivate" | "revoke_sessions";
    actorName: string;
    reason: string | null;
    webhookStatus: number;
    createdAt: string;
  }>;
}

export type PaymentProviderName = "stripe" | "razorpay";
export type RevenueVerificationLevel = "provider_confirmed" | "app_reported" | "estimated";
export type RevenueRange = "7d" | "30d" | "90d";

export interface RevenueDashboardData {
  range: RevenueRange;
  applications: Array<{ id: string; name: string }>;
  summary: {
    totalRevenueUsd: number;
    providerConfirmedUsd: number;
    appReportedUsd: number;
    estimatedUsd: number;
    refundsUsd: number;
    mrrUsd: number;
    arrUsd: number;
    estimatedLtvUsd: number | null;
    activeSubscriptions: number;
    cancelledSubscriptions: number;
    pastDueSubscriptions: number;
    paymentFailuresCount: number;
  };
  dailyTrend: Array<{
    date: string;
    confirmedUsd: number;
    appReportedUsd: number;
    estimatedUsd: number;
  }>;
  recentEvents: Array<{
    id: string;
    applicationId: string;
    applicationName: string;
    provider: string;
    externalEventId: string;
    eventType: string;
    amountUsd: number;
    currency: string;
    verificationLevel: RevenueVerificationLevel;
    planName: string | null;
    recordedAt: string;
  }>;
  subscriptions: Array<{
    id: string;
    applicationName: string;
    provider: string;
    externalSubscriptionId: string;
    planName: string;
    status: "active" | "cancelled" | "past_due";
    billingInterval: "monthly" | "yearly";
    mrrUsd: number;
    currency: string;
    verificationLevel: RevenueVerificationLevel;
    startedAt: string;
    cancelledAt: string | null;
  }>;
  integrations: Array<{
    id: string;
    applicationId: string;
    applicationName: string;
    provider: PaymentProviderName;
    label: string;
    webhookEndpointId: string;
    webhookPath: string;
    enabled: boolean;
    lastEventAt: string | null;
  }>;
}

export type IncidentStatus = "open" | "investigating" | "identified" | "resolved";
export type IncidentSeverity = "low" | "medium" | "high" | "critical";
export type NotificationSeverity = "info" | "warning" | "critical";
export type IncidentSource = "manual" | "health_probe" | "alert_rule";
export type NotificationCategory =
  | "downtime"
  | "api_error"
  | "high_latency"
  | "ai_budget"
  | "usage_threshold"
  | "security_event"
  | "integration_failure"
  | "incident";
export type NotificationChannelType = "email" | "slack" | "discord" | "webhook";

export interface IncidentNoteItem {
  _id?: string;
  authorId: string;
  authorName: string;
  body: string;
  createdAt: string;
}

export interface IncidentTimelineItem {
  _id?: string;
  actorName: string;
  event: string;
  createdAt: string;
}

export interface IncidentItem {
  id: string;
  applicationId: string | null;
  applicationName: string;
  environment: EnvironmentName | null;
  title: string;
  description: string;
  severity: IncidentSeverity;
  status: IncidentStatus;
  source: IncidentSource;
  assignee: {
    id: string;
    name: string;
    email: string;
  } | null;
  resolutionSummary: string | null;
  notes: IncidentNoteItem[];
  timeline: IncidentTimelineItem[];
  resolvedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface IncidentsDashboardData {
  incidents: IncidentItem[];
  applications: Array<{ id: string; name: string }>;
  members: Array<{ id: string; name: string; email: string }>;
}

export interface NotificationItem {
  id: string;
  applicationId: string | null;
  incidentId: string | null;
  category: NotificationCategory;
  severity: NotificationSeverity;
  title: string;
  message: string;
  isRead: boolean;
  channelsDelivered: string[];
  createdAt: string;
}

export interface NotificationsFeedData {
  unreadCount: number;
  notifications: NotificationItem[];
}

export interface NotificationChannelInfo {
  id: string;
  name: string;
  type: NotificationChannelType;
  target: string;
  minSeverity: NotificationSeverity;
  enabled: boolean;
  lastDispatchedAt: string | null;
  lastError: string | null;
  createdAt: string;
}

export type AuditOutcome = "success" | "failure" | "blocked";
export type AuditSeverity = "info" | "warning" | "critical";

export interface AuditLogEntry {
  id: string;
  workspaceId: string;
  applicationId: string | null;
  applicationName: string | null;
  actorId: string | null;
  actorName: string;
  actorEmail: string;
  action: string;
  resource: string;
  resourceId: string | null;
  outcome: AuditOutcome;
  severity: AuditSeverity;
  summary: string;
  metadata: Record<string, unknown>;
  requestContext: {
    ipAddress: string;
    userAgent: string;
    requestId: string | null;
  };
  createdAt: string;
}

export interface AuditLogsResponse {
  logs: AuditLogEntry[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
  facets: {
    actions: string[];
    resources: string[];
    applications: Array<{ id: string; name: string }>;
  };
}

export interface SecurityOverviewData {
  summary: {
    auditEvents24h: number;
    auditEventsTotal: number;
    blockedOrFailed7d: number;
    suspiciousEvents7d: number;
    activeSessionsCount: number;
    activeCredentialsCount: number;
    staleCredentialsCount: number;
    verifiedMembersCount: number;
    totalMembersCount: number;
  };
  posture: {
    httpOnlyCookies: boolean;
    tlsCookieSecure: boolean;
    rateLimitingEnabled: boolean;
    helmetHeadersEnabled: boolean;
    rbacEnforced: boolean;
    immutableAuditLogs: boolean;
  };
  activeSessions: Array<{
    id: string;
    userId: string;
    userName: string;
    userEmail: string;
    role: WorkspaceRole;
    ipAddress: string;
    userAgent: string;
    lastUsedAt: string;
    expiresAt: string;
    createdAt: string;
    isCurrentSession: boolean;
  }>;
  loginHistory: Array<{
    id: string;
    email: string;
    outcome: "success" | "failed" | "blocked";
    failureReason: string | null;
    ipAddress: string;
    userAgent: string;
    isSuspicious: boolean;
    suspiciousReason: string | null;
    createdAt: string;
  }>;
  credentials: Array<{
    id: string;
    applicationId: string;
    applicationName: string;
    environment: EnvironmentName;
    label: string;
    publicKey: string;
    maskedSecret: string;
    status: CredentialStatus;
    ageDays: number;
    lastUsedAt: string | null;
    revokedAt: string | null;
    createdAt: string;
  }>;
  rbacMatrix: Record<WorkspaceRole, readonly string[]>;
}

export type IntegrationProviderId =
  | "github"
  | "gitlab"
  | "vercel"
  | "aws"
  | "gcp"
  | "mongodb_atlas"
  | "sentry"
  | "slack"
  | "discord"
  | "stripe"
  | "razorpay";

export interface IntegrationCatalogEntry {
  provider: IntegrationProviderId;
  name: string;
  category: "scm" | "cloud" | "database" | "observability" | "messaging" | "payments";
  description: string;
  credentialLabel: string;
  credentialPlaceholder: string;
  configFields: Array<{
    key: string;
    label: string;
    placeholder: string;
    required?: boolean;
  }>;
}

export interface IntegrationRecord {
  id: string;
  provider: IntegrationProviderId;
  name: string;
  status: "connected" | "error";
  credentialHint: string;
  config: Record<string, string>;
  verificationSummary: string;
  lastVerifiedAt: string | null;
  lastError: string | null;
  createdAt: string;
  updatedAt: string;
}

export type AutomationTriggerType =
  | "application.unavailable"
  | "application.recovered"
  | "ai.budget_exceeded"
  | "monitoring.alert_triggered"
  | "security.suspicious_activity";

export type AutomationOperator = "eq" | "neq" | "gte" | "lte" | "contains";

export type AutomationActionType =
  | "create_incident"
  | "notify_admins"
  | "notify_owner"
  | "notify_workspace"
  | "record_event"
  | "dispatch_integration";

export interface AutomationCondition {
  field: string;
  operator: AutomationOperator;
  value: string | number;
}

export interface AutomationAction {
  type: AutomationActionType;
  severity?: "info" | "warning" | "critical" | "low" | "medium" | "high";
  titleTemplate?: string;
  messageTemplate?: string;
  integrationId?: string;
}

export interface AutomationRuleItem {
  id: string;
  name: string;
  description: string;
  triggerType: AutomationTriggerType;
  conditions: AutomationCondition[];
  actions: AutomationAction[];
  enabled: boolean;
  executionCount: number;
  lastExecutedAt: string | null;
  lastStatus: "succeeded" | "partial_failure" | "failed" | null;
  lastError: string | null;
  createdAt: string;
}

export interface AutomationExecutionItem {
  id: string;
  ruleId: string;
  ruleName: string;
  triggerType: AutomationTriggerType;
  triggerPayload: Record<string, unknown>;
  status: "succeeded" | "partial_failure" | "failed";
  actionResults: Array<{
    actionType: AutomationActionType;
    status: "succeeded" | "failed";
    detail: string;
    error: string | null;
  }>;
  durationMs: number;
  executedAt: string;
}

export type PlanTier = "free" | "pro" | "team" | "enterprise";
export type SubscriptionStatus = "active" | "trialing" | "past_due" | "cancelled";
export type BillingCycle = "monthly" | "yearly";

export interface PlanDefinition {
  id: PlanTier;
  name: string;
  tagline: string;
  monthlyPriceUsd: number | null;
  yearlyPriceUsd: number | null;
  trialDays: number;
  limits: {
    applications: number | null;
    members: number | null;
    integrations: number | null;
    automations: number | null;
    monthlyApiEvents: number | null;
    apiRequestsPerMinute: number;
    retentionDays: number;
  };
  features: {
    aiAnalytics: boolean;
    monitoring: boolean;
    webhooks: boolean;
    advancedRbac: boolean;
    auditExport: boolean;
    prioritySupport: boolean;
  };
  highlights: string[];
}

export interface WorkspaceBillingData {
  subscription: {
    id: string;
    planTier: PlanTier;
    effectiveTier: PlanTier;
    status: SubscriptionStatus;
    billingCycle: BillingCycle;
    trialEndsAt: string | null;
    currentPeriodStart: string;
    currentPeriodEnd: string;
    cancelAtPeriodEnd: boolean;
    cancelledAt: string | null;
    billingEmail: string | null;
    history: Array<{
      action: string;
      fromPlan: PlanTier | null;
      toPlan: PlanTier;
      note: string;
      actorName: string;
      createdAt: string;
    }>;
  };
  currentPlan: PlanDefinition;
  availablePlans: PlanDefinition[];
  usage: {
    periodKey: string;
    applications: { current: number; limit: number | null };
    members: { current: number; limit: number | null };
    integrations: { current: number; limit: number | null };
    automations: { current: number; limit: number | null };
    monthlyApiEvents: { current: number; limit: number | null };
    monthlyEventsCount: number;
    apiCallsCount: number;
    apiRequestsPerMinute: number;
    retentionDays: number;
  };
  usageHistory: Array<{
    periodKey: string;
    applicationsCount: number;
    membersCount: number;
    integrationsCount: number;
    automationsCount: number;
    monthlyEventsCount: number;
    apiCallsCount?: number;
  }>;
  billingPortal: {
    provider: string;
    selfServeManageable: boolean;
  };
}




