import mongoose from "mongoose";
import { WORKSPACE_ROLE_PERMISSIONS, type WorkspaceRole } from "../config/rbac.js";
import { Application } from "../models/Application.js";
import { Incident } from "../models/Incident.js";
import { Notification } from "../models/Notification.js";
import { User } from "../models/User.js";
import { Workspace, type WorkspaceDocument, type WorkspaceType } from "../models/Workspace.js";
import { WorkspaceActivity } from "../models/WorkspaceActivity.js";
import {
  WorkspaceInvitation,
  type InvitableRole,
} from "../models/WorkspaceInvitation.js";
import { WorkspaceMember } from "../models/WorkspaceMember.js";
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
} from "../utils/AppError.js";
import { generateRandomToken, hashToken } from "../utils/crypto.js";
import { getUserWorkspaces, type WorkspaceSummary } from "./auth.service.js";
import { recordAuditEvent } from "./audit.service.js";
import { assertWorkspaceEntitlement } from "./billing.service.js";
import { sendWorkspaceInvitationEmail, type EmailDispatchResult } from "./email.service.js";

function generateUniqueSlug(name: string): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
  return `${base || "workspace"}-${generateRandomToken(3)}`;
}

export async function createWorkspace(
  userId: string,
  actorName: string,
  input: { name: string; type: WorkspaceType }
): Promise<WorkspaceSummary> {
  const workspace = await Workspace.create({
    name: input.name.trim(),
    slug: generateUniqueSlug(input.name),
    type: input.type,
    ownerId: userId,
    planTier: "free",
  });

  await WorkspaceMember.create({
    workspaceId: workspace._id,
    userId,
    role: "owner",
    invitedBy: null,
  });

  await WorkspaceActivity.create({
    workspaceId: workspace._id,
    actorId: userId,
    actorName,
    action: "workspace.created",
    summary: `Created ${workspace.type} workspace "${workspace.name}"`,
  });

  await recordAuditEvent({
    workspaceId: workspace._id,
    actorId: userId,
    actorName,
    action: "workspace.created",
    resource: "workspace",
    resourceId: workspace._id.toString(),
    summary: `Created ${workspace.type} workspace "${workspace.name}"`,
    metadata: { type: workspace.type, slug: workspace.slug },
  });

  return {
    id: workspace._id.toString(),
    name: workspace.name,
    slug: workspace.slug,
    type: workspace.type,
    planTier: workspace.planTier,
    role: "owner",
    permissions: WORKSPACE_ROLE_PERMISSIONS.owner,
    ownerId: workspace.ownerId.toString(),
    createdAt: workspace.createdAt,
  };
}

export async function listUserWorkspaces(userId: string): Promise<WorkspaceSummary[]> {
  return getUserWorkspaces(userId);
}

export async function updateWorkspace(
  workspace: WorkspaceDocument,
  actorId: string,
  actorName: string,
  input: { name?: string; type?: WorkspaceType }
): Promise<WorkspaceDocument> {
  if (input.name !== undefined) {
    workspace.name = input.name.trim();
  }
  if (input.type !== undefined) {
    workspace.type = input.type;
  }

  await workspace.save();

  await WorkspaceActivity.create({
    workspaceId: workspace._id,
    actorId,
    actorName,
    action: "workspace.updated",
    summary: `Updated workspace settings for "${workspace.name}"`,
  });

  await recordAuditEvent({
    workspaceId: workspace._id,
    actorId,
    actorName,
    action: "workspace.updated",
    resource: "workspace",
    resourceId: workspace._id.toString(),
    summary: `Updated workspace settings for "${workspace.name}"`,
    metadata: { name: workspace.name, type: workspace.type },
  });

  return workspace;
}

export async function deleteWorkspace(workspace: WorkspaceDocument, userId: string): Promise<void> {
  const membershipCount = await WorkspaceMember.countDocuments({ userId });
  if (membershipCount <= 1) {
    throw new BadRequestError("You cannot delete your only remaining workspace");
  }

  await Promise.all([
    WorkspaceMember.deleteMany({ workspaceId: workspace._id }),
    WorkspaceInvitation.deleteMany({ workspaceId: workspace._id }),
    WorkspaceActivity.deleteMany({ workspaceId: workspace._id }),
    Workspace.deleteOne({ _id: workspace._id }),
  ]);
}

