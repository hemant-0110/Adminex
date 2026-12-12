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
    healthyApplicationsCount: number;
    activeIncidentsCount: number;
    unreadNotificationsCount: number;
  };
  moduleAvailability: Record<string, { enabled: boolean; phase: number }>;
  recentActivity: WorkspaceActivityItem[];
}
