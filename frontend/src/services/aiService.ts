import type {
  AiAnalyticsData,
  AiAnalyticsRange,
  AiAssistantReply,
  AiBudgetScope,
  AiProviderName,
} from "../types/api";
import { apiDelete, apiGet, apiPost } from "./apiClient";

export async function fetchAiAnalytics(
  workspaceId: string,
  filters: {
    range: AiAnalyticsRange;
    applicationId?: string;
    provider?: AiProviderName;
  }
): Promise<AiAnalyticsData> {
  const params = new URLSearchParams();
  params.set("range", filters.range);
  if (filters.applicationId) params.set("applicationId", filters.applicationId);
  if (filters.provider) params.set("provider", filters.provider);

  const { payload } = await apiGet<AiAnalyticsData>(
    `/workspaces/${workspaceId}/ai/analytics?${params.toString()}`
  );
  return payload.data;
}

export async function createAiBudget(
  workspaceId: string,
  input: {
    name: string;
    scope: AiBudgetScope;
    applicationId?: string | null;
    provider?: AiProviderName | null;
    monthlyLimitUsd: number;
    warningThresholdPct?: number;
  }
): Promise<void> {
  await apiPost(`/workspaces/${workspaceId}/ai/budgets`, input);
}

export async function deleteAiBudget(workspaceId: string, budgetId: string): Promise<void> {
  await apiDelete(`/workspaces/${workspaceId}/ai/budgets/${budgetId}`);
}

export async function askAiAssistant(
  workspaceId: string,
  question: string
): Promise<AiAssistantReply> {
  const { payload } = await apiPost<AiAssistantReply>(
    `/workspaces/${workspaceId}/ai/assistant`,
    { question }
  );
  return payload.data;
}
