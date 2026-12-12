import type {
  ExternalAppUserDetailData,
  ExternalAppUsersListData,
  ExternalUserStatus,
} from "../types/api";
import { apiGet, apiPost } from "./apiClient";

export async function fetchExternalAppUsers(
  workspaceId: string,
  filters: {
    applicationId?: string;
    status?: ExternalUserStatus;
    search?: string;
    page?: number;
    limit?: number;
  }
): Promise<ExternalAppUsersListData> {
  const params = new URLSearchParams();
  if (filters.applicationId) params.set("applicationId", filters.applicationId);
  if (filters.status) params.set("status", filters.status);
  if (filters.search?.trim()) params.set("search", filters.search.trim());
  if (filters.page) params.set("page", String(filters.page));
  if (filters.limit) params.set("limit", String(filters.limit));

  const { payload } = await apiGet<ExternalAppUsersListData>(
    `/workspaces/${workspaceId}/app-users?${params.toString()}`
  );
  return payload.data;
}

export async function fetchExternalAppUserDetail(
  workspaceId: string,
  appUserId: string
): Promise<ExternalAppUserDetailData> {
  const { payload } = await apiGet<ExternalAppUserDetailData>(
    `/workspaces/${workspaceId}/app-users/${appUserId}`
  );
  return payload.data;
}

export async function suspendExternalAppUser(
  workspaceId: string,
  appUserId: string,
  reason?: string
): Promise<void> {
  await apiPost(`/workspaces/${workspaceId}/app-users/${appUserId}/suspend`, { reason });
}

export async function reactivateExternalAppUser(
  workspaceId: string,
  appUserId: string,
  reason?: string
): Promise<void> {
  await apiPost(`/workspaces/${workspaceId}/app-users/${appUserId}/reactivate`, { reason });
}

export async function revokeExternalAppUserSessions(
  workspaceId: string,
  appUserId: string,
  reason?: string
): Promise<void> {
  await apiPost(`/workspaces/${workspaceId}/app-users/${appUserId}/revoke-sessions`, { reason });
}
