import mongoose from "mongoose";
import { env } from "../config/env.js";
import { WORKSPACE_ROLE_PERMISSIONS } from "../config/rbac.js";
import { Application } from "../models/Application.js";
import { ApplicationCredential } from "../models/ApplicationCredential.js";
import { ApplicationEnvironment } from "../models/ApplicationEnvironment.js";
import { AuditLog } from "../models/AuditLog.js";
import { LoginEvent } from "../models/LoginEvent.js";
import { Session } from "../models/Session.js";
import { User } from "../models/User.js";
import { WorkspaceMember } from "../models/WorkspaceMember.js";
import { BadRequestError, NotFoundError } from "../utils/AppError.js";
import { recordAuditEvent } from "./audit.service.js";

const STALE_CREDENTIAL_DAYS = 90;

export async function getWorkspaceSecurityOverview(
  workspaceId: mongoose.Types.ObjectId,
  currentSessionId?: string
) {
  const members = await WorkspaceMember.find({ workspaceId }).select("userId role").lean();
  const memberUserIds = members.map((m) => m.userId);
  const roleMap = new Map(members.map((m) => [m.userId.toString(), m.role]));

  const users = await User.find({ _id: { $in: memberUserIds } })
    .select("_id name email emailVerifiedAt status lastLoginAt")
    .lean();
  const userMap = new Map(users.map((u) => [u._id.toString(), u]));
  const memberEmails = users.map((u) => u.email);

  const now = new Date();
  const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  const twentyFourHoursAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);

  const [
    activeSessions,
    recentLogins,
    apps,
    environments,
    credentials,
    audit24hCount,
    auditTotalCount,
    blocked7dCount,
    suspicious7dCount,
  ] = await Promise.all([
    Session.find({
      userId: { $in: memberUserIds },
      revokedAt: null,
      expiresAt: { $gt: now },
    })
      .sort({ lastUsedAt: -1 })
      .limit(50)
      .lean(),
    LoginEvent.find({ email: { $in: memberEmails } })
      .sort({ createdAt: -1 })
      .limit(40)
      .lean(),
    Application.find({ workspaceId }).select("_id name status").lean(),
    ApplicationEnvironment.find({ workspaceId }).select("_id name").lean(),
    ApplicationCredential.find({ workspaceId })
      .select("applicationId environmentId label publicKey keyPrefix lastFour status lastUsedAt revokedAt createdAt")
      .sort({ createdAt: -1 })
      .lean(),
    AuditLog.countDocuments({ workspaceId, createdAt: { $gte: twentyFourHoursAgo } }),
    AuditLog.countDocuments({ workspaceId }),
    AuditLog.countDocuments({
      workspaceId,
      outcome: { $in: ["failure", "blocked"] },
      createdAt: { $gte: sevenDaysAgo },
    }),
    AuditLog.countDocuments({
      workspaceId,
      severity: { $in: ["warning", "critical"] },
      createdAt: { $gte: sevenDaysAgo },
    }),
  ]);

  const appMap = new Map(apps.map((a) => [a._id.toString(), a.name]));
  const envMap = new Map(environments.map((e) => [e._id.toString(), e.name]));

  const activeCredentials = credentials.filter((c) => c.status === "active");
  const staleCredentials = activeCredentials.filter(
    (c) => (now.getTime() - new Date(c.createdAt).getTime()) / (1000 * 60 * 60 * 24) >= STALE_CREDENTIAL_DAYS
  );
  const verifiedMembersCount = users.filter((u) => Boolean(u.emailVerifiedAt)).length;

  return {
    summary: {
      auditEvents24h: audit24hCount,
      auditEventsTotal: auditTotalCount,
      blockedOrFailed7d: blocked7dCount,
      suspiciousEvents7d: suspicious7dCount,
      activeSessionsCount: activeSessions.length,
      activeCredentialsCount: activeCredentials.length,
      staleCredentialsCount: staleCredentials.length,
      verifiedMembersCount,
      totalMembersCount: users.length,
    },
    posture: {
      httpOnlyCookies: true,
      tlsCookieSecure: env.isProduction,
      rateLimitingEnabled: true,
      helmetHeadersEnabled: true,
      rbacEnforced: true,
      immutableAuditLogs: true,
    },
    activeSessions: activeSessions.map((s) => {
      const owner = userMap.get(s.userId.toString());
      return {
        id: s._id.toString(),
        userId: s.userId.toString(),
        userName: owner?.name ?? "Member",
        userEmail: owner?.email ?? "",
        role: roleMap.get(s.userId.toString()) ?? "member",
        ipAddress: s.ipAddress,
        userAgent: s.userAgent,
        lastUsedAt: s.lastUsedAt,
        expiresAt: s.expiresAt,
        createdAt: s.createdAt,
        isCurrentSession: Boolean(currentSessionId && s._id.toString() === currentSessionId),
      };
    }),
    loginHistory: recentLogins.map((ev) => ({
      id: ev._id.toString(),
      email: ev.email,
      outcome: ev.outcome,
      failureReason: ev.failureReason,
      ipAddress: ev.ipAddress,
      userAgent: ev.userAgent,
      isSuspicious: ev.isSuspicious,
      suspiciousReason: ev.suspiciousReason,
      createdAt: ev.createdAt,
    })),
    credentials: credentials.map((c) => ({
      id: c._id.toString(),
      applicationId: c.applicationId.toString(),
      applicationName: appMap.get(c.applicationId.toString()) ?? "Application",
      environment: envMap.get(c.environmentId.toString()) ?? "production",
      label: c.label,
      publicKey: c.publicKey,
      maskedSecret: `${c.keyPrefix}${"•".repeat(12)}${c.lastFour}`,
      status: c.status,
      ageDays: Math.max(
        0,
        Math.floor((now.getTime() - new Date(c.createdAt).getTime()) / (1000 * 60 * 60 * 24))
      ),
      lastUsedAt: c.lastUsedAt,
      revokedAt: c.revokedAt,
      createdAt: c.createdAt,
    })),
    rbacMatrix: WORKSPACE_ROLE_PERMISSIONS,
  };
}

export async function revokeWorkspaceMemberSession(
  workspaceId: mongoose.Types.ObjectId,
  sessionId: string,
  actorId: string,
  actorName: string,
  actorEmail: string
): Promise<{ revoked: boolean }> {
  if (!mongoose.Types.ObjectId.isValid(sessionId)) {
    throw new BadRequestError("Invalid sessionId");
  }

  const session = await Session.findOne({ _id: sessionId, revokedAt: null });
  if (!session) {
    throw new NotFoundError("Active session not found");
  }

  const membership = await WorkspaceMember.findOne({
    workspaceId,
    userId: session.userId,
  }).lean();

  if (!membership) {
    throw new NotFoundError("Session does not belong to a member of this workspace");
  }

  session.revokedAt = new Date();
  await session.save();

  const targetUser = await User.findById(session.userId).select("email name").lean();

  await recordAuditEvent({
    workspaceId,
    actorId,
    actorEmail,
    actorName,
    action: "session.revoked_by_admin",
    resource: "auth_session",
    resourceId: sessionId,
    outcome: "success",
    severity: "warning",
    summary: `Revoked active session for ${targetUser?.email ?? session.userId.toString()}`,
    metadata: {
      targetUserId: session.userId.toString(),
      targetUserEmail: targetUser?.email ?? null,
      sessionIp: session.ipAddress,
    },
  });

  return { revoked: true };
}
