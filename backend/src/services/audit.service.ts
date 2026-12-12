import mongoose from "mongoose";
import { Application } from "../models/Application.js";
import { AuditLog, type AuditOutcome, type AuditSeverity } from "../models/AuditLog.js";
import { LoginEvent, type LoginEventOutcome } from "../models/LoginEvent.js";
import { User } from "../models/User.js";
import { WorkspaceMember } from "../models/WorkspaceMember.js";
import { getRequestContext } from "../utils/requestContext.js";
import { emitWorkspaceNotification } from "./notification.service.js";

const SENSITIVE_KEY_PATTERN = /password|secret|token|apikey|authorization|private|hash/i;

export function scrubAuditMetadata(input: unknown): Record<string, unknown> {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return {};
  }
  const clean: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(input as Record<string, unknown>)) {
    if (SENSITIVE_KEY_PATTERN.test(key)) {
      clean[key] = "[REDACTED]";
    } else if (val && typeof val === "object" && !Array.isArray(val) && !(val instanceof Date)) {
      clean[key] = scrubAuditMetadata(val);
    } else {
      clean[key] = val;
    }
  }
  return clean;
}

export interface RecordAuditInput {
  workspaceId: mongoose.Types.ObjectId | string;
  applicationId?: mongoose.Types.ObjectId | string | null;
  actorId?: mongoose.Types.ObjectId | string | null;
  actorEmail?: string;
  actorName: string;
  action: string;
  resource: string;
  resourceId?: string | null;
  outcome?: AuditOutcome;
  severity?: AuditSeverity;
  summary: string;
  metadata?: Record<string, unknown>;
}

export async function recordAuditEvent(input: RecordAuditInput): Promise<void> {
  try {
    const reqCtx = getRequestContext();
    let actorEmail = input.actorEmail?.trim().toLowerCase();

    if (!actorEmail && input.actorId && mongoose.Types.ObjectId.isValid(String(input.actorId))) {
      const user = await User.findById(input.actorId).select("email").lean();
      if (user?.email) {
        actorEmail = user.email;
      }
    }

    await AuditLog.create({
      workspaceId: input.workspaceId,
      applicationId:
        input.applicationId && mongoose.Types.ObjectId.isValid(String(input.applicationId))
          ? input.applicationId
          : null,
      actorId:
        input.actorId && mongoose.Types.ObjectId.isValid(String(input.actorId))
          ? input.actorId
          : null,
      actorEmail: actorEmail || "system",
      actorName: input.actorName.slice(0, 120) || "System",
      action: input.action.slice(0, 120),
      resource: input.resource.slice(0, 80),
      resourceId: input.resourceId ? String(input.resourceId).slice(0, 120) : null,
      outcome: input.outcome ?? "success",
      severity: input.severity ?? "info",
      summary: input.summary.slice(0, 400),
      metadata: scrubAuditMetadata(input.metadata ?? {}),
      requestContext: {
        ipAddress: reqCtx.ipAddress,
        userAgent: reqCtx.userAgent,
        requestId: reqCtx.requestId,
      },
    });
  } catch {
    // Non-blocking fallback so audit persistence issues never break core auth or error responses
  }
}

export async function recordUserWorkspaceAuditEvents(
  userId: mongoose.Types.ObjectId | string,
  actorName: string,
  actorEmail: string,
  event: Omit<RecordAuditInput, "workspaceId" | "actorId" | "actorName" | "actorEmail">
): Promise<void> {
  const memberships = await WorkspaceMember.find({ userId }).select("workspaceId").lean();
  await Promise.all(
    memberships.map((m) =>
      recordAuditEvent({
        ...event,
        workspaceId: m.workspaceId,
        actorId: userId,
        actorName,
        actorEmail,
      })
    )
  );
}