export async function listWorkspaceMembers(workspaceId: string) {
  const members = await WorkspaceMember.find({ workspaceId }).sort({ joinedAt: 1 });
  const userIds = members.map((m) => m.userId);
  const users = await User.find({ _id: { $in: userIds } }).select(
    "name email avatarUrl status lastLoginAt"
  );
  const userMap = new Map(users.map((u) => [u._id.toString(), u]));

  return members.map((m) => {
    const u = userMap.get(m.userId.toString());
    return {
      id: m._id.toString(),
      userId: m.userId.toString(),
      name: u?.name ?? "Unknown User",
      email: u?.email ?? "",
      avatarUrl: u?.avatarUrl ?? null,
      accountStatus: u?.status ?? "active",
      lastLoginAt: u?.lastLoginAt ?? null,
      role: m.role,
      joinedAt: m.joinedAt,
    };
  });
}

export async function updateMemberRole(
  workspace: WorkspaceDocument,
  actorId: string,
  actorName: string,
  actorRole: WorkspaceRole,
  targetMemberId: string,
  nextRole: WorkspaceRole
) {
  if (!mongoose.Types.ObjectId.isValid(targetMemberId)) {
    throw new BadRequestError("Invalid member ID");
  }

  const target = await WorkspaceMember.findOne({
    _id: targetMemberId,
    workspaceId: workspace._id,
  });

  if (!target) {
    throw new NotFoundError("Workspace member not found");
  }

  if (target.role === "owner" && nextRole !== "owner") {
    throw new BadRequestError("Workspace owner role cannot be downgraded directly; transfer ownership first");
  }

  if (nextRole === "owner" && actorRole !== "owner") {
    throw new ForbiddenError("Only the workspace owner can transfer ownership");
  }

  if (actorRole === "admin" && target.role === "owner") {
    throw new ForbiddenError("Administrators cannot modify the workspace owner");
  }

  if (nextRole === "owner" && actorRole === "owner") {
    if (target.userId.toString() === actorId) {
      throw new BadRequestError("You are already the workspace owner");
    }
    await WorkspaceMember.updateOne(
      { workspaceId: workspace._id, userId: actorId },
      { $set: { role: "admin" } }
    );
    workspace.ownerId = target.userId;
    await workspace.save();
  }

  const previousRole = target.role;
  target.role = nextRole;
  await target.save();

  const targetUser = await User.findById(target.userId).select("name email");
  await WorkspaceActivity.create({
    workspaceId: workspace._id,
    actorId,
    actorName,
    action: "member.role_updated",
    summary: `Changed ${targetUser?.name ?? "member"}'s role from ${previousRole} to ${nextRole}`,
  });

  await recordAuditEvent({
    workspaceId: workspace._id,
    actorId,
    actorName,
    action: "member.role_updated",
    resource: "member",
    resourceId: target.userId.toString(),
    severity: "warning",
    summary: `Changed ${targetUser?.name ?? targetUser?.email ?? "member"}'s role from ${previousRole} to ${nextRole}`,
    metadata: { previousRole, nextRole, targetEmail: targetUser?.email ?? null },
  });

  return {
    id: target._id.toString(),
    userId: target.userId.toString(),
    role: target.role,
  };
}

export async function removeWorkspaceMember(
  workspace: WorkspaceDocument,
  actorId: string,
  actorName: string,
  actorRole: WorkspaceRole,
  targetMemberId: string
): Promise<void> {
  if (!mongoose.Types.ObjectId.isValid(targetMemberId)) {
    throw new BadRequestError("Invalid member ID");
  }

  const target = await WorkspaceMember.findOne({
    _id: targetMemberId,
    workspaceId: workspace._id,
  });

  if (!target) {
    throw new NotFoundError("Workspace member not found");
  }

  if (target.role === "owner") {
    throw new BadRequestError("Workspace owner cannot be removed; transfer ownership or delete the workspace");
  }

  if (actorRole === "admin" && target.role === "admin" && target.userId.toString() !== actorId) {
    throw new ForbiddenError("Only the workspace owner can remove other administrators");
  }

  const targetUser = await User.findById(target.userId).select("name email");
  await WorkspaceMember.deleteOne({ _id: target._id });

  await WorkspaceActivity.create({
    workspaceId: workspace._id,
    actorId,
    actorName,
    action: "member.removed",
    summary: `Removed ${targetUser?.name ?? targetUser?.email ?? "member"} from workspace`,
  });

  await recordAuditEvent({
    workspaceId: workspace._id,
    actorId,
    actorName,
    action: "member.removed",
    resource: "member",
    resourceId: target.userId.toString(),
    severity: "warning",
    summary: `Removed ${targetUser?.name ?? targetUser?.email ?? "member"} from workspace`,
    metadata: { removedEmail: targetUser?.email ?? null, removedRole: target.role },
  });
}

