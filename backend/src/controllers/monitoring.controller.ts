import type { Request, Response } from "express";
import { z } from "zod";
import * as monitoringService from "../services/monitoring.service.js";
import { sendSuccess } from "../utils/apiResponse.js";

const rangeEnum = z.enum(["1h", "24h", "7d"]);
const envEnum = z.enum(["development", "staging", "production"]);

const updateErrorStatusSchema = z.object({
  resolutionStatus: z.enum(["open", "acknowledged", "resolved"]),
});

const createAlertRuleSchema = z.object({
  name: z.string().trim().min(2).max(100),
  applicationId: z.string().trim().nullable().optional(),
  environment: z.enum(["all", "development", "staging", "production"]).default("all"),
  metric: z.enum(["downtime", "error_rate", "high_latency", "traffic_spike"]),
  threshold: z.coerce.number().min(1),
  windowMinutes: z.coerce.number().int().min(1).max(1440).optional(),
});

const toggleAlertRuleSchema = z.object({
  enabled: z.boolean(),
});

function getParam(req: Request, key: string): string {
  const val = req.params[key];
  return Array.isArray(val) ? (val[0] ?? "") : (val ?? "");
}

export async function getMonitoringOverview(req: Request, res: Response): Promise<void> {
  const rangeParse = rangeEnum.safeParse(req.query.range);
  const envParse = envEnum.safeParse(req.query.environment);
  const applicationId =
    typeof req.query.applicationId === "string" && req.query.applicationId.trim()
      ? req.query.applicationId.trim()
      : undefined;

  const data = await monitoringService.getWorkspaceMonitoringOverview(req.workspace!._id, {
    range: rangeParse.success ? rangeParse.data : "24h",
    environment: envParse.success ? envParse.data : undefined,
    applicationId,
  });

  sendSuccess(res, req, data);
}

export async function updateErrorStatus(req: Request, res: Response): Promise<void> {
  const { resolutionStatus } = updateErrorStatusSchema.parse(req.body);
  const updated = await monitoringService.updateErrorResolution(
    req.workspace!._id,
    getParam(req, "errorId"),
    resolutionStatus,
    req.auth!.userId,
    req.auth!.name
  );
  sendSuccess(res, req, { errorGroup: updated });
}

export async function createAlertRule(req: Request, res: Response): Promise<void> {
  const input = createAlertRuleSchema.parse(req.body);
  const rule = await monitoringService.createAlertRule(
    req.workspace!._id,
    req.auth!.userId,
    req.auth!.name,
    input
  );
  sendSuccess(res, req, { rule }, 201);
}

export async function toggleAlertRule(req: Request, res: Response): Promise<void> {
  const { enabled } = toggleAlertRuleSchema.parse(req.body);
  const rule = await monitoringService.toggleAlertRule(
    req.workspace!._id,
    getParam(req, "ruleId"),
    enabled
  );
  sendSuccess(res, req, { rule });
}

export async function deleteAlertRule(req: Request, res: Response): Promise<void> {
  await monitoringService.deleteAlertRule(req.workspace!._id, getParam(req, "ruleId"));
  sendSuccess(res, req, { deleted: true });
}

export async function triggerHealthProbe(req: Request, res: Response): Promise<void> {
  const result = await monitoringService.triggerEnvironmentHealthProbe(
    req.workspace!._id,
    getParam(req, "environmentId")
  );
  sendSuccess(res, req, { probe: result });
}
