import type { Request, Response } from "express";
import * as auditService from "../services/audit.service.js";
import * as securityService from "../services/security.service.js";
import { sendSuccess } from "../utils/apiResponse.js";

function getParam(req: Request, key: string): string {
  const val = req.params[key];
  return Array.isArray(val) ? (val[0] ?? "") : (val ?? "");
}

export async function listAuditLogs(req: Request, res: Response): Promise<void> {
  const page = Number(req.query.page ?? 1) || 1;
  const limit = Number(req.query.limit ?? 25) || 25;
  const action =
    typeof req.query.action === "string" && req.query.action.trim()
      ? req.query.action.trim()
      : undefined;
  const resource =
    typeof req.query.resource === "string" && req.query.resource.trim()
      ? req.query.resource.trim()
      : undefined;
  const outcome =
    req.query.outcome === "success" ||
    req.query.outcome === "failure" ||
    req.query.outcome === "blocked"
      ? req.query.outcome
      : undefined;
  const severity =
    req.query.severity === "info" ||
    req.query.severity === "warning" ||
    req.query.severity === "critical"
      ? req.query.severity
      : undefined;
  const applicationId =
    typeof req.query.applicationId === "string" && req.query.applicationId.trim()
      ? req.query.applicationId.trim()
      : undefined;
  const search =
    typeof req.query.search === "string" && req.query.search.trim()
      ? req.query.search.trim()
      : undefined;

  const data = await auditService.queryWorkspaceAuditLogs(req.workspace!._id, {
    page,
    limit,
    action,
    resource,
    outcome,
    severity,
    applicationId,
    search,
  });

  sendSuccess(res, req, data);
}

export function rejectAuditMutation(req: Request, res: Response): void {
  res.status(403).json({
    success: false,
    error: {
      code: "AUDIT_LOG_IMMUTABLE",
      message: "Audit records are append-only and protected against modification or deletion.",
    },
    requestId: req.requestId,
  });
}

export async function getSecurityOverview(req: Request, res: Response): Promise<void> {
  const data = await securityService.getWorkspaceSecurityOverview(
    req.workspace!._id,
    req.auth?.sessionId
  );
  sendSuccess(res, req, data);
}

export async function revokeMemberSession(req: Request, res: Response): Promise<void> {
  const result = await securityService.revokeWorkspaceMemberSession(
    req.workspace!._id,
    getParam(req, "sessionId"),
    req.auth!.userId,
    req.auth!.name,
    req.auth!.email
  );
  sendSuccess(res, req, result);
}
