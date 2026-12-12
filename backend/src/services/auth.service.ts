import bcrypt from "bcryptjs";
import jwt, { type SignOptions } from "jsonwebtoken";
import { env } from "../config/env.js";
import { WORKSPACE_ROLE_PERMISSIONS, type WorkspaceRole } from "../config/rbac.js";
import { Session } from "../models/Session.js";
import { User, type UserDocument } from "../models/User.js";
import { Workspace } from "../models/Workspace.js";
import { WorkspaceActivity } from "../models/WorkspaceActivity.js";
import { WorkspaceMember } from "../models/WorkspaceMember.js";
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
} from "../utils/AppError.js";
import { generateRandomToken, hashToken, parseDurationToMs } from "../utils/crypto.js";
import {
  sendPasswordResetEmail,
  sendVerificationEmail,
  type EmailDispatchResult,
} from "./email.service.js";
import {
  recordAuditEvent,
  recordLoginAttempt,
  recordUserWorkspaceAuditEvents,
} from "./audit.service.js";

const BCRYPT_ROUNDS = 12;

export interface SessionContextMeta {
  userAgent: string;
  ipAddress: string;
}

export interface WorkspaceSummary {
  id: string;
  name: string;
  slug: string;
  type: "personal" | "organization";
  planTier: string;
  role: WorkspaceRole;
  permissions: readonly string[];
  ownerId: string;
  createdAt: Date;
}

export interface PublicUserProfile {
  id: string;
  name: string;
  email: string;
  avatarUrl: string | null;
  status: string;
  emailVerifiedAt: Date | null;
  lastLoginAt: Date | null;
  createdAt: Date;
}

function serializeUser(user: UserDocument): PublicUserProfile {
  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    avatarUrl: user.avatarUrl,
    status: user.status,
    emailVerifiedAt: user.emailVerifiedAt,
    lastLoginAt: user.lastLoginAt,
    createdAt: user.createdAt,
  };
}

function slugifyWorkspaceName(name: string): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
  const suffix = generateRandomToken(3);
  return `${base || "workspace"}-${suffix}`;
}

function signAccessToken(userId: string, sessionId: string, email: string): string {
  return jwt.sign(
    {
      sub: userId,
      sid: sessionId,
      email,
      type: "access",
    },
    env.jwtAccessSecret,
    { expiresIn: env.JWT_ACCESS_EXPIRES_IN } as SignOptions
  );
}

function signRefreshToken(userId: string, sessionId: string): string {
  return jwt.sign(
    {
      sub: userId,
      sid: sessionId,
      type: "refresh",
    },
    env.jwtRefreshSecret,
    { expiresIn: env.JWT_REFRESH_EXPIRES_IN } as SignOptions
  );
}

async function createSessionWithTokens(
  user: UserDocument,
  meta: SessionContextMeta
): Promise<{ sessionId: string; accessToken: string; refreshToken: string }> {
  const refreshExpiresMs = parseDurationToMs(env.JWT_REFRESH_EXPIRES_IN, 7 * 24 * 60 * 60 * 1000);
  const expiresAt = new Date(Date.now() + refreshExpiresMs);

  const placeholderHash = hashToken(generateRandomToken(32));
  const session = await Session.create({
    userId: user._id,
    refreshTokenHash: placeholderHash,
    userAgent: meta.userAgent.slice(0, 300) || "Unknown client",
    ipAddress: meta.ipAddress.slice(0, 64) || "unknown",
    expiresAt,
    lastUsedAt: new Date(),
  });

  const sessionId = session._id.toString();
  const userId = user._id.toString();
  const accessToken = signAccessToken(userId, sessionId, user.email);
  const refreshToken = signRefreshToken(userId, sessionId);

  session.refreshTokenHash = hashToken(refreshToken);
  await session.save();

  return { sessionId, accessToken, refreshToken };
}

export async function getUserWorkspaces(userId: string): Promise<WorkspaceSummary[]> {
  const memberships = await WorkspaceMember.find({ userId }).sort({ createdAt: 1 });
  if (memberships.length === 0) {
    return [];
  }

  const workspaceIds = memberships.map((m) => m.workspaceId);
  const workspaces = await Workspace.find({ _id: { $in: workspaceIds } });
  const workspaceMap = new Map(workspaces.map((w) => [w._id.toString(), w]));

  const summaries: WorkspaceSummary[] = [];
  for (const membership of memberships) {
    const ws = workspaceMap.get(membership.workspaceId.toString());
    if (!ws) continue;
    const role = membership.role as WorkspaceRole;
    summaries.push({
      id: ws._id.toString(),
      name: ws.name,
      slug: ws.slug,
      type: ws.type,
      planTier: ws.planTier,
      role,
      permissions: WORKSPACE_ROLE_PERMISSIONS[role],
      ownerId: ws.ownerId.toString(),
      createdAt: ws.createdAt,
    });
  }

  return summaries;
}

