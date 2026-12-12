import type { PaymentProviderName, RevenueDashboardData, RevenueRange } from "../types/api";
import { apiDelete, apiGet, apiPost } from "./apiClient";

export async function fetchRevenueDashboard(
  workspaceId: string,
  filters: { range: RevenueRange; applicationId?: string }
): Promise<RevenueDashboardData> {
  const params = new URLSearchParams();
  params.set("range", filters.range);
  if (filters.applicationId) params.set("applicationId", filters.applicationId);

  const { payload } = await apiGet<RevenueDashboardData>(
    `/workspaces/${workspaceId}/revenue?${params.toString()}`
  );
  return payload.data;
}

export async function createPaymentIntegration(
  workspaceId: string,
  input: {
    applicationId: string;
    provider: PaymentProviderName;
    label: string;
    webhookSecret: string;
  }
): Promise<void> {
  await apiPost(`/workspaces/${workspaceId}/revenue/integrations`, input);
}

export async function deletePaymentIntegration(
  workspaceId: string,
  integrationId: string
): Promise<void> {
  await apiDelete(`/workspaces/${workspaceId}/revenue/integrations/${integrationId}`);
}
