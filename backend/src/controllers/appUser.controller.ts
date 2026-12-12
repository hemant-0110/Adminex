import type { Request, Response } from "express";
import { z } from "zod";
import * as appUserService from "../services/appUser.service.js";
import { sendSuccess } from "../utils/apiResponse.js";

const statusEnum = z.enum(["active", "suspended", "pending", "disabled"]);

const actionBodySchema = z.object({
  reason: z.string().trim().max(300).optional(),
});

function getParam(req: Request, key: string): string {
  const val = req.params[key];
  return Array.isArray(val) ? (val[0] ?? "") : (val ?? "");
}

export async function listAppUsers(req: Request, res: Response): Promise<void> {
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 20));
  const statusParse = statusEnum.safeParse(req.query.status);
  const applicationId =
    typeof req.query.applicationId === "string" && req.query.applicationId.trim()
      ? req.query.applicationId.trim()
      : undefined;
  const search = typeof req.query.search === "string" ? req.query.search : undefined;

  const data = await appUserService.listExternalAppUsers(req.workspace!._id, {
    applicationId,
    status: statusParse.success ? statusParse.data : undefined,
    search,
    page,
    limit,
  });

  sendSuccess(res, req, data);
}

export async function getAppUser(req: Request, res: Response): Promise<void> {
  const detail = await appUserService.getExternalAppUserDetail(
    req.workspace!._id,
    getParam(req, "appUserId")
  );
  sendSuccess(res, req, detail);
}

export async function suspendAppUser(req: Request, res: Response): Promise<void> {
  const { reason } = actionBodySchema.parse(req.body ?? {});
  const result = await appUserService.executeExternalUserAction(
    req.workspace!,
    getParam(req, "appUserId"),
    "suspend",
    req.auth!.userId,
    req.auth!.name,
    reason
  );
  sendSuccess(res, req, result);
}

export async function reactivateAppUser(req: Request, res: Response): Promise<void> {
  const { reason } = actionBodySchema.parse(req.body ?? {});
  const result = await appUserService.executeExternalUserAction(
    req.workspace!,
    getParam(req, "appUserId"),
    "reactivate",
    req.auth!.userId,
    req.auth!.name,
    reason
  );
  sendSuccess(res, req, result);
}

export async function revokeAppUserSessions(req: Request, res: Response): Promise<void> {
  const { reason } = actionBodySchema.parse(req.body ?? {});
  const result = await appUserService.executeExternalUserAction(
    req.workspace!,
    getParam(req, "appUserId"),
    "revoke_sessions",
    req.auth!.userId,
    req.auth!.name,
    reason
  );
  sendSuccess(res, req, result);
}
