import type {
  AuditLogsResponse,
  AuditOutcome,
  AuditSeverity,
  SecurityOverviewData,
} from "../types/api";
import { apiDelete, apiGet } from "./apiClient";

export async function fetchAuditLogs(
  workspaceId: string,
  filters?: {
    page?: number;
    limit?: number;
    action?: string;
    resource?: string;
    outcome?: AuditOutcome | "";
    severity?: AuditSeverity | "";
    applicationId?: string;
    search?: string;
  }
): Promise<AuditLogsResponse> {
  const params = new URLSearchParams();
  if (filters?.page) params.set("page", String(filters.page));
  if (filters?.limit) params.set("limit", String(filters.limit));
  if (filters?.action) params.set("action", filters.action);
  if (filters?.resource) params.set("resource", filters.resource);
  if (filters?.outcome) params.set("outcome", filters.outcome);
  if (filters?.severity) params.set("severity", filters.severity);
  if (filters?.applicationId) params.set("applicationId", filters.applicationId);
  if (filters?.search) params.set("search", filters.search);
  const qs = params.toString();

  const { payload } = await apiGet<AuditLogsResponse>(
    `/workspaces/${workspaceId}/audit${qs ? `?${qs}` : ""}`
  );
  return payload.data;
}

export async function fetchSecurityOverview(workspaceId: string): Promise<SecurityOverviewData> {
  const { payload } = await apiGet<SecurityOverviewData>(
    `/workspaces/${workspaceId}/security/overview`
  );
  return payload.data;
}

export async function revokeWorkspaceMemberSession(
  workspaceId: string,
  sessionId: string
): Promise<{ revoked: boolean }> {
  const { payload } = await apiDelete<{ revoked: boolean }>(
    `/workspaces/${workspaceId}/security/sessions/${sessionId}`
  );
  return payload.data;
}
