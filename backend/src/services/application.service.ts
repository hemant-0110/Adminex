import mongoose from "mongoose";
import {
  Application,
  type ApplicationDocument,
  type ApplicationStatus,
  type ApplicationType,
} from "../models/Application.js";
import {
  ApplicationCredential,
  type ApplicationCredentialDocument,
} from "../models/ApplicationCredential.js";
import {
  ApplicationEnvironment,
  type ApplicationEnvironmentDocument,
  type EnvironmentName,
} from "../models/ApplicationEnvironment.js";
import { User } from "../models/User.js";
import { type WorkspaceDocument } from "../models/Workspace.js";
import { WorkspaceActivity } from "../models/WorkspaceActivity.js";
import { WorkspaceMember } from "../models/WorkspaceMember.js";
import {
  BadRequestError,
  NotFoundError,
} from "../utils/AppError.js";
import { generateRandomToken, hashToken } from "../utils/crypto.js";
import { recordAuditEvent } from "./audit.service.js";
import { assertWorkspaceEntitlement } from "./billing.service.js";

const ENV_SHORT_CODE: Record<EnvironmentName, string> = {
  development: "dev",
  staging: "stg",
  production: "prd",
};

const DEFAULT_ENVIRONMENTS: EnvironmentName[] = ["development", "staging", "production"];

function slugifyAppName(name: string): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
  return `${base || "app"}-${generateRandomToken(3)}`;
}

function buildCredentialKeys(envName: EnvironmentName) {
  const code = ENV_SHORT_CODE[envName];
  const publicKey = `pk_${code}_${generateRandomToken(12)}`;
  const keyPrefix = `sk_${code}_`;
  const rawSecret = `${keyPrefix}${generateRandomToken(24)}`;
  const lastFour = rawSecret.slice(-4);
  const secretHash = hashToken(rawSecret);

  return {
    publicKey,
    keyPrefix,
    rawSecret,
    lastFour,
    secretHash,
  };
}

function serializeEnvironment(env: ApplicationEnvironmentDocument) {
  return {
    id: env._id.toString(),
    name: env.name,
    healthCheckUrl: env.healthCheckUrl,
    healthCheckIntervalSec: env.healthCheckIntervalSec,
    allowedOrigins: env.allowedOrigins,
    createdAt: env.createdAt,
    updatedAt: env.updatedAt,
  };
}

function serializeCredentialMetadata(cred: ApplicationCredentialDocument) {
  return {
    id: cred._id.toString(),
    environmentId: cred.environmentId.toString(),
    label: cred.label,
    publicKey: cred.publicKey,
    maskedSecret: `${cred.keyPrefix}${"•".repeat(16)}${cred.lastFour}`,
    keyPrefix: cred.keyPrefix,
    lastFour: cred.lastFour,
    status: cred.status,
    lastUsedAt: cred.lastUsedAt,
    revokedAt: cred.revokedAt,
    createdAt: cred.createdAt,
  };
}

async function resolveScopedApplication(
  workspaceId: mongoose.Types.ObjectId,
  applicationId: string
): Promise<ApplicationDocument> {
  if (!mongoose.Types.ObjectId.isValid(applicationId)) {
    throw new BadRequestError("Invalid application ID");
  }

  const app = await Application.findOne({
    _id: applicationId,
    workspaceId,
  });

  if (!app) {
    throw new NotFoundError("Application not found in this workspace");
  }

  return app;
}

