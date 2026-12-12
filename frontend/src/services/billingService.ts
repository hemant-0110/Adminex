import type {
  BillingCycle,
  PlanDefinition,
  PlanTier,
  WorkspaceBillingData,
} from "../types/api";
import { apiGet, apiPost } from "./apiClient";

export async function fetchPublicPlans(): Promise<{ plans: PlanDefinition[] }> {
  const { payload } = await apiGet<{ plans: PlanDefinition[] }>("/public/plans");
  return payload.data;
}

export async function submitContactInquiry(input: {
  name: string;
  email: string;
  company?: string;
  message: string;
}): Promise<{ received: boolean; referenceId: string; message: string }> {
  const { payload } = await apiPost<{ received: boolean; referenceId: string; message: string }>(
    "/public/contact",
    input
  );
  return payload.data;
}

export async function fetchWorkspaceBilling(workspaceId: string): Promise<WorkspaceBillingData> {
  const { payload } = await apiGet<WorkspaceBillingData>(
    `/workspaces/${workspaceId}/billing`
  );
  return payload.data;
}

export async function changeWorkspacePlan(
  workspaceId: string,
  input: {
    planTier: PlanTier;
    billingCycle?: BillingCycle;
    startTrial?: boolean;
    billingEmail?: string;
  }
): Promise<WorkspaceBillingData> {
  const { payload } = await apiPost<WorkspaceBillingData>(
    `/workspaces/${workspaceId}/billing/plan`,
    input
  );
  return payload.data;
}

export async function cancelWorkspaceSubscription(
  workspaceId: string,
  immediate = false
): Promise<WorkspaceBillingData> {
  const { payload } = await apiPost<WorkspaceBillingData>(
    `/workspaces/${workspaceId}/billing/cancel`,
    { immediate }
  );
  return payload.data;
}
