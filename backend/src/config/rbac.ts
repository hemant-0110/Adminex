export type WorkspaceRole = "owner" | "admin" | "member" | "viewer";

export type WorkspacePermission =
  | "workspace:read"
  | "workspace:update"
  | "workspace:delete"
  | "member:read"
  | "member:invite"
  | "member:update_role"
  | "member:remove"
  | "overview:read";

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
  ],
  admin: [
    "workspace:read",
    "workspace:update",
    "member:read",
    "member:invite",
    "member:update_role",
    "member:remove",
    "overview:read",
  ],
  member: ["workspace:read", "member:read", "overview:read"],
  viewer: ["workspace:read", "member:read", "overview:read"],
};

export function hasWorkspacePermission(
  role: WorkspaceRole,
  permission: WorkspacePermission
): boolean {
  return WORKSPACE_ROLE_PERMISSIONS[role].includes(permission);
}