export async function listApplications(
  workspaceId: mongoose.Types.ObjectId,
  filters: { status?: ApplicationStatus; type?: ApplicationType; search?: string }
) {
  const query: Record<string, unknown> = { workspaceId };
  if (filters.status) {
    query.status = filters.status;
  }
  if (filters.type) {
    query.type = filters.type;
  }
  if (filters.search?.trim()) {
    const escaped = filters.search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    query.$or = [
      { name: { $regex: escaped, $options: "i" } },
      { publicAppId: { $regex: escaped, $options: "i" } },
      { techStack: { $elemMatch: { $regex: escaped, $options: "i" } } },
    ];
  }

  const apps = await Application.find(query).sort({ createdAt: -1 });
  const appIds = apps.map((a) => a._id);
  const ownerIds = apps.map((a) => a.ownerId);

  const [environments, credentials, owners] = await Promise.all([
    ApplicationEnvironment.find({ applicationId: { $in: appIds } }).select(
      "_id applicationId name"
    ),
    ApplicationCredential.find({
      applicationId: { $in: appIds },
      status: "active",
    }).select("_id applicationId"),
    User.find({ _id: { $in: ownerIds } }).select("_id name email"),
  ]);

  const ownerMap = new Map(owners.map((u) => [u._id.toString(), u]));

  return apps.map((app) => {
    const appIdStr = app._id.toString();
    const appEnvs = environments.filter((e) => e.applicationId.toString() === appIdStr);
    const activeCredentialCount = credentials.filter(
      (c) => c.applicationId.toString() === appIdStr
    ).length;
    const owner = ownerMap.get(app.ownerId.toString());

    return {
      id: appIdStr,
      publicAppId: app.publicAppId,
      name: app.name,
      slug: app.slug,
      description: app.description,
      logoUrl: app.logoUrl,
      appUrl: app.appUrl,
      type: app.type,
      techStack: app.techStack,
      version: app.version,
      status: app.status,
      telemetryState: app.lastActivityAt ? "connected" : "awaiting_sdk",
      owner: {
        id: app.ownerId.toString(),
        name: owner?.name ?? "Workspace Member",
        email: owner?.email ?? "",
      },
      environments: appEnvs.map((e) => ({ id: e._id.toString(), name: e.name })),
      activeCredentialCount,
      lastActivityAt: app.lastActivityAt,
      archivedAt: app.archivedAt,
      createdAt: app.createdAt,
      updatedAt: app.updatedAt,
    };
  });
}

export async function createApplication(
  workspace: WorkspaceDocument,
  actorId: string,
  actorName: string,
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
) {
  await assertWorkspaceEntitlement(workspace._id, "applications");

  const publicAppId = `adx_app_${generateRandomToken(8)}`;
  const cleanedTechStack = Array.from(
    new Set((input.techStack ?? []).map((t) => t.trim()).filter(Boolean))
  ).slice(0, 15);

  const app = await Application.create({
    workspaceId: workspace._id,
    publicAppId,
    name: input.name.trim(),
    slug: slugifyAppName(input.name),
    description: input.description?.trim() ?? "",
    logoUrl: input.logoUrl ?? null,
    appUrl: input.appUrl ?? null,
    type: input.type,
    techStack: cleanedTechStack,
    version: input.version?.trim() || "1.0.0",
    status: "active",
    ownerId: actorId,
  });

  const envNames =
    input.environments && input.environments.length > 0
      ? Array.from(new Set(input.environments))
      : DEFAULT_ENVIRONMENTS;

  const createdEnvs: ApplicationEnvironmentDocument[] = [];
  const initialCredentials: Array<{
    environmentId: string;
    environmentName: EnvironmentName;
    credentialId: string;
    label: string;
    publicKey: string;
    secretKey: string;
    maskedSecret: string;
  }> = [];

  for (const envName of envNames) {
    const envDoc = await ApplicationEnvironment.create({
      workspaceId: workspace._id,
      applicationId: app._id,
      name: envName,
      healthCheckUrl: null,
      healthCheckIntervalSec: 60,
      allowedOrigins: [],
    });
    createdEnvs.push(envDoc);

    const keys = buildCredentialKeys(envName);
    const credDoc = await ApplicationCredential.create({
      workspaceId: workspace._id,
      applicationId: app._id,
      environmentId: envDoc._id,
      label: `Default ${envName} key`,
      publicKey: keys.publicKey,
      secretHash: keys.secretHash,
      keyPrefix: keys.keyPrefix,
      lastFour: keys.lastFour,
      status: "active",
      createdBy: actorId,
    });

    initialCredentials.push({
      environmentId: envDoc._id.toString(),
      environmentName: envName,
      credentialId: credDoc._id.toString(),
      label: credDoc.label,
      publicKey: keys.publicKey,
      secretKey: keys.rawSecret,
      maskedSecret: `${keys.keyPrefix}${"•".repeat(16)}${keys.lastFour}`,
    });
  }

  await WorkspaceActivity.create({
    workspaceId: workspace._id,
    actorId,
    actorName,
    action: "application.created",
    summary: `Registered application "${app.name}" (${app.type})`,
    metadata: { applicationId: app._id.toString(), publicAppId: app.publicAppId },
  });

  await recordAuditEvent({
    workspaceId: workspace._id,
    applicationId: app._id,
    actorId,
    actorName,
    action: "application.created",
    resource: "application",
    resourceId: app._id.toString(),
    summary: `Registered application "${app.name}" (${app.type})`,
    metadata: { publicAppId: app.publicAppId, type: app.type },
  });

  return {
    application: {
      id: app._id.toString(),
      publicAppId: app.publicAppId,
      name: app.name,
      slug: app.slug,
      description: app.description,
      logoUrl: app.logoUrl,
      appUrl: app.appUrl,
      type: app.type,
      techStack: app.techStack,
      version: app.version,
      status: app.status,
      telemetryState: "awaiting_sdk" as const,
      createdAt: app.createdAt,
    },
    environments: createdEnvs.map(serializeEnvironment),
    initialCredentials,
  };
}

