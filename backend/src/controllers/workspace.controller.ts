import type { Request, Response } from "express";
import { z } from "zod";
import { WORKSPACE_ROLE_PERMISSIONS, type WorkspaceRole } from "../config/rbac.js";
import * as workspaceService from "../services/workspace.service.js";
import { sendSuccess } from "../utils/apiResponse.js";

const createWorkspaceSchema = z.object({
  name: z.string().trim().min(2, "Workspace name must be at least 2 characters").max(80),
  type: z.enum(["personal", "organization"]).default("organization"),
});

const updateWorkspaceSchema = z.object({
  name: z.string().trim().min(2, "Workspace name must be at least 2 characters").max(80).optional(),
  type: z.enum(["personal", "organization"]).optional(),
});

const inviteMemberSchema = z.object({
  email: z.string().trim().email("Provide a valid email address"),
  role: z.enum(["admin", "member", "viewer"]).default("member"),
});

const updateMemberRoleSchema = z.object({
  role: z.enum(["owner", "admin", "member", "viewer"]),
});

const acceptInviteSchema = z.object({
  token: z.string().trim().min(10, "Invitation token is required"),
});

export async function listWorkspaces(req: Request, res: Response): Promise<void> {
  const workspaces = await workspaceService.listUserWorkspaces(req.auth!.userId);
  sendSuccess(res, req, { workspaces });
}

export async function createWorkspace(req: Request, res: Response): Promise<void> {
  const input = createWorkspaceSchema.parse(req.body);
  const workspace = await workspaceService.createWorkspace(
    req.auth!.userId,
    req.auth!.name,
    input
  );
  sendSuccess(res, req, { workspace }, 201);
}

export async function getWorkspace(req: Request, res: Response): Promise<void> {
  const ws = req.workspace!;
  const role = req.workspaceMembership!.role as WorkspaceRole;
  sendSuccess(res, req, {
    workspace: {
      id: ws._id.toString(),
      name: ws.name,
      slug: ws.slug,
      type: ws.type,
      planTier: ws.planTier,
      ownerId: ws.ownerId.toString(),
      role,
      permissions: WORKSPACE_ROLE_PERMISSIONS[role],
      createdAt: ws.createdAt,
    },
  });
}

export async function updateWorkspace(req: Request, res: Response): Promise<void> {
  const input = updateWorkspaceSchema.parse(req.body);
  const updated = await workspaceService.updateWorkspace(
    req.workspace!,
    req.auth!.userId,
    req.auth!.name,
    input
  );
  const role = req.workspaceMembership!.role as WorkspaceRole;
  sendSuccess(res, req, {
    workspace: {
      id: updated._id.toString(),
      name: updated.name,
      slug: updated.slug,
      type: updated.type,
      planTier: updated.planTier,
      ownerId: updated.ownerId.toString(),
      role,
      permissions: WORKSPACE_ROLE_PERMISSIONS[role],
      createdAt: updated.createdAt,
    },
  });
}

export async function deleteWorkspace(req: Request, res: Response): Promise<void> {
  await workspaceService.deleteWorkspace(req.workspace!, req.auth!.userId);
  sendSuccess(res, req, { deleted: true });
}

export async function getOverview(req: Request, res: Response): Promise<void> {
  const overview = await workspaceService.getWorkspaceOverview(
    req.workspace!,
    req.auth?.userId
  );
  sendSuccess(res, req, overview);
}

export async function listMembers(req: Request, res: Response): Promise<void> {
  const members = await workspaceService.listWorkspaceMembers(req.workspace!._id.toString());
  sendSuccess(res, req, { members });
}

export async function updateMemberRole(req: Request, res: Response): Promise<void> {
  const input = updateMemberRoleSchema.parse(req.body);
  const memberId = Array.isArray(req.params.memberId)
    ? req.params.memberId[0]
    : req.params.memberId;

  const updated = await workspaceService.updateMemberRole(
    req.workspace!,
    req.auth!.userId,
    req.auth!.name,
    req.workspaceMembership!.role as WorkspaceRole,
    memberId ?? "",
    input.role
  );

  sendSuccess(res, req, { member: updated });
}

export async function removeMember(req: Request, res: Response): Promise<void> {
  const memberId = Array.isArray(req.params.memberId)
    ? req.params.memberId[0]
    : req.params.memberId;

  await workspaceService.removeWorkspaceMember(
    req.workspace!,
    req.auth!.userId,
    req.auth!.name,
    req.workspaceMembership!.role as WorkspaceRole,
    memberId ?? ""
  );

  sendSuccess(res, req, { removed: true });
}

export async function createInvitation(req: Request, res: Response): Promise<void> {
  const input = inviteMemberSchema.parse(req.body);
  const result = await workspaceService.createWorkspaceInvitation(
    req.workspace!,
    req.auth!.userId,
    req.auth!.name,
    input
  );
  sendSuccess(res, req, result, 201);
}

export async function listInvitations(req: Request, res: Response): Promise<void> {
  const invitations = await workspaceService.listWorkspaceInvitations(
    req.workspace!._id.toString()
  );
  sendSuccess(res, req, { invitations });
}

export async function revokeInvitation(req: Request, res: Response): Promise<void> {
  const invitationId = Array.isArray(req.params.invitationId)
    ? req.params.invitationId[0]
    : req.params.invitationId;

  await workspaceService.revokeWorkspaceInvitation(
    req.workspace!,
    req.auth!.userId,
    req.auth!.name,
    invitationId ?? ""
  );
  sendSuccess(res, req, { revoked: true });
}

export async function acceptInvitation(req: Request, res: Response): Promise<void> {
  const input = acceptInviteSchema.parse(req.body);
  const result = await workspaceService.acceptWorkspaceInvitation(
    input.token,
    req.auth!.userId,
    req.auth!.email,
    req.auth!.name
  );
  sendSuccess(res, req, result);
}