export async function createWorkspaceInvitation(
  workspace: WorkspaceDocument,
  inviterId: string,
  inviterName: string,
  input: { email: string; role: InvitableRole }
): Promise<{
  invitation: {
    id: string;
    email: string;
    role: InvitableRole;
    expiresAt: Date;
    createdAt: Date;
  };
  emailDelivery: EmailDispatchResult;
}> {
  await assertWorkspaceEntitlement(workspace._id, "members");

  const normalizedEmail = input.email.trim().toLowerCase();

  const existingUser = await User.findOne({ email: normalizedEmail }).select("_id");
  if (existingUser) {
    const existingMember = await WorkspaceMember.findOne({
      workspaceId: workspace._id,
      userId: existingUser._id,
    });
    if (existingMember) {
      throw new ConflictError("This user is already a member of the workspace");
    }
  }

  const existingPendingInvite = await WorkspaceInvitation.findOne({
    workspaceId: workspace._id,
    email: normalizedEmail,
    acceptedAt: null,
    revokedAt: null,
    expiresAt: { $gt: new Date() },
  });

  if (existingPendingInvite) {
    throw new ConflictError("An active invitation already exists for this email address");
  }

  const rawToken = generateRandomToken(32);
  const invitation = await WorkspaceInvitation.create({
    workspaceId: workspace._id,
    email: normalizedEmail,
    role: input.role,
    tokenHash: hashToken(rawToken),
    invitedBy: inviterId,
    expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
  });

  await WorkspaceActivity.create({
    workspaceId: workspace._id,
    actorId: inviterId,
    actorName: inviterName,
    action: "member.invited",
    summary: `Invited ${normalizedEmail} as ${input.role}`,
  });

  await recordAuditEvent({
    workspaceId: workspace._id,
    actorId: inviterId,
    actorName: inviterName,
    action: "member.invited",
    resource: "workspace_invitation",
    resourceId: invitation._id.toString(),
    summary: `Invited ${normalizedEmail} as ${input.role}`,
    metadata: { email: normalizedEmail, role: input.role },
  });

  const emailDelivery = await sendWorkspaceInvitationEmail(
    normalizedEmail,
    workspace.name,
    inviterName,
    input.role,
    rawToken
  );

  return {
    invitation: {
      id: invitation._id.toString(),
      email: invitation.email,
      role: invitation.role,
      expiresAt: invitation.expiresAt,
      createdAt: invitation.createdAt,
    },
    emailDelivery,
  };
}

export async function listWorkspaceInvitations(workspaceId: string) {
  const invites = await WorkspaceInvitation.find({
    workspaceId,
    acceptedAt: null,
    revokedAt: null,
    expiresAt: { $gt: new Date() },
  }).sort({ createdAt: -1 });

  return invites.map((inv) => ({
    id: inv._id.toString(),
    email: inv.email,
    role: inv.role,
    expiresAt: inv.expiresAt,
    createdAt: inv.createdAt,
  }));
}

export async function revokeWorkspaceInvitation(
  workspace: WorkspaceDocument,
  actorId: string,
  actorName: string,
  invitationId: string
): Promise<void> {
  if (!mongoose.Types.ObjectId.isValid(invitationId)) {
    throw new BadRequestError("Invalid invitation ID");
  }

  const invite = await WorkspaceInvitation.findOne({
    _id: invitationId,
    workspaceId: workspace._id,
    acceptedAt: null,
    revokedAt: null,
  });

  if (!invite) {
    throw new NotFoundError("Pending invitation not found");
  }

  invite.revokedAt = new Date();
  await invite.save();

  await WorkspaceActivity.create({
    workspaceId: workspace._id,
    actorId,
    actorName,
    action: "invitation.revoked",
    summary: `Revoked pending invitation for ${invite.email}`,
  });

  await recordAuditEvent({
    workspaceId: workspace._id,
    actorId,
    actorName,
    action: "invitation.revoked",
    resource: "workspace_invitation",
    resourceId: invite._id.toString(),
    summary: `Revoked pending invitation for ${invite.email}`,
    metadata: { email: invite.email },
  });
}

