import type {
  AutomationAction,
  AutomationCondition,
  AutomationExecutionItem,
  AutomationRuleItem,
  AutomationTriggerType,
  IntegrationCatalogEntry,
  IntegrationProviderId,
  IntegrationRecord,
} from "../types/api";
import { apiDelete, apiGet, apiPatch, apiPost } from "./apiClient";

export async function fetchIntegrations(workspaceId: string): Promise<{
  catalog: IntegrationCatalogEntry[];
  integrations: IntegrationRecord[];
}> {
  const { payload } = await apiGet<{
    catalog: IntegrationCatalogEntry[];
    integrations: IntegrationRecord[];
  }>(`/workspaces/${workspaceId}/integrations`);
  return payload.data;
}

export async function connectIntegration(
  workspaceId: string,
  input: {
    provider: IntegrationProviderId;
    name: string;
    credential: string;
    config?: Record<string, string>;
  }
): Promise<{ integration: IntegrationRecord }> {
  const { payload } = await apiPost<{ integration: IntegrationRecord }>(
    `/workspaces/${workspaceId}/integrations`,
    input
  );
  return payload.data;
}

export async function testIntegration(
  workspaceId: string,
  integrationId: string
): Promise<{ integration: IntegrationRecord }> {
  const { payload } = await apiPost<{ integration: IntegrationRecord }>(
    `/workspaces/${workspaceId}/integrations/${integrationId}/test`
  );
  return payload.data;
}

export async function disconnectIntegration(
  workspaceId: string,
  integrationId: string
): Promise<{ disconnected: boolean }> {
  const { payload } = await apiDelete<{ disconnected: boolean }>(
    `/workspaces/${workspaceId}/integrations/${integrationId}`
  );
  return payload.data;
}

export async function fetchAutomations(workspaceId: string): Promise<{
  rules: AutomationRuleItem[];
  executions: AutomationExecutionItem[];
}> {
  const { payload } = await apiGet<{
    rules: AutomationRuleItem[];
    executions: AutomationExecutionItem[];
  }>(`/workspaces/${workspaceId}/automations`);
  return payload.data;
}

export async function createAutomationRule(
  workspaceId: string,
  input: {
    name: string;
    description?: string;
    triggerType: AutomationTriggerType;
    conditions?: AutomationCondition[];
    actions: AutomationAction[];
    enabled?: boolean;
  }
): Promise<{ rule: AutomationRuleItem }> {
  const { payload } = await apiPost<{ rule: AutomationRuleItem }>(
    `/workspaces/${workspaceId}/automations`,
    input
  );
  return payload.data;
}

export async function updateAutomationRule(
  workspaceId: string,
  ruleId: string,
  input: {
    enabled?: boolean;
    name?: string;
    description?: string;
    conditions?: AutomationCondition[];
    actions?: AutomationAction[];
  }
): Promise<{ rule: { id: string; enabled: boolean; name: string } }> {
  const { payload } = await apiPatch<{ rule: { id: string; enabled: boolean; name: string } }>(
    `/workspaces/${workspaceId}/automations/${ruleId}`,
    input
  );
  return payload.data;
}

export async function deleteAutomationRule(
  workspaceId: string,
  ruleId: string
): Promise<{ deleted: boolean }> {
  const { payload } = await apiDelete<{ deleted: boolean }>(
    `/workspaces/${workspaceId}/automations/${ruleId}`
  );
  return payload.data;
}

export async function testAutomationRule(
  workspaceId: string,
  ruleId: string
): Promise<{ execution: AutomationExecutionItem }> {
  const { payload } = await apiPost<{ execution: AutomationExecutionItem }>(
    `/workspaces/${workspaceId}/automations/${ruleId}/test`
  );
  return payload.data;
}
