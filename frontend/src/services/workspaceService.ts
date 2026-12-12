import type {
  EmailDeliveryInfo,
  WorkspaceInvitationInfo,
  WorkspaceMemberInfo,
  WorkspaceOverviewData,
  WorkspaceRole,
  WorkspaceSummary,
  WorkspaceType,
} from "../types/api";
import { apiDelete, apiGet, apiPatch, apiPost } from "./apiClient";

export async function fetchWorkspaces(): Promise<WorkspaceSummary[]> {
  const { payload } = await apiGet<{ workspaces: WorkspaceSummary[] }>("/workspaces");
  return payload.data.workspaces;
}

export async function createWorkspace(input: {
  name: string;
  type: WorkspaceType;
}): Promise<WorkspaceSummary> {
  const { payload } = await apiPost<{ workspace: WorkspaceSummary }>("/workspaces", input);
  return payload.data.workspace;
}

export async function updateWorkspace(
  workspaceId: string,
  input: { name?: string; type?: WorkspaceType }
): Promise<WorkspaceSummary> {
  const { payload } = await apiPatch<{ workspace: WorkspaceSummary }>(
    `/workspaces/${workspaceId}`,
    input
  );
  return payload.data.workspace;
}

export async function deleteWorkspace(workspaceId: string): Promise<void> {
  await apiDelete(`/workspaces/${workspaceId}`);
}

export async function fetchWorkspaceOverview(
  workspaceId: string
): Promise<WorkspaceOverviewData> {
  const { payload } = await apiGet<WorkspaceOverviewData>(
    `/workspaces/${workspaceId}/overview`
  );
  return payload.data;
}

export async function fetchWorkspaceMembers(
  workspaceId: string
): Promise<WorkspaceMemberInfo[]> {
  const { payload } = await apiGet<{ members: WorkspaceMemberInfo[] }>(
    `/workspaces/${workspaceId}/members`
  );
  return payload.data.members;
}

export async function updateWorkspaceMemberRole(
  workspaceId: string,
  memberId: string,
  role: WorkspaceRole
): Promise<void> {
  await apiPatch(`/workspaces/${workspaceId}/members/${memberId}`, { role });
}

export async function removeWorkspaceMember(
  workspaceId: string,
  memberId: string
): Promise<void> {
  await apiDelete(`/workspaces/${workspaceId}/members/${memberId}`);
}

export async function fetchWorkspaceInvitations(
  workspaceId: string
): Promise<WorkspaceInvitationInfo[]> {
  const { payload } = await apiGet<{ invitations: WorkspaceInvitationInfo[] }>(
    `/workspaces/${workspaceId}/invitations`
  );
  return payload.data.invitations;
}

export async function inviteWorkspaceMember(
  workspaceId: string,
  input: { email: string; role: Exclude<WorkspaceRole, "owner"> }
): Promise<{ invitation: WorkspaceInvitationInfo; emailDelivery: EmailDeliveryInfo }> {
  const { payload } = await apiPost<{
    invitation: WorkspaceInvitationInfo;
    emailDelivery: EmailDeliveryInfo;
  }>(`/workspaces/${workspaceId}/invitations`, input);
  return payload.data;
}

export async function revokeWorkspaceInvitation(
  workspaceId: string,
  invitationId: string
): Promise<void> {
  await apiDelete(`/workspaces/${workspaceId}/invitations/${invitationId}`);
}

export async function acceptWorkspaceInvitation(
  token: string
): Promise<{ workspaceId: string; workspaceName: string; role: WorkspaceRole }> {
  const { payload } = await apiPost<{
    workspaceId: string;
    workspaceName: string;
    role: WorkspaceRole;
  }>("/workspaces/invitations/accept", { token });
  return payload.data;
}