export async function registerUser(
  input: { name: string; email: string; password: string; workspaceName?: string },
  meta: SessionContextMeta
): Promise<{
  user: PublicUserProfile;
  workspaces: WorkspaceSummary[];
  accessToken: string;
  refreshToken: string;
  emailDelivery: EmailDispatchResult;
}> {
  const normalizedEmail = input.email.trim().toLowerCase();
  const existing = await User.findOne({ email: normalizedEmail }).select("_id");
  if (existing) {
    throw new ConflictError("An account with this email already exists");
  }

  const passwordHash = await bcrypt.hash(input.password, BCRYPT_ROUNDS);
  const rawVerificationToken = generateRandomToken(32);
  const verificationTokenHash = hashToken(rawVerificationToken);
  const verificationExpiry = new Date(Date.now() + 24 * 60 * 60 * 1000);

  const user = await User.create({
    name: input.name.trim(),
    email: normalizedEmail,
    passwordHash,
    status: "pending_verification",
    lastLoginAt: new Date(),
    emailVerificationTokenHash: verificationTokenHash,
    emailVerificationExpiresAt: verificationExpiry,
  });

  const personalWorkspaceName =
    input.workspaceName?.trim() || `${user.name.split(" ")[0] || "Personal"}'s Workspace`;

  const workspace = await Workspace.create({
    name: personalWorkspaceName,
    slug: slugifyWorkspaceName(personalWorkspaceName),
    type: "personal",
    ownerId: user._id,
    planTier: "free",
  });

  await WorkspaceMember.create({
    workspaceId: workspace._id,
    userId: user._id,
    role: "owner",
    invitedBy: null,
  });

  await WorkspaceActivity.create({
    workspaceId: workspace._id,
    actorId: user._id,
    actorName: user.name,
    action: "workspace.created",
    summary: `Created personal workspace "${workspace.name}"`,
  });

  await recordAuditEvent({
    workspaceId: workspace._id,
    actorId: user._id,
    actorEmail: user.email,
    actorName: user.name,
    action: "workspace.created",
    resource: "workspace",
    resourceId: workspace._id.toString(),
    summary: `Created personal workspace "${workspace.name}" on account registration`,
  });

  const { accessToken, refreshToken } = await createSessionWithTokens(user, meta);
  const emailDelivery = await sendVerificationEmail(user.email, user.name, rawVerificationToken);
  const workspaces = await getUserWorkspaces(user._id.toString());

  return {
    user: serializeUser(user),
    workspaces,
    accessToken,
    refreshToken,
    emailDelivery,
  };
}

export async function loginUser(
  input: { email: string; password: string },
  meta: SessionContextMeta
): Promise<{
  user: PublicUserProfile;
  workspaces: WorkspaceSummary[];
  accessToken: string;
  refreshToken: string;
}> {
  const normalizedEmail = input.email.trim().toLowerCase();
  const user = await User.findOne({ email: normalizedEmail }).select("+passwordHash");

  if (!user) {
    await recordLoginAttempt({
      userId: null,
      email: normalizedEmail,
      actorName: normalizedEmail,
      outcome: "failed",
      failureReason: "Unknown account email",
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });
    throw new UnauthorizedError("Invalid email or password");
  }

  const passwordMatches = await bcrypt.compare(input.password, user.passwordHash);
  if (!passwordMatches) {
    await recordLoginAttempt({
      userId: user._id,
      email: user.email,
      actorName: user.name,
      outcome: "failed",
      failureReason: "Incorrect password",
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });
    throw new UnauthorizedError("Invalid email or password");
  }

  if (user.status === "suspended") {
    await recordLoginAttempt({
      userId: user._id,
      email: user.email,
      actorName: user.name,
      outcome: "blocked",
      failureReason: "Account suspended",
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });
    throw new ForbiddenError("Your account has been suspended");
  }

  user.lastLoginAt = new Date();
  await user.save();

  const { accessToken, refreshToken } = await createSessionWithTokens(user, meta);
  await recordLoginAttempt({
    userId: user._id,
    email: user.email,
    actorName: user.name,
    outcome: "success",
    ipAddress: meta.ipAddress,
    userAgent: meta.userAgent,
  });
  const workspaces = await getUserWorkspaces(user._id.toString());

  return {
    user: serializeUser(user),
    workspaces,
    accessToken,
    refreshToken,
  };
}

