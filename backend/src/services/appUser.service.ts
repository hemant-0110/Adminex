import crypto from "node:crypto";
import mongoose from "mongoose";
import { Application } from "../models/Application.js";
import { ApplicationEvent } from "../models/ApplicationEvent.js";
import {
  ExternalAppUser,
  type ExternalUserStatus,
} from "../models/ExternalAppUser.js";
import {
  ExternalUserAction,
  type ExternalUserAdminAction,
} from "../models/ExternalUserAction.js";
import { type WorkspaceDocument } from "../models/Workspace.js";
import { WorkspaceActivity } from "../models/WorkspaceActivity.js";
import { AppError, BadRequestError, NotFoundError } from "../utils/AppError.js";
import { recordAuditEvent } from "./audit.service.js";

export async function listExternalAppUsers(
  workspaceId: mongoose.Types.ObjectId,
  filters: {
    applicationId?: string;
    status?: ExternalUserStatus;
    search?: string;
    page: number;
    limit: number;
  }
) {
  const apps = await Application.find({ workspaceId }).select(
    "_id name publicAppId managementWebhookUrl"
  );
  const appMap = new Map(apps.map((a) => [a._id.toString(), a]));

  const query: Record<string, unknown> = { workspaceId };

  if (filters.applicationId) {
    if (!mongoose.Types.ObjectId.isValid(filters.applicationId)) {
      throw new BadRequestError("Invalid applicationId filter");
    }
    query.applicationId = new mongoose.Types.ObjectId(filters.applicationId);
  }
  if (filters.status) {
    query.status = filters.status;
  }
  if (filters.search?.trim()) {
    const escaped = filters.search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    query.$or = [
      { displayName: { $regex: escaped, $options: "i" } },
      { email: { $regex: escaped, $options: "i" } },
      { externalUserId: { $regex: escaped, $options: "i" } },
    ];
  }

  const skip = (filters.page - 1) * filters.limit;

  const [total, users] = await Promise.all([
    ExternalAppUser.countDocuments(query),
    ExternalAppUser.find(query)
      .sort({ lastActivityAt: -1, createdAt: -1 })
      .skip(skip)
      .limit(filters.limit),
  ]);

  return {
    users: users.map((u) => {
      const app = appMap.get(u.applicationId.toString());
      return {
        id: u._id.toString(),
        applicationId: u.applicationId.toString(),
        applicationName: app?.name ?? "Application",
        publicAppId: app?.publicAppId ?? "",
        managementConfigured: Boolean(app?.managementWebhookUrl),
        environment: u.environment,
        externalUserId: u.externalUserId,
        displayName: u.displayName,
        email: u.email,
        status: u.status,
        registeredAt: u.registeredAt,
        lastActivityAt: u.lastActivityAt,
        sessionsRevokedAt: u.sessionsRevokedAt,
      };
    }),
    pagination: {
      page: filters.page,
      limit: filters.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / filters.limit)),
    },
    applications: apps.map((a) => ({
      id: a._id.toString(),
      name: a.name,
      managementConfigured: Boolean(a.managementWebhookUrl),
    })),
  };
}

export async function getExternalAppUserDetail(
  workspaceId: mongoose.Types.ObjectId,
  appUserId: string
) {
  if (!mongoose.Types.ObjectId.isValid(appUserId)) {
    throw new BadRequestError("Invalid appUserId");
  }

  const user = await ExternalAppUser.findOne({ _id: appUserId, workspaceId });
  if (!user) {
    throw new NotFoundError("Connected application user not found");
  }

  const [app, events, adminActions] = await Promise.all([
    Application.findById(user.applicationId).select(
      "_id name publicAppId managementWebhookUrl"
    ),
    ApplicationEvent.find({
      workspaceId,
      applicationId: user.applicationId,
      externalUserId: user.externalUserId,
    })
      .sort({ recordedAt: -1 })
      .limit(20),
    ExternalUserAction.find({
      workspaceId,
      externalAppUserId: user._id,
    })
      .sort({ createdAt: -1 })
      .limit(20),
  ]);

  return {
    user: {
      id: user._id.toString(),
      applicationId: user.applicationId.toString(),
      applicationName: app?.name ?? "Application",
      publicAppId: app?.publicAppId ?? "",
      managementConfigured: Boolean(app?.managementWebhookUrl),
      environment: user.environment,
      externalUserId: user.externalUserId,
      displayName: user.displayName,
      email: user.email,
      status: user.status,
      metadata: user.metadata,
      registeredAt: user.registeredAt,
      lastActivityAt: user.lastActivityAt,
      sessionsRevokedAt: user.sessionsRevokedAt,
    },
    recentEvents: events.map((ev) => ({
      id: ev._id.toString(),
      name: ev.name,
      properties: ev.properties,
      environment: ev.environment,
      recordedAt: ev.recordedAt,
    })),
    adminActions: adminActions.map((act) => ({
      id: act._id.toString(),
      action: act.action,
      actorName: act.actorName,
      reason: act.reason,
      webhookStatus: act.webhookStatus,
      createdAt: act.createdAt,
    })),
  };
}

