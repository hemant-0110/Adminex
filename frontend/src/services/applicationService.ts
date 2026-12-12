import type {
  ApplicationCredentialMetadata,
  ApplicationDetailData,
  ApplicationEnvironmentInfo,
  ApplicationStatus,
  ApplicationSummary,
  ApplicationTelemetryData,
  ApplicationType,
  CreateApplicationResult,
  EnvironmentName,
} from "../types/api";
import { apiDelete, apiGet, apiPatch, apiPost } from "./apiClient";

export async function fetchApplications(
  workspaceId: string,
  filters?: { status?: ApplicationStatus; type?: ApplicationType; search?: string }
): Promise<ApplicationSummary[]> {
  const params = new URLSearchParams();
  if (filters?.status) params.set("status", filters.status);
  if (filters?.type) params.set("type", filters.type);
  if (filters?.search?.trim()) params.set("search", filters.search.trim());
  const qs = params.toString();
  const path = `/workspaces/${workspaceId}/applications${qs ? `?${qs}` : ""}`;

  const { payload } = await apiGet<{ applications: ApplicationSummary[] }>(path);
  return payload.data.applications;
}

export async function createApplication(
  workspaceId: string,
  input: {
    name: string;
    description?: string;
    logoUrl?: string | null;
    appUrl?: string | null;
    type: ApplicationType;
    techStack?: string[];
    version?: string;
    environments?: EnvironmentName[];
  }
): Promise<CreateApplicationResult> {
  const { payload } = await apiPost<CreateApplicationResult>(
    `/workspaces/${workspaceId}/applications`,
    input
  );
  return payload.data;
}

export async function fetchApplicationDetail(
  workspaceId: string,
  applicationId: string
): Promise<ApplicationDetailData> {
  const { payload } = await apiGet<ApplicationDetailData>(
    `/workspaces/${workspaceId}/applications/${applicationId}`
  );
  return payload.data;
}

export async function updateApplication(
  workspaceId: string,
  applicationId: string,
  input: {
    name?: string;
    description?: string;
    logoUrl?: string | null;
    appUrl?: string | null;
    type?: ApplicationType;
    techStack?: string[];
    version?: string;
    ownerId?: string;
  }
): Promise<void> {
  await apiPatch(`/workspaces/${workspaceId}/applications/${applicationId}`, input);
}

export async function archiveApplication(
  workspaceId: string,
  applicationId: string
): Promise<void> {
  await apiPost(`/workspaces/${workspaceId}/applications/${applicationId}/archive`);
}

export async function restoreApplication(
  workspaceId: string,
  applicationId: string
): Promise<void> {
  await apiPost(`/workspaces/${workspaceId}/applications/${applicationId}/restore`);
}

export async function deleteApplication(
  workspaceId: string,
  applicationId: string,
  confirmName: string
): Promise<void> {
  const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || "/api/v1").replace(/\/$/, "");
  const res = await fetch(
    `${API_BASE_URL}/workspaces/${workspaceId}/applications/${applicationId}`,
    {
      method: "DELETE",
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({ confirmName }),
    }
  );
  const body = await res.json();
  if (!res.ok || !body.success) {
    throw new Error(body?.error?.message || "Failed to delete application");
  }
}

export async function updateEnvironmentConfig(
  workspaceId: string,
  applicationId: string,
  environmentId: string,
  input: {
    healthCheckUrl?: string | null;
    healthCheckIntervalSec?: number;
    allowedOrigins?: string[];
  }
): Promise<ApplicationEnvironmentInfo> {
  const { payload } = await apiPatch<{ environment: ApplicationEnvironmentInfo }>(
    `/workspaces/${workspaceId}/applications/${applicationId}/environments/${environmentId}`,
    input
  );
  return payload.data.environment;
}

export async function createEnvironmentCredential(
  workspaceId: string,
  applicationId: string,
  environmentId: string,
  label?: string
): Promise<{ credential: ApplicationCredentialMetadata; secretKey: string }> {
  const { payload } = await apiPost<{
    credential: ApplicationCredentialMetadata;
    secretKey: string;
  }>(
    `/workspaces/${workspaceId}/applications/${applicationId}/environments/${environmentId}/credentials`,
    { ...(label ? { label } : {}) }
  );
  return payload.data;
}

export async function rotateEnvironmentCredential(
  workspaceId: string,
  applicationId: string,
  credentialId: string
): Promise<{
  revokedCredentialId: string;
  credential: ApplicationCredentialMetadata;
  secretKey: string;
}> {
  const { payload } = await apiPost<{
    revokedCredentialId: string;
    credential: ApplicationCredentialMetadata;
    secretKey: string;
  }>(
    `/workspaces/${workspaceId}/applications/${applicationId}/credentials/${credentialId}/rotate`
  );
  return payload.data;
}

export async function revokeEnvironmentCredential(
  workspaceId: string,
  applicationId: string,
  credentialId: string
): Promise<ApplicationCredentialMetadata> {
  const { payload } = await apiPost<{ credential: ApplicationCredentialMetadata }>(
    `/workspaces/${workspaceId}/applications/${applicationId}/credentials/${credentialId}/revoke`
  );
  return payload.data.credential;
}

export async function fetchApplicationTelemetry(
  workspaceId: string,
  applicationId: string,
  environment?: EnvironmentName
): Promise<ApplicationTelemetryData> {
  const qs = environment ? `?environment=${encodeURIComponent(environment)}` : "";
  const { payload } = await apiGet<ApplicationTelemetryData>(
    `/workspaces/${workspaceId}/applications/${applicationId}/telemetry${qs}`
  );
  return payload.data;
}

export async function updateApplicationManagementConfig(
  workspaceId: string,
  applicationId: string,
  input: { managementWebhookUrl: string | null; rotateSecret?: boolean }
): Promise<{ configured: boolean; webhookUrl: string | null; signingSecret?: string }> {
  const { payload } = await apiPatch<{
    managementIntegration: {
      configured: boolean;
      webhookUrl: string | null;
      signingSecret?: string;
    };
  }>(`/workspaces/${workspaceId}/applications/${applicationId}/management`, input);
  return payload.data.managementIntegration;
}

// Keep apiDelete referenced if needed cleanly in future
export { apiDelete };
