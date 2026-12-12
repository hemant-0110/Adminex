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
  application: Omit<ApplicationSummary, "environments" | "activeCredentialCount">;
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
