export type WorkspaceRole = "owner" | "admin" | "member" | "viewer";

export type WorkspacePermission =
  | "workspace:read"
  | "workspace:update"
  | "workspace:delete"
  | "member:read"
  | "member:invite"
  | "member:update_role"
  | "member:remove"
  | "overview:read"
  | "application:read"
  | "application:create"
  | "application:update"
  | "application:archive"
  | "application:delete"
  | "credential:read"
  | "credential:manage"
  | "monitoring:read"
  | "monitoring:manage"
  | "ai:read"
  | "ai:manage"
  | "app_user:read"
  | "app_user:manage"
  | "revenue:read"
  | "revenue:manage"
  | "incident:read"
  | "incident:manage"
  | "security:read"
  | "security:manage"
  | "integration:read"
  | "integration:manage"
  | "automation:read"
  | "automation:manage"
  | "billing:read"
  | "billing:manage";

export const WORKSPACE_ROLE_PERMISSIONS: Record<WorkspaceRole, readonly WorkspacePermission[]> = {
  owner: [
    "workspace:read",
    "workspace:update",
    "workspace:delete",
    "member:read",
    "member:invite",
    "member:update_role",
    "member:remove",
    "overview:read",
    "application:read",
    "application:create",
    "application:update",
    "application:archive",
    "application:delete",
    "credential:read",
    "credential:manage",
    "monitoring:read",
    "monitoring:manage",
    "ai:read",
    "ai:manage",
    "app_user:read",
    "app_user:manage",
    "revenue:read",
    "revenue:manage",
    "incident:read",
    "incident:manage",
    "security:read",
    "security:manage",
    "integration:read",
    "integration:manage",
    "automation:read",
    "automation:manage",
    "billing:read",
    "billing:manage",
  ],
  admin: [
    "workspace:read",
    "workspace:update",
    "member:read",
    "member:invite",
    "member:update_role",
    "member:remove",
    "overview:read",
    "application:read",
    "application:create",
    "application:update",
    "application:archive",
    "application:delete",
    "credential:read",
    "credential:manage",
    "monitoring:read",
    "monitoring:manage",
    "ai:read",
    "ai:manage",
    "app_user:read",
    "app_user:manage",
    "revenue:read",
    "revenue:manage",
    "incident:read",
    "incident:manage",
    "security:read",
    "security:manage",
    "integration:read",
    "integration:manage",
    "automation:read",
    "automation:manage",
    "billing:read",
    "billing:manage",
  ],
  member: [
    "workspace:read",
    "member:read",
    "overview:read",
    "application:read",
    "application:create",
    "application:update",
    "credential:read",
    "monitoring:read",
    "ai:read",
    "app_user:read",
    "revenue:read",
    "incident:read",
    "incident:manage",
    "integration:read",
    "automation:read",
    "billing:read",
  ],
  viewer: [
    "workspace:read",
    "member:read",
    "overview:read",
    "application:read",
    "monitoring:read",
    "ai:read",
    "app_user:read",
    "revenue:read",
    "incident:read",
    "integration:read",
    "automation:read",
    "billing:read",
  ],
};

export function hasWorkspacePermission(
  role: WorkspaceRole,
  permission: WorkspacePermission
): boolean {
  return WORKSPACE_ROLE_PERMISSIONS[role].includes(permission);
}