export async function getApplicationDetail(
  workspaceId: mongoose.Types.ObjectId,
  applicationId: string,
  includeCredentialMetadata: boolean
) {
  const app = await resolveScopedApplication(workspaceId, applicationId);

  const [environments, owner, credentials] = await Promise.all([
    ApplicationEnvironment.find({ applicationId: app._id, workspaceId }).sort({ name: 1 }),
    User.findById(app.ownerId).select("_id name email"),
    includeCredentialMetadata
      ? ApplicationCredential.find({ applicationId: app._id, workspaceId }).sort({
          createdAt: -1,
        })
      : Promise.resolve([]),
  ]);

  return {
    application: {
      id: app._id.toString(),
      publicAppId: app.publicAppId,
      name: app.name,
      slug: app.slug,
      description: app.description,
      logoUrl: app.logoUrl,
      appUrl: app.appUrl,
      type: app.type,
      techStack: app.techStack,
      version: app.version,
      status: app.status,
      telemetryState: app.lastActivityAt ? "connected" : "awaiting_sdk",
      owner: {
        id: app.ownerId.toString(),
        name: owner?.name ?? "Workspace Member",
        email: owner?.email ?? "",
      },
      archivedAt: app.archivedAt,
      lastActivityAt: app.lastActivityAt,
      managementIntegration: {
        configured: Boolean(app.managementWebhookUrl),
        webhookUrl: app.managementWebhookUrl,
      },
      createdAt: app.createdAt,
      updatedAt: app.updatedAt,
    },
    environments: environments.map(serializeEnvironment),
    credentials: credentials.map(serializeCredentialMetadata),
    monitoringSummary: {
      sdkConnected: Boolean(app.lastActivityAt),
      recentErrorsCount: 0,
      apiRequests24h: 0,
      availableInPhase: 3,
    },
  };
}

export async function updateApplication(
  workspace: WorkspaceDocument,
  applicationId: string,
  actorId: string,
  actorName: string,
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
) {
  const app = await resolveScopedApplication(workspace._id, applicationId);

  if (input.ownerId !== undefined) {
    if (!mongoose.Types.ObjectId.isValid(input.ownerId)) {
      throw new BadRequestError("Invalid ownerId");
    }
    const member = await WorkspaceMember.findOne({
      workspaceId: workspace._id,
      userId: input.ownerId,
    });
    if (!member) {
      throw new BadRequestError("Selected owner must be a member of this workspace");
    }
    app.ownerId = member.userId;
  }

  if (input.name !== undefined) app.name = input.name.trim();
  if (input.description !== undefined) app.description = input.description.trim();
  if (input.logoUrl !== undefined) app.logoUrl = input.logoUrl;
  if (input.appUrl !== undefined) app.appUrl = input.appUrl;
  if (input.type !== undefined) app.type = input.type;
  if (input.version !== undefined) app.version = input.version.trim();
  if (input.techStack !== undefined) {
    app.techStack = Array.from(
      new Set(input.techStack.map((t) => t.trim()).filter(Boolean))
    ).slice(0, 15);
  }

  await app.save();

  await WorkspaceActivity.create({
    workspaceId: workspace._id,
    actorId,
    actorName,
    action: "application.updated",
    summary: `Updated application "${app.name}"`,
    metadata: { applicationId: app._id.toString() },
  });

  await recordAuditEvent({
    workspaceId: workspace._id,
    applicationId: app._id,
    actorId,
    actorName,
    action: "application.updated",
    resource: "application",
    resourceId: app._id.toString(),
    summary: `Updated application configuration for "${app.name}"`,
  });

  return app;
}

