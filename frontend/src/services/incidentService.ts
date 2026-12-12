import type {
  EnvironmentName,
  IncidentSeverity,
  IncidentStatus,
  IncidentsDashboardData,
  NotificationChannelInfo,
  NotificationChannelType,
  NotificationSeverity,
  NotificationsFeedData,
} from "../types/api";
import { apiDelete, apiGet, apiPatch, apiPost } from "./apiClient";

export async function fetchIncidents(
  workspaceId: string,
  filters?: {
    status?: IncidentStatus | "";
    severity?: IncidentSeverity | "";
    applicationId?: string;
  }
): Promise<IncidentsDashboardData> {
  const params = new URLSearchParams();
  if (filters?.status) params.set("status", filters.status);
  if (filters?.severity) params.set("severity", filters.severity);
  if (filters?.applicationId) params.set("applicationId", filters.applicationId);
  const qs = params.toString();
  const { payload } = await apiGet<IncidentsDashboardData>(
    `/workspaces/${workspaceId}/incidents${qs ? `?${qs}` : ""}`
  );
  return payload.data;
}

export async function createIncident(
  workspaceId: string,
  input: {
    title: string;
    description?: string;
    severity: IncidentSeverity;
    applicationId?: string;
    environment?: EnvironmentName;
    assigneeId?: string;
  }
): Promise<{ incident: { id: string; title: string; status: IncidentStatus; severity: IncidentSeverity } }> {
  const { payload } = await apiPost<{
    incident: { id: string; title: string; status: IncidentStatus; severity: IncidentSeverity };
  }>(`/workspaces/${workspaceId}/incidents`, input);
  return payload.data;
}

export async function updateIncident(
  workspaceId: string,
  incidentId: string,
  input: {
    status?: IncidentStatus;
    severity?: IncidentSeverity;
    assigneeId?: string | null;
    resolutionSummary?: string;
  }
): Promise<{
  incident: { id: string; status: IncidentStatus; severity: IncidentSeverity; resolvedAt: string | null };
}> {
  const { payload } = await apiPatch<{
    incident: { id: string; status: IncidentStatus; severity: IncidentSeverity; resolvedAt: string | null };
  }>(`/workspaces/${workspaceId}/incidents/${incidentId}`, input);
  return payload.data;
}

export async function addIncidentNote(
  workspaceId: string,
  incidentId: string,
  body: string
): Promise<{ notesCount: number }> {
  const { payload } = await apiPost<{ notesCount: number }>(
    `/workspaces/${workspaceId}/incidents/${incidentId}/notes`,
    { body }
  );
  return payload.data;
}

export async function fetchNotifications(
  workspaceId: string,
  unreadOnly = false
): Promise<NotificationsFeedData> {
  const { payload } = await apiGet<NotificationsFeedData>(
    `/workspaces/${workspaceId}/notifications${unreadOnly ? "?unreadOnly=true" : ""}`
  );
  return payload.data;
}

export async function markNotificationRead(
  workspaceId: string,
  notificationId: string
): Promise<{ read: boolean }> {
  const { payload } = await apiPost<{ read: boolean }>(
    `/workspaces/${workspaceId}/notifications/${notificationId}/read`
  );
  return payload.data;
}

export async function markAllNotificationsRead(
  workspaceId: string
): Promise<{ updatedCount: number }> {
  const { payload } = await apiPost<{ updatedCount: number }>(
    `/workspaces/${workspaceId}/notifications/read-all`
  );
  return payload.data;
}

export async function fetchNotificationChannels(
  workspaceId: string
): Promise<{ channels: NotificationChannelInfo[] }> {
  const { payload } = await apiGet<{ channels: NotificationChannelInfo[] }>(
    `/workspaces/${workspaceId}/notifications/channels`
  );
  return payload.data;
}

export async function createNotificationChannel(
  workspaceId: string,
  input: {
    name: string;
    type: NotificationChannelType;
    target: string;
    minSeverity: NotificationSeverity;
  }
): Promise<{ channel: NotificationChannelInfo }> {
  const { payload } = await apiPost<{ channel: NotificationChannelInfo }>(
    `/workspaces/${workspaceId}/notifications/channels`,
    input
  );
  return payload.data;
}

export async function deleteNotificationChannel(
  workspaceId: string,
  channelId: string
): Promise<{ deleted: boolean }> {
  const { payload } = await apiDelete<{ deleted: boolean }>(
    `/workspaces/${workspaceId}/notifications/channels/${channelId}`
  );
  return payload.data;
}
