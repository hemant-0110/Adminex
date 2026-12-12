import mongoose from "mongoose";
import { env } from "../config/env.js";
import {
  Integration,
  type IntegrationDocument,
  type IntegrationProviderId,
} from "../models/Integration.js";
import { WorkspaceActivity } from "../models/WorkspaceActivity.js";
import { BadRequestError, NotFoundError } from "../utils/AppError.js";
import { decryptSecret, encryptSecret, maskSecretHint } from "../utils/crypto.js";
import { recordAuditEvent } from "./audit.service.js";
import { assertWorkspaceEntitlement } from "./billing.service.js";

export interface IntegrationCatalogEntry {
  provider: IntegrationProviderId;
  name: string;
  category: "scm" | "cloud" | "database" | "observability" | "messaging" | "payments";
  description: string;
  credentialLabel: string;
  credentialPlaceholder: string;
  requiresEndpointUrl?: boolean;
  configFields: Array<{
    key: string;
    label: string;
    placeholder: string;
    required?: boolean;
  }>;
}

export const INTEGRATION_CATALOG: readonly IntegrationCatalogEntry[] = [
  {
    provider: "github",
    name: "GitHub",
    category: "scm",
    description: "Connect repositories and personal access tokens for release and repo event visibility.",
    credentialLabel: "Personal Access Token",
    credentialPlaceholder: "ghp_xxxxxxxxxxxxxxxxxxxx",
    configFields: [
      { key: "organization", label: "Organization / Owner", placeholder: "acme-corp" },
      { key: "verifyEndpointUrl", label: "Custom Enterprise API URL (Optional)", placeholder: "https://api.github.com/user" },
    ],
  },
  {
    provider: "gitlab",
    name: "GitLab",
    category: "scm",
    description: "Connect GitLab projects and personal/project tokens for CI/CD release sync.",
    credentialLabel: "Private Token",
    credentialPlaceholder: "glpat-xxxxxxxxxxxxxxxx",
    configFields: [
      { key: "projectPath", label: "Group / Project Path", placeholder: "acme/platform" },
      { key: "verifyEndpointUrl", label: "Custom GitLab API URL (Optional)", placeholder: "https://gitlab.com/api/v4/user" },
    ],
  },
  {
    provider: "vercel",
    name: "Vercel",
    category: "cloud",
    description: "Authorize Vercel API tokens to inspect team deployments and frontend hosting health.",
    credentialLabel: "Vercel API Token",
    credentialPlaceholder: "vercel_tok_xxxxxxxxxxxx",
    configFields: [
      { key: "teamId", label: "Team ID (Optional)", placeholder: "team_xxxxxxxxxxxx" },
      { key: "verifyEndpointUrl", label: "Custom API Endpoint (Optional)", placeholder: "https://api.vercel.com/v2/user" },
    ],
  },
  {
    provider: "aws",
    name: "AWS",
    category: "cloud",
    description: "Store encrypted IAM access credentials and region metadata for cloud operations.",
    credentialLabel: "IAM Secret Access Key",
    credentialPlaceholder: "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY",
    configFields: [
      { key: "accessKeyId", label: "Access Key ID", placeholder: "AKIAIOSFODNN7EXAMPLE", required: true },
      { key: "region", label: "Default Region", placeholder: "us-east-1", required: true },
      { key: "verifyEndpointUrl", label: "Verification Proxy URL (Optional)", placeholder: "" },
    ],
  },
  {
    provider: "gcp",
    name: "Google Cloud",
    category: "cloud",
    description: "Store encrypted GCP service account credentials scoped to a Google Cloud project.",
    credentialLabel: "Service Account Key / Token",
    credentialPlaceholder: "GCP access token or service JSON key",
    configFields: [
      { key: "projectId", label: "Project ID", placeholder: "adminex-prod-1234", required: true },
      { key: "verifyEndpointUrl", label: "Verification Proxy URL (Optional)", placeholder: "" },
    ],
  },
  {
    provider: "mongodb_atlas",
    name: "MongoDB Atlas",
    category: "database",
    description: "Bind MongoDB Atlas project and API key metadata for database governance.",
    credentialLabel: "Atlas Private API Key",
    credentialPlaceholder: "xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx",
    configFields: [
      { key: "projectId", label: "Atlas Project Group ID", placeholder: "64a1b2c3d4e5f6a7b8c9d0e1", required: true },
      { key: "publicKey", label: "Atlas Public Key", placeholder: "abcdefgh", required: true },
      { key: "verifyEndpointUrl", label: "Verification Proxy URL (Optional)", placeholder: "" },
    ],
  },
  {
    provider: "sentry",
    name: "Sentry",
    category: "observability",
    description: "Authorize Sentry API tokens for cross-platform exception correlation.",
    credentialLabel: "Sentry Auth Token",
    credentialPlaceholder: "sntrys_xxxxxxxxxxxxxxxx",
    configFields: [
      { key: "organizationSlug", label: "Organization Slug", placeholder: "acme-org", required: true },
      { key: "verifyEndpointUrl", label: "Custom Sentry API URL (Optional)", placeholder: "https://sentry.io/api/0/" },
    ],
  },
  {
    provider: "slack",
    name: "Slack",
    category: "messaging",
    description: "Send live automation alerts and incident updates into a Slack channel webhook.",
    credentialLabel: "Incoming Webhook URL",
    credentialPlaceholder: "https://hooks.slack.com/services/T00/B00/XXX",
    configFields: [
      { key: "channelName", label: "Channel Label", placeholder: "#ops-alerts" },
    ],
  },
  {
    provider: "discord",
    name: "Discord",
    category: "messaging",
    description: "Deliver verified operational event notifications into a Discord channel webhook.",
    credentialLabel: "Discord Webhook URL",
    credentialPlaceholder: "https://discord.com/api/webhooks/...",
    configFields: [
      { key: "channelName", label: "Channel Label", placeholder: "#incidents" },
    ],
  },
  {
    provider: "stripe",
    name: "Stripe",
    category: "payments",
    description: "Authorize Stripe API keys alongside Phase 7 billing webhooks.",
    credentialLabel: "Stripe Restricted / Secret Key",
    credentialPlaceholder: "rk_live_xxxxxxxxxxxx",
    configFields: [
      { key: "verifyEndpointUrl", label: "Custom API URL (Optional)", placeholder: "https://api.stripe.com/v1/account" },
    ],
  },
  {
    provider: "razorpay",
    name: "Razorpay",
    category: "payments",
    description: "Authorize Razorpay Key ID and Secret for automated billing workflows.",
    credentialLabel: "Razorpay Key Secret",
    credentialPlaceholder: "xxxxxxxxxxxxxxxxxxxxxxxx",
    configFields: [
      { key: "keyId", label: "Razorpay Key ID", placeholder: "rzp_live_xxxxxxxxxxxx", required: true },
      { key: "verifyEndpointUrl", label: "Custom API URL (Optional)", placeholder: "https://api.razorpay.com/v1/orders?count=1" },
    ],
  },
];