export async function archiveApplication(
  workspace: WorkspaceDocument,
  applicationId: string,
  actorId: string,
  actorName: string
) {
  const app = await resolveScopedApplication(workspace._id, applicationId);
  if (app.status === "archived") {
    throw new BadRequestError("Application is already archived");
  }

  app.status = "archived";
  app.archivedAt = new Date();
  await app.save();

  await WorkspaceActivity.create({
    workspaceId: workspace._id,
    actorId,
    actorName,
    action: "application.archived",
    summary: `Archived application "${app.name}"`,
    metadata: { applicationId: app._id.toString() },
  });

  await recordAuditEvent({
    workspaceId: workspace._id,
    applicationId: app._id,
    actorId,
    actorName,
    action: "application.archived",
    resource: "application",
    resourceId: app._id.toString(),
    severity: "warning",
    summary: `Archived application "${app.name}"`,
  });

  return app;
}

export async function restoreApplication(
  workspace: WorkspaceDocument,
  applicationId: string,
  actorId: string,
  actorName: string
) {
  const app = await resolveScopedApplication(workspace._id, applicationId);
  if (app.status === "active") {
    throw new BadRequestError("Application is already active");
  }

  app.status = "active";
  app.archivedAt = null;
  await app.save();

  await WorkspaceActivity.create({
    workspaceId: workspace._id,
    actorId,
    actorName,
    action: "application.restored",
    summary: `Restored application "${app.name}"`,
    metadata: { applicationId: app._id.toString() },
  });

  await recordAuditEvent({
    workspaceId: workspace._id,
    applicationId: app._id,
    actorId,
    actorName,
    action: "application.restored",
    resource: "application",
    resourceId: app._id.toString(),
    summary: `Restored archived application "${app.name}"`,
  });

  return app;
}

export async function deleteApplication(
  workspace: WorkspaceDocument,
  applicationId: string,
  actorId: string,
  actorName: string
): Promise<void> {
  const app = await resolveScopedApplication(workspace._id, applicationId);

  await Promise.all([
    ApplicationCredential.deleteMany({ applicationId: app._id, workspaceId: workspace._id }),
    ApplicationEnvironment.deleteMany({ applicationId: app._id, workspaceId: workspace._id }),
    Application.deleteOne({ _id: app._id, workspaceId: workspace._id }),
  ]);

  await WorkspaceActivity.create({
    workspaceId: workspace._id,
    actorId,
    actorName,
    action: "application.deleted",
    summary: `Permanently deleted application "${app.name}"`,
    metadata: { publicAppId: app.publicAppId },
  });

  await recordAuditEvent({
    workspaceId: workspace._id,
    actorId,
    actorName,
    action: "application.deleted",
    resource: "application",
    resourceId: app._id.toString(),
    severity: "critical",
    summary: `Permanently deleted application "${app.name}" (${app.publicAppId})`,
    metadata: { publicAppId: app.publicAppId, appName: app.name },
  });
}

export async function updateEnvironmentConfig(
  workspaceId: mongoose.Types.ObjectId,
  applicationId: string,
  environmentId: string,
  input: {
    healthCheckUrl?: string | null;
    healthCheckIntervalSec?: number;
    allowedOrigins?: string[];
  }
) {
  const app = await resolveScopedApplication(workspaceId, applicationId);
  if (!mongoose.Types.ObjectId.isValid(environmentId)) {
    throw new BadRequestError("Invalid environment ID");
  }

  const envDoc = await ApplicationEnvironment.findOne({
    _id: environmentId,
    applicationId: app._id,
    workspaceId,
  });

  if (!envDoc) {
    throw new NotFoundError("Application environment not found");
  }

  if (input.healthCheckUrl !== undefined) envDoc.healthCheckUrl = input.healthCheckUrl;
  if (input.healthCheckIntervalSec !== undefined) {
    envDoc.healthCheckIntervalSec = input.healthCheckIntervalSec;
  }
  if (input.allowedOrigins !== undefined) {
    envDoc.allowedOrigins = Array.from(
      new Set(input.allowedOrigins.map((o) => o.trim()).filter(Boolean))
    );
  }

  await envDoc.save();
  return serializeEnvironment(envDoc);
}