export async function acceptWorkspaceInvitation(
  rawToken: string,
  userId: string,
  userEmail: string,
  userName: string
): Promise<{ workspaceId: string; workspaceName: string; role: WorkspaceRole }> {
  const tokenHash = hashToken(rawToken.trim());
  const invite = await WorkspaceInvitation.findOne({
    tokenHash,
    acceptedAt: null,
    revokedAt: null,
    expiresAt: { $gt: new Date() },
  });

  if (!invite) {
    throw new BadRequestError("Invitation token is invalid, revoked, or has expired");
  }

  if (invite.email.toLowerCase() !== userEmail.toLowerCase()) {
    throw new ForbiddenError(
      `This invitation was issued for ${invite.email}. Sign in with that account to accept it.`
    );
  }

  const workspace = await Workspace.findById(invite.workspaceId);
  if (!workspace) {
    throw new NotFoundError("Target workspace no longer exists");
  }

  const existingMember = await WorkspaceMember.findOne({
    workspaceId: workspace._id,
    userId,
  });

  if (!existingMember) {
    await WorkspaceMember.create({
      workspaceId: workspace._id,
      userId,
      role: invite.role,
      invitedBy: invite.invitedBy,
    });
  }

  invite.acceptedAt = new Date();
  await invite.save();

  await WorkspaceActivity.create({
    workspaceId: workspace._id,
    actorId: userId,
    actorName: userName,
    action: "member.joined",
    summary: `${userName} joined the workspace as ${invite.role}`,
  });

  await recordAuditEvent({
    workspaceId: workspace._id,
    actorId: userId,
    actorEmail: userEmail,
    actorName: userName,
    action: "member.joined",
    resource: "member",
    resourceId: userId,
    summary: `${userName} (${userEmail}) accepted invitation as ${invite.role}`,
    metadata: { role: invite.role, invitationId: invite._id.toString() },
  });

  return {
    workspaceId: workspace._id.toString(),
    workspaceName: workspace.name,
    role: invite.role,
  };
}

export async function getWorkspaceOverview(
  workspace: WorkspaceDocument,
  userId?: string
) {
  const workspaceId = workspace._id;

  const [
    members,
    pendingInvitationsCount,
    recentActivities,
    activeApplicationsCount,
    archivedApplicationsCount,
    activeIncidentsCount,
    unreadNotificationsCount,
  ] = await Promise.all([
    WorkspaceMember.find({ workspaceId }).select("role"),
    WorkspaceInvitation.countDocuments({
      workspaceId,
      acceptedAt: null,
      revokedAt: null,
      expiresAt: { $gt: new Date() },
    }),
    WorkspaceActivity.find({ workspaceId }).sort({ createdAt: -1 }).limit(10),
    Application.countDocuments({ workspaceId, status: "active" }),
    Application.countDocuments({ workspaceId, status: "archived" }),
    Incident.countDocuments({
      workspaceId,
      status: { $in: ["open", "investigating", "identified"] },
    }),
    userId
      ? Notification.countDocuments({
          workspaceId,
          readByUserIds: { $ne: new mongoose.Types.ObjectId(userId) },
        })
      : Notification.countDocuments({ workspaceId }),
  ]);

  const connectedSdkAppsCount = await Application.countDocuments({
    workspaceId,
    status: "active",
    lastActivityAt: { $ne: null },
  });

  const roleBreakdown: Record<WorkspaceRole, number> = {
    owner: 0,
    admin: 0,
    member: 0,
    viewer: 0,
  };
  for (const member of members) {
    const role = member.role as WorkspaceRole;
    roleBreakdown[role] += 1;
  }

  return {
    workspace: {
      id: workspace._id.toString(),
      name: workspace.name,
      slug: workspace.slug,
      type: workspace.type,
      planTier: workspace.planTier,
      createdAt: workspace.createdAt,
    },
    stats: {
      memberCount: members.length,
      pendingInvitationsCount,
      roleBreakdown,
      connectedApplicationsCount: activeApplicationsCount,
      archivedApplicationsCount,
      sdkConnectedApplicationsCount: connectedSdkAppsCount,
      healthyApplicationsCount: connectedSdkAppsCount,
      activeIncidentsCount,
      unreadNotificationsCount,
    },
    moduleAvailability: {
      applications: { enabled: true, phase: 2 },
      healthMonitoring: { enabled: true, phase: 4 },
      incidents: { enabled: true, phase: 8 },
      notifications: { enabled: true, phase: 8 },
      security: { enabled: true, phase: 9 },
      integrations: { enabled: true, phase: 10 },
    },
    recentActivity: recentActivities.map((a) => ({
      id: a._id.toString(),
      actorName: a.actorName,
      action: a.action,
      summary: a.summary,
      createdAt: a.createdAt,
    })),
  };
}