export async function executeExternalUserAction(
  workspace: WorkspaceDocument,
  appUserId: string,
  action: ExternalUserAdminAction,
  actorId: string,
  actorName: string,
  reason?: string
) {
  if (!mongoose.Types.ObjectId.isValid(appUserId)) {
    throw new BadRequestError("Invalid appUserId");
  }

  const extUser = await ExternalAppUser.findOne({
    _id: appUserId,
    workspaceId: workspace._id,
  });
  if (!extUser) {
    throw new NotFoundError("Connected application user not found");
  }

  const app = await Application.findOne({
    _id: extUser.applicationId,
    workspaceId: workspace._id,
  }).select("+managementSigningSecret");

  if (!app) {
    throw new NotFoundError("Parent application not found");
  }
  if (!app.managementWebhookUrl || !app.managementSigningSecret) {
    throw new BadRequestError(
      `Application "${app.name}" has not configured a secure management webhook endpoint`
    );
  }

  const payload = JSON.stringify({
    action,
    publicAppId: app.publicAppId,
    environment: extUser.environment,
    externalUserId: extUser.externalUserId,
    reason: reason?.trim() || null,
    requestedBy: actorName,
    timestamp: new Date().toISOString(),
  });

  const signature = crypto
    .createHmac("sha256", app.managementSigningSecret)
    .update(payload)
    .digest("hex");

  let responseStatus = 0;
  try {
    const response = await fetch(app.managementWebhookUrl, {
      method: "POST",
      signal: AbortSignal.timeout(8000),
      headers: {
        "Content-Type": "application/json",
        "X-Adminex-Signature": `sha256=${signature}`,
        "X-Adminex-App-Id": app.publicAppId,
      },
      body: payload,
    });
    responseStatus = response.status;
    if (!response.ok) {
      throw new AppError(
        `Connected application management webhook rejected action (HTTP ${response.status})`,
        502,
        "MANAGEMENT_WEBHOOK_REJECTED"
      );
    }
  } catch (err) {
    if (err instanceof AppError) {
      throw err;
    }
    throw new AppError(
      `Unable to reach management webhook for "${app.name}": ${
        err instanceof Error ? err.message : "Network error"
      }`,
      502,
      "MANAGEMENT_WEBHOOK_UNREACHABLE"
    );
  }

  if (action === "suspend") {
    extUser.status = "suspended";
  } else if (action === "reactivate") {
    extUser.status = "active";
  } else if (action === "revoke_sessions") {
    extUser.sessionsRevokedAt = new Date();
  }
  await extUser.save();

  const [actionLog] = await Promise.all([
    ExternalUserAction.create({
      workspaceId: workspace._id,
      applicationId: app._id,
      externalAppUserId: extUser._id,
      externalUserId: extUser.externalUserId,
      actorId,
      actorName,
      action,
      reason: reason?.trim() || null,
      webhookStatus: responseStatus,
    }),
    WorkspaceActivity.create({
      workspaceId: workspace._id,
      actorId,
      actorName,
      action: `app_user.${action}`,
      summary: `${action.replace("_", " ")} executed for ${extUser.displayName} (${extUser.externalUserId}) on "${app.name}"`,
      metadata: {
        applicationId: app._id.toString(),
        externalUserId: extUser.externalUserId,
      },
    }),
    recordAuditEvent({
      workspaceId: workspace._id,
      applicationId: app._id,
      actorId,
      actorName,
      action: `app_user.${action}`,
      resource: "external_user",
      resourceId: extUser._id.toString(),
      severity: action === "suspend" ? "warning" : "info",
      summary: `Executed "${action}" on external user ${extUser.displayName} (${extUser.externalUserId}) for "${app.name}"`,
      metadata: {
        externalUserId: extUser.externalUserId,
        reason: reason?.trim() || null,
        webhookStatus: responseStatus,
      },
    }),
  ]);

  return {
    user: {
      id: extUser._id.toString(),
      status: extUser.status,
      sessionsRevokedAt: extUser.sessionsRevokedAt,
    },
    actionLog: {
      id: actionLog._id.toString(),
      action: actionLog.action,
      webhookStatus: actionLog.webhookStatus,
      createdAt: actionLog.createdAt,
    },
  };
}