export async function createEnvironmentCredential(
  workspace: WorkspaceDocument,
  applicationId: string,
  environmentId: string,
  actorId: string,
  actorName: string,
  label?: string
) {
  const app = await resolveScopedApplication(workspace._id, applicationId);
  if (app.status === "archived") {
    throw new BadRequestError("Cannot generate credentials for an archived application");
  }
  if (!mongoose.Types.ObjectId.isValid(environmentId)) {
    throw new BadRequestError("Invalid environment ID");
  }

  const envDoc = await ApplicationEnvironment.findOne({
    _id: environmentId,
    applicationId: app._id,
    workspaceId: workspace._id,
  });

  if (!envDoc) {
    throw new NotFoundError("Application environment not found");
  }

  const keys = buildCredentialKeys(envDoc.name);
  const cred = await ApplicationCredential.create({
    workspaceId: workspace._id,
    applicationId: app._id,
    environmentId: envDoc._id,
    label: label?.trim() || `${envDoc.name} API key`,
    publicKey: keys.publicKey,
    secretHash: keys.secretHash,
    keyPrefix: keys.keyPrefix,
    lastFour: keys.lastFour,
    status: "active",
    createdBy: actorId,
  });

  await WorkspaceActivity.create({
    workspaceId: workspace._id,
    actorId,
    actorName,
    action: "credential.created",
    summary: `Generated new ${envDoc.name} API key for "${app.name}"`,
    metadata: { applicationId: app._id.toString(), environment: envDoc.name },
  });

  await recordAuditEvent({
    workspaceId: workspace._id,
    applicationId: app._id,
    actorId,
    actorName,
    action: "credential.created",
    resource: "credential",
    resourceId: cred._id.toString(),
    summary: `Generated new ${envDoc.name} API key (${cred.keyPrefix}••••${cred.lastFour}) for "${app.name}"`,
    metadata: { environment: envDoc.name, publicKey: cred.publicKey },
  });

  return {
    credential: serializeCredentialMetadata(cred),
    secretKey: keys.rawSecret,
  };
}

export async function rotateEnvironmentCredential(
  workspace: WorkspaceDocument,
  applicationId: string,
  credentialId: string,
  actorId: string,
  actorName: string
) {
  const app = await resolveScopedApplication(workspace._id, applicationId);
  if (!mongoose.Types.ObjectId.isValid(credentialId)) {
    throw new BadRequestError("Invalid credential ID");
  }

  const existing = await ApplicationCredential.findOne({
    _id: credentialId,
    applicationId: app._id,
    workspaceId: workspace._id,
  });

  if (!existing) {
    throw new NotFoundError("Credential not found");
  }
  if (existing.status === "revoked") {
    throw new BadRequestError("Cannot rotate an already revoked credential");
  }

  const envDoc = await ApplicationEnvironment.findById(existing.environmentId);
  if (!envDoc) {
    throw new NotFoundError("Environment not found");
  }

  existing.status = "revoked";
  existing.revokedAt = new Date();
  existing.revokedBy = new mongoose.Types.ObjectId(actorId);
  await existing.save();

  const keys = buildCredentialKeys(envDoc.name);
  const replacement = await ApplicationCredential.create({
    workspaceId: workspace._id,
    applicationId: app._id,
    environmentId: envDoc._id,
    label: existing.label,
    publicKey: keys.publicKey,
    secretHash: keys.secretHash,
    keyPrefix: keys.keyPrefix,
    lastFour: keys.lastFour,
    status: "active",
    createdBy: actorId,
  });

  await WorkspaceActivity.create({
    workspaceId: workspace._id,
    actorId,
    actorName,
    action: "credential.rotated",
    summary: `Rotated ${envDoc.name} API key for "${app.name}"`,
    metadata: { applicationId: app._id.toString(), environment: envDoc.name },
  });

  await recordAuditEvent({
    workspaceId: workspace._id,
    applicationId: app._id,
    actorId,
    actorName,
    action: "credential.rotated",
    resource: "credential",
    resourceId: replacement._id.toString(),
    severity: "warning",
    summary: `Rotated ${envDoc.name} API key for "${app.name}" (revoked ${existing.keyPrefix}••••${existing.lastFour})`,
    metadata: {
      environment: envDoc.name,
      revokedCredentialId: existing._id.toString(),
      newCredentialId: replacement._id.toString(),
    },
  });

  return {
    revokedCredentialId: existing._id.toString(),
    credential: serializeCredentialMetadata(replacement),
    secretKey: keys.rawSecret,
  };
}

