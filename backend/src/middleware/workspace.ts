import type { NextFunction, Request, Response } from "express";
import mongoose from "mongoose";
import {
  hasWorkspacePermission,
  type WorkspacePermission,
  type WorkspaceRole,
} from "../config/rbac.js";
import { Workspace, type WorkspaceDocument } from "../models/Workspace.js";
import {
  WorkspaceMember,
  type WorkspaceMemberDocument,
} from "../models/WorkspaceMember.js";
import { recordAuditEvent } from "../services/audit.service.js";
import { applyWorkspacePlanRateLimit } from "./planApiLimit.js";
import { BadRequestError, ForbiddenError, NotFoundError, UnauthorizedError } from "../utils/AppError.js";

declare global {
  namespace Express {
    interface Request {
      workspace?: WorkspaceDocument;
      workspaceMembership?: WorkspaceMemberDocument;
    }
  }
}

export async function requireWorkspaceMember(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.auth) {
      throw new UnauthorizedError("Authentication required");
    }

    const rawWorkspaceId = req.params.workspaceId ?? req.header("x-workspace-id");
    const workspaceId = Array.isArray(rawWorkspaceId) ? rawWorkspaceId[0] : rawWorkspaceId;

    if (!workspaceId || !mongoose.Types.ObjectId.isValid(workspaceId)) {
      throw new BadRequestError("A valid workspaceId is required");
    }

    const [workspace, membership] = await Promise.all([
      Workspace.findById(workspaceId),
      WorkspaceMember.findOne({
        workspaceId,
        userId: req.auth.userId,
      }),
    ]);

    if (!workspace) {
      throw new NotFoundError("Workspace not found");
    }

    if (!membership) {
      void recordAuditEvent({
        workspaceId: workspace._id,
        actorId: req.auth.userId,
        actorEmail: req.auth.email,
        actorName: req.auth.name,
        action: "security.access_denied",
        resource: "workspace",
        resourceId: workspace._id.toString(),
        outcome: "blocked",
        severity: "warning",
        summary: `Blocked non-member access to workspace endpoint ${req.method} ${req.originalUrl}`,
        metadata: { method: req.method, path: req.originalUrl },
      });
      throw new ForbiddenError("You do not have access to this workspace");
    }

    req.workspace = workspace;
    req.workspaceMembership = membership;
    await applyWorkspacePlanRateLimit(req, res);
    next();
  } catch (error) {
    next(error);
  }
}

export function requireWorkspacePermission(permission: WorkspacePermission) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const membership = req.workspaceMembership;
    if (!membership) {
      next(new ForbiddenError("Workspace membership context is missing"));
      return;
    }

    const role = membership.role as WorkspaceRole;
    if (!hasWorkspacePermission(role, permission)) {
      if (req.workspace && req.auth) {
        void recordAuditEvent({
          workspaceId: req.workspace._id,
          actorId: req.auth.userId,
          actorEmail: req.auth.email,
          actorName: req.auth.name,
          action: "security.rbac_denied",
          resource: "rbac_permission",
          resourceId: permission,
          outcome: "blocked",
          severity: "warning",
          summary: `Blocked ${role} from executing "${permission}" on ${req.method} ${req.originalUrl}`,
          metadata: { role, permission, method: req.method, path: req.originalUrl },
        });
      }
      next(new ForbiddenError(`Role '${role}' lacks '${permission}' permission`));
      return;
    }

    next();
  };
}