export async function refreshSession(
  rawRefreshToken: string | undefined
): Promise<{
  user: PublicUserProfile;
  workspaces: WorkspaceSummary[];
  accessToken: string;
  refreshToken: string;
}> {
  if (!rawRefreshToken) {
    throw new UnauthorizedError("Refresh token is missing");
  }

  let payload: { sub: string; sid: string; type: string };
  try {
    payload = jwt.verify(rawRefreshToken, env.jwtRefreshSecret) as {
      sub: string;
      sid: string;
      type: string;
    };
  } catch {
    throw new UnauthorizedError("Invalid or expired refresh token");
  }

  if (payload.type !== "refresh" || !payload.sub || !payload.sid) {
    throw new UnauthorizedError("Malformed refresh token");
  }

  const tokenHash = hashToken(rawRefreshToken);
  const session = await Session.findOne({
    _id: payload.sid,
    userId: payload.sub,
    refreshTokenHash: tokenHash,
    revokedAt: null,
    expiresAt: { $gt: new Date() },
  });

  if (!session) {
    throw new UnauthorizedError("Session is invalid or has been revoked");
  }

  const user = await User.findById(payload.sub);
  if (!user) {
    throw new UnauthorizedError("User account no longer exists");
  }
  if (user.status === "suspended") {
    throw new ForbiddenError("Your account has been suspended");
  }

  const nextAccessToken = signAccessToken(user._id.toString(), session._id.toString(), user.email);
  const nextRefreshToken = signRefreshToken(user._id.toString(), session._id.toString());

  session.refreshTokenHash = hashToken(nextRefreshToken);
  session.lastUsedAt = new Date();
  await session.save();

  const workspaces = await getUserWorkspaces(user._id.toString());

  return {
    user: serializeUser(user),
    workspaces,
    accessToken: nextAccessToken,
    refreshToken: nextRefreshToken,
  };
}

export async function logoutCurrentSession(sessionId: string | undefined): Promise<void> {
  if (!sessionId) return;
  const session = await Session.findOneAndUpdate(
    { _id: sessionId, revokedAt: null },
    { $set: { revokedAt: new Date() } }
  );
  if (session) {
    const user = await User.findById(session.userId).select("name email").lean();
    if (user) {
      await recordUserWorkspaceAuditEvents(session.userId, user.name, user.email, {
        action: "user.logout",
        resource: "auth_session",
        resourceId: sessionId,
        summary: `Signed out session for ${user.email}`,
      });
    }
  }
}

export async function logoutByRefreshToken(rawRefreshToken: string | undefined): Promise<void> {
  if (!rawRefreshToken) return;
  const tokenHash = hashToken(rawRefreshToken);
  await Session.updateOne(
    { refreshTokenHash: tokenHash, revokedAt: null },
    { $set: { revokedAt: new Date() } }
  );
}

export async function getCurrentUserContext(userId: string): Promise<{
  user: PublicUserProfile;
  workspaces: WorkspaceSummary[];
}> {
  const user = await User.findById(userId);
  if (!user) {
    throw new NotFoundError("User not found");
  }
  const workspaces = await getUserWorkspaces(userId);
  return {
    user: serializeUser(user),
    workspaces,
  };
}

export async function updateUserProfile(
  userId: string,
  input: { name?: string; avatarUrl?: string | null }
): Promise<PublicUserProfile> {
  const user = await User.findById(userId);
  if (!user) {
    throw new NotFoundError("User not found");
  }

  if (input.name !== undefined) {
    user.name = input.name.trim();
  }
  if (input.avatarUrl !== undefined) {
    user.avatarUrl = input.avatarUrl;
  }

  await user.save();
  return serializeUser(user);
}