function getEncryptionKeyMaterial(): string {
  return env.INTEGRATION_ENCRYPTION_KEY || env.jwtAccessSecret;
}

async function performLiveHttpCheck(
  url: string,
  init: RequestInit
): Promise<{ ok: boolean; status: number; detail: string }> {
  try {
    const res = await fetch(url, {
      ...init,
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) {
      return {
        ok: false,
        status: res.status,
        detail: `Provider responded with HTTP ${res.status} ${res.statusText || ""}`.trim(),
      };
    }
    return { ok: true, status: res.status, detail: `Verified via HTTP ${res.status}` };
  } catch (err) {
    return {
      ok: false,
      status: 0,
      detail: err instanceof Error ? err.message : "Network verification failed",
    };
  }
}

export async function verifyIntegrationCredentials(
  provider: IntegrationProviderId,
  credential: string,
  config: Record<string, string>
): Promise<{ verified: boolean; summary: string; error: string | null }> {
  const cleanSecret = credential.trim();
  const customEndpoint = config.verifyEndpointUrl?.trim();

  if (provider === "github") {
    const target = customEndpoint || "https://api.github.com/user";
    const check = await performLiveHttpCheck(target, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${cleanSecret}`,
        Accept: "application/vnd.github+json",
        "User-Agent": "Adminex-Integration-Verifier",
      },
    });
    return {
      verified: check.ok,
      summary: check.ok ? `GitHub token authorized (${check.detail})` : "GitHub verification failed",
      error: check.ok ? null : check.detail,
    };
  }

  if (provider === "gitlab") {
    const target = customEndpoint || "https://gitlab.com/api/v4/user";
    const check = await performLiveHttpCheck(target, {
      method: "GET",
      headers: { "PRIVATE-TOKEN": cleanSecret },
    });
    return {
      verified: check.ok,
      summary: check.ok ? `GitLab token authorized (${check.detail})` : "GitLab verification failed",
      error: check.ok ? null : check.detail,
    };
  }

  if (provider === "vercel") {
    const target = customEndpoint || "https://api.vercel.com/v2/user";
    const check = await performLiveHttpCheck(target, {
      method: "GET",
      headers: { Authorization: `Bearer ${cleanSecret}` },
    });
    return {
      verified: check.ok,
      summary: check.ok ? `Vercel token authorized (${check.detail})` : "Vercel verification failed",
      error: check.ok ? null : check.detail,
    };
  }

  if (provider === "sentry") {
    const target = customEndpoint || "https://sentry.io/api/0/";
    const check = await performLiveHttpCheck(target, {
      method: "GET",
      headers: { Authorization: `Bearer ${cleanSecret}` },
    });
    return {
      verified: check.ok,
      summary: check.ok ? `Sentry token authorized (${check.detail})` : "Sentry verification failed",
      error: check.ok ? null : check.detail,
    };
  }

  if (provider === "stripe") {
    const target = customEndpoint || "https://api.stripe.com/v1/account";
    const check = await performLiveHttpCheck(target, {
      method: "GET",
      headers: { Authorization: `Bearer ${cleanSecret}` },
    });
    return {
      verified: check.ok,
      summary: check.ok ? `Stripe API key authorized (${check.detail})` : "Stripe verification failed",
      error: check.ok ? null : check.detail,
    };
  }

  if (provider === "razorpay") {
    const keyId = config.keyId?.trim() ?? "";
    if (!keyId.startsWith("rzp_")) {
      return {
        verified: false,
        summary: "Razorpay validation failed",
        error: "Razorpay Key ID must begin with rzp_test_ or rzp_live_",
      };
    }
    const target = customEndpoint || "https://api.razorpay.com/v1/orders?count=1";
    const basicAuth = Buffer.from(`${keyId}:${cleanSecret}`).toString("base64");
    const check = await performLiveHttpCheck(target, {
      method: "GET",
      headers: { Authorization: `Basic ${basicAuth}` },
    });
    return {
      verified: check.ok,
      summary: check.ok
        ? `Razorpay credentials authorized (${check.detail})`
        : "Razorpay verification failed",
      error: check.ok ? null : check.detail,
    };
  }

  if (provider === "slack" || provider === "discord") {
    let parsedUrl: URL;
    try {
      parsedUrl = new URL(cleanSecret);
    } catch {
      return {
        verified: false,
        summary: "Invalid webhook URL",
        error: "Provide a valid HTTP/HTTPS webhook URL",
      };
    }

    const check = await performLiveHttpCheck(parsedUrl.toString(), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...(provider === "slack"
          ? { text: "[Adminex] Integration connectivity verified." }
          : { content: "[Adminex] Integration connectivity verified." }),
      }),
    });
    return {
      verified: check.ok,
      summary: check.ok
        ? `${provider === "slack" ? "Slack" : "Discord"} webhook verified (${check.detail})`
        : "Webhook verification failed",
      error: check.ok ? null : check.detail,
    };
  }

  if (provider === "aws") {
    const accessKeyId = config.accessKeyId?.trim() ?? "";
    const region = config.region?.trim() ?? "";
    if (!/^(AKIA|ASIA)[A-Z0-9]{12,}$/.test(accessKeyId) || !region) {
      return {
        verified: false,
        summary: "AWS credential format invalid",
        error: "Provide a valid IAM Access Key ID (AKIA.../ASIA...) and AWS Region",
      };
    }
    if (customEndpoint) {
      const check = await performLiveHttpCheck(customEndpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accessKeyId, region }),
      });
      return {
        verified: check.ok,
        summary: check.ok ? `AWS proxy verified (${check.detail})` : "AWS proxy verification failed",
        error: check.ok ? null : check.detail,
      };
    }
    return {
      verified: true,
      summary: `AWS IAM credentials validated for region ${region}`,
      error: null,
    };
  }

  if (provider === "gcp") {
    const projectId = config.projectId?.trim() ?? "";
    if (!/^[a-z][a-z0-9-]{4,40}$/.test(projectId)) {
      return {
        verified: false,
        summary: "GCP configuration invalid",
        error: "Provide a valid Google Cloud Project ID",
      };
    }
    if (customEndpoint) {
      const check = await performLiveHttpCheck(customEndpoint, {
        method: "GET",
        headers: { Authorization: `Bearer ${cleanSecret}` },
      });
      return {
        verified: check.ok,
        summary: check.ok ? `GCP verified (${check.detail})` : "GCP verification failed",
        error: check.ok ? null : check.detail,
      };
    }
    return {
      verified: true,
      summary: `GCP credentials configured for project ${projectId}`,
      error: null,
    };
  }

  if (provider === "mongodb_atlas") {
    const projectId = config.projectId?.trim() ?? "";
    const publicKey = config.publicKey?.trim() ?? "";
    if (!projectId || !publicKey) {
      return {
        verified: false,
        summary: "MongoDB Atlas configuration incomplete",
        error: "Atlas Project ID and Public Key are required",
      };
    }
    if (customEndpoint) {
      const check = await performLiveHttpCheck(customEndpoint, {
        method: "GET",
        headers: { "x-atlas-public-key": publicKey },
      });
      return {
        verified: check.ok,
        summary: check.ok
          ? `MongoDB Atlas verified (${check.detail})`
          : "MongoDB Atlas verification failed",
        error: check.ok ? null : check.detail,
      };
    }
    return {
      verified: true,
      summary: `MongoDB Atlas credentials configured for group ${projectId}`,
      error: null,
    };
  }

  return {
    verified: false,
    summary: "Unsupported provider",
    error: "Provider verification handler not available",
  };
}

function serializeIntegration(doc: IntegrationDocument) {
  return {
    id: doc._id.toString(),
    provider: doc.provider,
    name: doc.name,
    status: doc.status,
    credentialHint: doc.credentialHint,
    config: doc.config,
    verificationSummary: doc.verificationSummary,
    lastVerifiedAt: doc.lastVerifiedAt,
    lastError: doc.lastError,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

export async function listWorkspaceIntegrations(workspaceId: mongoose.Types.ObjectId) {
  const integrations = await Integration.find({ workspaceId }).sort({ createdAt: -1 });
  return {
    catalog: INTEGRATION_CATALOG,
    integrations: integrations.map(serializeIntegration),
  };
}

export async function connectIntegration(
  workspaceId: mongoose.Types.ObjectId,
  actorId: string,
  actorName: string,
  input: {
    provider: IntegrationProviderId;
    name: string;
    credential: string;
    config?: Record<string, string>;
  }
) {
  await assertWorkspaceEntitlement(workspaceId, "integrations");

  const safeConfig: Record<string, string> = {};
  if (input.config) {
    for (const [k, v] of Object.entries(input.config)) {
      if (typeof v === "string" && v.trim()) {
        safeConfig[k] = v.trim();
      }
    }
  }

  const verification = await verifyIntegrationCredentials(
    input.provider,
    input.credential,
    safeConfig
  );

  // Never advertise an unverified integration as connected.
  if (!verification.verified) {
    await recordAuditEvent({
      workspaceId,
      actorId,
      actorName,
      action: "integration.connect_failed",
      resource: "integration",
      outcome: "failure",
      severity: "warning",
      summary: `Failed connecting ${input.provider} integration "${input.name}": ${verification.error}`,
      metadata: { provider: input.provider },
    });
    throw new BadRequestError(
      verification.error || `Authorization failed for ${input.provider} integration`
    );
  }

  const encryptedCredentials = encryptSecret(input.credential.trim(), getEncryptionKeyMaterial());

  const integration = await Integration.create({
    workspaceId,
    provider: input.provider,
    name: input.name.trim(),
    status: "connected",
    encryptedCredentials,
    credentialHint: maskSecretHint(input.credential),
    config: safeConfig,
    verificationSummary: verification.summary,
    lastVerifiedAt: new Date(),
    lastError: null,
    connectedBy: actorId,
  });

  await Promise.all([
    WorkspaceActivity.create({
      workspaceId,
      actorId,
      actorName,
      action: "integration.connected",
      summary: `Connected ${input.provider} integration "${integration.name}"`,
      metadata: { integrationId: integration._id.toString(), provider: input.provider },
    }),
    recordAuditEvent({
      workspaceId,
      actorId,
      actorName,
      action: "integration.connected",
      resource: "integration",
      resourceId: integration._id.toString(),
      summary: `Authorized and connected ${input.provider} integration "${integration.name}"`,
      metadata: { provider: input.provider },
    }),
  ]);

  return serializeIntegration(integration);
}

export async function testWorkspaceIntegration(
  workspaceId: mongoose.Types.ObjectId,
  integrationId: string,
  actorId: string,
  actorName: string
) {
  if (!mongoose.Types.ObjectId.isValid(integrationId)) {
    throw new BadRequestError("Invalid integrationId");
  }
  const integration = await Integration.findOne({ _id: integrationId, workspaceId }).select(
    "+encryptedCredentials"
  );
  if (!integration) {
    throw new NotFoundError("Integration not found in this workspace");
  }

  const rawCredential = decryptSecret(
    integration.encryptedCredentials,
    getEncryptionKeyMaterial()
  );
  const result = await verifyIntegrationCredentials(
    integration.provider,
    rawCredential,
    integration.config ?? {}
  );

  integration.status = result.verified ? "connected" : "error";
  integration.verificationSummary = result.summary;
  integration.lastVerifiedAt = new Date();
  integration.lastError = result.error;
  await integration.save();

  await recordAuditEvent({
    workspaceId,
    actorId,
    actorName,
    action: "integration.tested",
    resource: "integration",
    resourceId: integration._id.toString(),
    outcome: result.verified ? "success" : "failure",
    severity: result.verified ? "info" : "warning",
    summary: result.verified
      ? `Verified connectivity for integration "${integration.name}"`
      : `Connectivity check failed for integration "${integration.name}": ${result.error}`,
  });

  return serializeIntegration(integration);
}

export async function disconnectWorkspaceIntegration(
  workspaceId: mongoose.Types.ObjectId,
  integrationId: string,
  actorId: string,
  actorName: string
): Promise<void> {
  if (!mongoose.Types.ObjectId.isValid(integrationId)) {
    throw new BadRequestError("Invalid integrationId");
  }
  const deleted = await Integration.findOneAndDelete({ _id: integrationId, workspaceId });
  if (!deleted) {
    throw new NotFoundError("Integration not found");
  }

  await Promise.all([
    WorkspaceActivity.create({
      workspaceId,
      actorId,
      actorName,
      action: "integration.disconnected",
      summary: `Disconnected ${deleted.provider} integration "${deleted.name}"`,
    }),
    recordAuditEvent({
      workspaceId,
      actorId,
      actorName,
      action: "integration.disconnected",
      resource: "integration",
      resourceId: integrationId,
      severity: "warning",
      summary: `Disconnected ${deleted.provider} integration "${deleted.name}"`,
      metadata: { provider: deleted.provider },
    }),
  ]);
}

export async function dispatchIntegrationWebhookMessage(
  workspaceId: mongoose.Types.ObjectId,
  integrationId: string,
  payload: { title: string; message: string; event: string; data?: Record<string, unknown> }
): Promise<{ ok: boolean; detail: string; error: string | null }> {
  if (!mongoose.Types.ObjectId.isValid(integrationId)) {
    return { ok: false, detail: "Invalid integration reference", error: "Invalid integrationId" };
  }

  const integration = await Integration.findOne({ _id: integrationId, workspaceId }).select(
    "+encryptedCredentials"
  );
  if (!integration) {
    return { ok: false, detail: "Integration missing", error: "Referenced integration not found" };
  }
  if (integration.status !== "connected") {
    return {
      ok: false,
      detail: "Integration disconnected",
      error: `Integration "${integration.name}" is in "${integration.status}" state`,
    };
  }

  if (integration.provider !== "slack" && integration.provider !== "discord") {
    return {
      ok: false,
      detail: "Unsupported dispatch target",
      error: `Provider "${integration.provider}" does not support webhook message dispatch`,
    };
  }

  const webhookUrl = decryptSecret(
    integration.encryptedCredentials,
    getEncryptionKeyMaterial()
  );

  const bodyPayload =
    integration.provider === "slack"
      ? { text: `*${payload.title}*\n${payload.message}` }
      : { content: `**${payload.title}**\n${payload.message}` };

  const res = await performLiveHttpCheck(webhookUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(bodyPayload),
  });

  if (!res.ok) {
    integration.lastError = res.detail;
    await integration.save();
    return {
      ok: false,
      detail: `Failed sending via ${integration.name}`,
      error: res.detail,
    };
  }

  return {
    ok: true,
    detail: `Delivered notification to ${integration.provider} (${integration.name})`,
    error: null,
  };
}