export async function revokeEnvironmentCredential(
  workspace: WorkspaceDocument,
  applicationId: string,
  credentialId: string,
  actorId: string,
  actorName: string
) {
  const app = await resolveScopedApplication(workspace._id, applicationId);
  if (!mongoose.Types.ObjectId.isValid(credentialId)) {
    throw new BadRequestError("Invalid credential ID");
  }

  const cred = await ApplicationCredential.findOne({
    _id: credentialId,
    applicationId: app._id,
    workspaceId: workspace._id,
  });

  if (!cred) {
    throw new NotFoundError("Credential not found");
  }
  if (cred.status === "revoked") {
    throw new BadRequestError("Credential is already revoked");
  }

  cred.status = "revoked";
  cred.revokedAt = new Date();
  cred.revokedBy = new mongoose.Types.ObjectId(actorId);
  await cred.save();

  await WorkspaceActivity.create({
    workspaceId: workspace._id,
    actorId,
    actorName,
    action: "credential.revoked",
    summary: `Revoked API key (${cred.keyPrefix}••••${cred.lastFour}) for "${app.name}"`,
    metadata: { applicationId: app._id.toString() },
  });

  await recordAuditEvent({
    workspaceId: workspace._id,
    applicationId: app._id,
    actorId,
    actorName,
    action: "credential.revoked",
    resource: "credential",
    resourceId: cred._id.toString(),
    severity: "warning",
    summary: `Revoked API key (${cred.keyPrefix}••••${cred.lastFour}) for "${app.name}"`,
    metadata: { publicKey: cred.publicKey },
  });

  return serializeCredentialMetadata(cred);
}

export async function updateApplicationManagementConfig(
  workspace: WorkspaceDocument,
  applicationId: string,
  actorId: string,
  actorName: string,
  input: {
    managementWebhookUrl: string | null;
    rotateSecret?: boolean;
  }
) {
  if (!mongoose.Types.ObjectId.isValid(applicationId)) {
    throw new BadRequestError("Invalid application ID");
  }
  const app = await Application.findOne({ _id: applicationId, workspaceId: workspace._id }).select(
    "+managementSigningSecret"
  );
  if (!app) {
    throw new NotFoundError("Application not found in this workspace");
  }

  app.managementWebhookUrl = input.managementWebhookUrl;
  let newSigningSecret: string | null = null;

  if (input.managementWebhookUrl && (!app.managementSigningSecret || input.rotateSecret)) {
    newSigningSecret = `whsec_${generateRandomToken(24)}`;
    app.managementSigningSecret = newSigningSecret;
  }

  if (!input.managementWebhookUrl) {
    app.managementSigningSecret = null;
  }

  await app.save();

  await WorkspaceActivity.create({
    workspaceId: workspace._id,
    actorId,
    actorName,
    action: "application.management_updated",
    summary: input.managementWebhookUrl
      ? `Configured management webhook for "${app.name}"`
      : `Disabled management webhook for "${app.name}"`,
    metadata: { applicationId: app._id.toString() },
  });

  await recordAuditEvent({
    workspaceId: workspace._id,
    applicationId: app._id,
    actorId,
    actorName,
    action: "integration.management_webhook_updated",
    resource: "integration",
    resourceId: app._id.toString(),
    severity: "warning",
    summary: input.managementWebhookUrl
      ? `Updated app user management webhook for "${app.name}"`
      : `Disabled app user management webhook for "${app.name}"`,
    metadata: { configured: Boolean(app.managementWebhookUrl), rotatedSecret: Boolean(newSigningSecret) },
  });

  return {
    configured: Boolean(app.managementWebhookUrl),
    webhookUrl: app.managementWebhookUrl,
    ...(newSigningSecret ? { signingSecret: newSigningSecret } : {}),
  };
}