export async function recordLoginAttempt(input: {
  userId: mongoose.Types.ObjectId | null;
  email: string;
  actorName: string;
  outcome: LoginEventOutcome;
  failureReason?: string | null;
  ipAddress: string;
  userAgent: string;
}): Promise<{ isSuspicious: boolean; suspiciousReason: string | null }> {
  const normalizedEmail = input.email.trim().toLowerCase();
  const reqCtx = getRequestContext();

  let isSuspicious = false;
  let suspiciousReason: string | null = null;

  if (input.outcome === "failed" || input.outcome === "blocked") {
    const windowStart = new Date(Date.now() - 15 * 60 * 1000);
    const recentFailures = await LoginEvent.countDocuments({
      email: normalizedEmail,
      outcome: { $in: ["failed", "blocked"] },
      createdAt: { $gte: windowStart },
    });

    if (recentFailures >= 2) {
      isSuspicious = true;
      suspiciousReason = `${recentFailures + 1} failed login attempts within 15 minutes`;
    }
  } else if (input.userId) {
    const priorLogins = await LoginEvent.find({
      userId: input.userId,
      outcome: "success",
    })
      .sort({ createdAt: -1 })
      .limit(10)
      .select("ipAddress userAgent")
      .lean();

    if (priorLogins.length > 0) {
      const seenBefore = priorLogins.some(
        (prev) => prev.ipAddress === input.ipAddress && prev.userAgent === input.userAgent
      );
      if (!seenBefore) {
        isSuspicious = true;
        suspiciousReason = `Sign-in from new client/IP (${input.ipAddress})`;
      }
    }
  }

  await LoginEvent.create({
    userId: input.userId,
    email: normalizedEmail,
    outcome: input.outcome,
    failureReason: input.failureReason ?? null,
    ipAddress: input.ipAddress.slice(0, 64),
    userAgent: input.userAgent.slice(0, 300),
    requestId: reqCtx.requestId,
    isSuspicious,
    suspiciousReason,
  });

  if (input.userId) {
    await recordUserWorkspaceAuditEvents(input.userId, input.actorName, normalizedEmail, {
      action:
        input.outcome === "success"
          ? "user.login"
          : input.outcome === "blocked"
            ? "user.login_blocked"
            : "user.login_failed",
      resource: "auth_session",
      resourceId: input.userId.toString(),
      outcome: input.outcome === "failed" ? "failure" : input.outcome,
      severity: isSuspicious
        ? input.outcome === "success"
          ? "warning"
          : "critical"
        : input.outcome === "success"
          ? "info"
          : "warning",
      summary:
        input.outcome === "success"
          ? `User ${normalizedEmail} signed in${isSuspicious ? " from unrecognized IP/client" : ""}`
          : `Failed sign-in attempt for ${normalizedEmail}: ${input.failureReason ?? "invalid credentials"}`,
      metadata: {
        ipAddress: input.ipAddress,
        isSuspicious,
        suspiciousReason,
      },
    });

    if (isSuspicious && suspiciousReason) {
      await recordUserWorkspaceAuditEvents(input.userId, input.actorName, normalizedEmail, {
        action: "security.suspicious_activity",
        resource: "security",
        resourceId: input.userId.toString(),
        outcome: input.outcome === "success" ? "success" : "blocked",
        severity: input.outcome === "success" ? "warning" : "critical",
        summary: `Suspicious authentication activity: ${suspiciousReason}`,
        metadata: {
          email: normalizedEmail,
          ipAddress: input.ipAddress,
          suspiciousReason,
        },
      });

      const memberships = await WorkspaceMember.find({ userId: input.userId })
        .select("workspaceId")
        .lean();
      await Promise.all(
        memberships.map(async (m) => {
          await emitWorkspaceNotification({
            workspaceId: m.workspaceId,
            category: "security_event",
            severity: input.outcome === "success" ? "warning" : "critical",
            title: `Suspicious Security Activity: ${normalizedEmail}`,
            message: `${suspiciousReason} (IP: ${input.ipAddress}).`,
          });
          const { dispatchAutomationTrigger } = await import("./automation.service.js");
          await dispatchAutomationTrigger(m.workspaceId, "security.suspicious_activity", {
            email: normalizedEmail,
            ipAddress: input.ipAddress,
            suspiciousReason,
            outcome: input.outcome,
          });
        })
      );
    }
  }

  return { isSuspicious, suspiciousReason };
}

export async function queryWorkspaceAuditLogs(
  workspaceId: mongoose.Types.ObjectId,
  filters: {
    page?: number;
    limit?: number;
    action?: string;
    resource?: string;
    outcome?: AuditOutcome;
    severity?: AuditSeverity;
    applicationId?: string;
    search?: string;
  }
) {
  const page = Math.max(1, filters.page ?? 1);
  const limit = Math.min(100, Math.max(1, filters.limit ?? 25));

  const query: Record<string, unknown> = { workspaceId };
  if (filters.action) query.action = filters.action;
  if (filters.resource) query.resource = filters.resource;
  if (filters.outcome) query.outcome = filters.outcome;
  if (filters.severity) query.severity = filters.severity;
  if (filters.applicationId && mongoose.Types.ObjectId.isValid(filters.applicationId)) {
    query.applicationId = new mongoose.Types.ObjectId(filters.applicationId);
  }
  if (filters.search) {
    const regex = new RegExp(filters.search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
    query.$or = [
      { actorName: regex },
      { actorEmail: regex },
      { action: regex },
      { resource: regex },
      { summary: regex },
    ];
  }

  const [logs, total, distinctActions, distinctResources, apps] = await Promise.all([
    AuditLog.find(query)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    AuditLog.countDocuments(query),
    AuditLog.distinct("action", { workspaceId }),
    AuditLog.distinct("resource", { workspaceId }),
    Application.find({ workspaceId }).select("_id name").lean(),
  ]);

  const appMap = new Map(apps.map((a) => [a._id.toString(), a.name]));

  return {
    logs: logs.map((entry) => ({
      id: entry._id.toString(),
      workspaceId: entry.workspaceId.toString(),
      applicationId: entry.applicationId ? entry.applicationId.toString() : null,
      applicationName: entry.applicationId
        ? (appMap.get(entry.applicationId.toString()) ?? "Application")
        : null,
      actorId: entry.actorId ? entry.actorId.toString() : null,
      actorName: entry.actorName,
      actorEmail: entry.actorEmail,
      action: entry.action,
      resource: entry.resource,
      resourceId: entry.resourceId,
      outcome: entry.outcome,
      severity: entry.severity,
      summary: entry.summary,
      metadata: entry.metadata ?? {},
      requestContext: entry.requestContext,
      createdAt: entry.createdAt,
    })),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
    facets: {
      actions: distinctActions.sort(),
      resources: distinctResources.sort(),
      applications: apps.map((a) => ({ id: a._id.toString(), name: a.name })),
    },
  };
}