export async function verifyEmailToken(rawToken: string): Promise<PublicUserProfile> {
  const tokenHash = hashToken(rawToken.trim());
  const user = await User.findOne({
    emailVerificationTokenHash: tokenHash,
    emailVerificationExpiresAt: { $gt: new Date() },
  }).select("+emailVerificationTokenHash +emailVerificationExpiresAt");

  if (!user) {
    throw new BadRequestError("Verification token is invalid or has expired");
  }

  user.emailVerifiedAt = new Date();
  if (user.status === "pending_verification") {
    user.status = "active";
  }
  user.emailVerificationTokenHash = null;
  user.emailVerificationExpiresAt = null;
  await user.save();

  return serializeUser(user);
}

export async function resendVerificationEmail(userId: string): Promise<EmailDispatchResult> {
  const user = await User.findById(userId);
  if (!user) {
    throw new NotFoundError("User not found");
  }
  if (user.emailVerifiedAt) {
    throw new BadRequestError("Email address is already verified");
  }

  const rawToken = generateRandomToken(32);
  user.emailVerificationTokenHash = hashToken(rawToken);
  user.emailVerificationExpiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
  await user.save();

  return sendVerificationEmail(user.email, user.name, rawToken);
}

export async function requestPasswordReset(email: string): Promise<EmailDispatchResult | null> {
  const normalizedEmail = email.trim().toLowerCase();
  const user = await User.findOne({ email: normalizedEmail });
  if (!user || user.status === "suspended") {
    return null;
  }

  const rawToken = generateRandomToken(32);
  user.passwordResetTokenHash = hashToken(rawToken);
  user.passwordResetExpiresAt = new Date(Date.now() + 30 * 60 * 1000);
  await user.save();

  return sendPasswordResetEmail(user.email, user.name, rawToken);
}

export async function resetPasswordWithToken(rawToken: string, newPassword: string): Promise<void> {
  const tokenHash = hashToken(rawToken.trim());
  const user = await User.findOne({
    passwordResetTokenHash: tokenHash,
    passwordResetExpiresAt: { $gt: new Date() },
  }).select("+passwordResetTokenHash +passwordResetExpiresAt");

  if (!user) {
    throw new BadRequestError("Password reset token is invalid or has expired");
  }

  user.passwordHash = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);
  user.passwordResetTokenHash = null;
  user.passwordResetExpiresAt = null;
  await user.save();

  await Session.updateMany(
    { userId: user._id, revokedAt: null },
    { $set: { revokedAt: new Date() } }
  );

  await recordUserWorkspaceAuditEvents(user._id, user.name, user.email, {
    action: "user.password_reset",
    resource: "user_account",
    resourceId: user._id.toString(),
    severity: "warning",
    summary: `Reset password and revoked all active sessions for ${user.email}`,
  });
}

export async function listActiveSessions(userId: string, currentSessionId: string) {
  const sessions = await Session.find({
    userId,
    revokedAt: null,
    expiresAt: { $gt: new Date() },
  })
    .sort({ lastUsedAt: -1 })
    .select("_id userAgent ipAddress lastUsedAt expiresAt createdAt");

  return sessions.map((s) => ({
    id: s._id.toString(),
    userAgent: s.userAgent,
    ipAddress: s.ipAddress,
    lastUsedAt: s.lastUsedAt,
    expiresAt: s.expiresAt,
    createdAt: s.createdAt,
    isCurrent: s._id.toString() === currentSessionId,
  }));
}

export async function revokeSessionById(userId: string, sessionId: string): Promise<void> {
  const result = await Session.updateOne(
    { _id: sessionId, userId, revokedAt: null },
    { $set: { revokedAt: new Date() } }
  );

  if (result.matchedCount === 0) {
    throw new NotFoundError("Active session not found");
  }

  const user = await User.findById(userId).select("name email").lean();
  if (user) {
    await recordUserWorkspaceAuditEvents(userId, user.name, user.email, {
      action: "session.revoked",
      resource: "auth_session",
      resourceId: sessionId,
      severity: "info",
      summary: `Revoked active session for ${user.email}`,
    });
  }
}

export async function revokeAllUserSessions(userId: string): Promise<number> {
  const result = await Session.updateMany(
    { userId, revokedAt: null },
    { $set: { revokedAt: new Date() } }
  );
  const user = await User.findById(userId).select("name email").lean();
  if (user) {
    await recordUserWorkspaceAuditEvents(userId, user.name, user.email, {
      action: "session.revoked_all",
      resource: "auth_session",
      resourceId: userId,
      severity: "warning",
      summary: `Revoked all active sessions (${result.modifiedCount}) for ${user.email}`,
    });
  }
  return result.modifiedCount;
}
