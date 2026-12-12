import type {
  AlertRuleMetric,
  EnvironmentName,
  ErrorResolutionStatus,
  MonitoringOverviewData,
  MonitoringTimeRange,
} from "../types/api";
import { apiDelete, apiGet, apiPatch, apiPost } from "./apiClient";

export async function fetchMonitoringOverview(
  workspaceId: string,
  filters: {
    applicationId?: string;
    environment?: EnvironmentName;
    range: MonitoringTimeRange;
  }
): Promise<MonitoringOverviewData> {
  const params = new URLSearchParams();
  params.set("range", filters.range);
  if (filters.applicationId) params.set("applicationId", filters.applicationId);
  if (filters.environment) params.set("environment", filters.environment);

  const { payload } = await apiGet<MonitoringOverviewData>(
    `/workspaces/${workspaceId}/monitoring?${params.toString()}`
  );
  return payload.data;
}

export async function updateErrorResolutionStatus(
  workspaceId: string,
  errorId: string,
  resolutionStatus: ErrorResolutionStatus
): Promise<void> {
  await apiPatch(`/workspaces/${workspaceId}/monitoring/errors/${errorId}`, {
    resolutionStatus,
  });
}

export async function createAlertRule(
  workspaceId: string,
  input: {
    name: string;
    applicationId?: string | null;
    environment: EnvironmentName | "all";
    metric: AlertRuleMetric;
    threshold: number;
    windowMinutes?: number;
  }
): Promise<void> {
  await apiPost(`/workspaces/${workspaceId}/monitoring/alerts`, input);
}

export async function toggleAlertRule(
  workspaceId: string,
  ruleId: string,
  enabled: boolean
): Promise<void> {
  await apiPatch(`/workspaces/${workspaceId}/monitoring/alerts/${ruleId}`, { enabled });
}

export async function deleteAlertRule(workspaceId: string, ruleId: string): Promise<void> {
  await apiDelete(`/workspaces/${workspaceId}/monitoring/alerts/${ruleId}`);
}

export async function runHealthProbeNow(
  workspaceId: string,
  environmentId: string
): Promise<void> {
  await apiPost(`/workspaces/${workspaceId}/monitoring/probes/${environmentId}/run`);
}
