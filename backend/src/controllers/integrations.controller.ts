import type { Request, Response } from "express";
import { z } from "zod";
import * as automationService from "../services/automation.service.js";
import * as integrationService from "../services/integration.service.js";
import { sendSuccess } from "../utils/apiResponse.js";

const connectIntegrationSchema = z.object({
  provider: z.enum([
    "github",
    "gitlab",
    "vercel",
    "aws",
    "gcp",
    "mongodb_atlas",
    "sentry",
    "slack",
    "discord",
    "stripe",
    "razorpay",
  ]),
  name: z.string().trim().min(2).max(80),
  credential: z.string().trim().min(4, "Credential/token is required").max(2000),
  config: z.record(z.string(), z.string()).optional(),
});

const conditionSchema = z.object({
  field: z.string().trim().min(1).max(64),
  operator: z.enum(["eq", "neq", "gte", "lte", "contains"]),
  value: z.union([z.string(), z.number()]),
});

const actionSchema = z.object({
  type: z.enum([
    "create_incident",
    "notify_admins",
    "notify_owner",
    "notify_workspace",
    "record_event",
    "dispatch_integration",
  ]),
  severity: z.enum(["info", "warning", "critical", "low", "medium", "high"]).optional(),
  titleTemplate: z.string().trim().max(180).optional(),
  messageTemplate: z.string().trim().max(600).optional(),
  integrationId: z.string().trim().max(64).optional(),
});

const createAutomationSchema = z.object({
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(400).optional(),
  triggerType: z.enum([
    "application.unavailable",
    "application.recovered",
    "ai.budget_exceeded",
    "monitoring.alert_triggered",
    "security.suspicious_activity",
  ]),
  conditions: z.array(conditionSchema).max(10).optional(),
  actions: z.array(actionSchema).min(1).max(10),
  enabled: z.boolean().optional(),
});

const updateAutomationSchema = z.object({
  enabled: z.boolean().optional(),
  name: z.string().trim().min(2).max(120).optional(),
  description: z.string().trim().max(400).optional(),
  conditions: z.array(conditionSchema).max(10).optional(),
  actions: z.array(actionSchema).min(1).max(10).optional(),
});

function getParam(req: Request, key: string): string {
  const val = req.params[key];
  return Array.isArray(val) ? (val[0] ?? "") : (val ?? "");
}

export async function listIntegrations(req: Request, res: Response): Promise<void> {
  const data = await integrationService.listWorkspaceIntegrations(req.workspace!._id);
  sendSuccess(res, req, data);
}

export async function connectIntegration(req: Request, res: Response): Promise<void> {
  const input = connectIntegrationSchema.parse(req.body);
  const integration = await integrationService.connectIntegration(
    req.workspace!._id,
    req.auth!.userId,
    req.auth!.name,
    input
  );
  sendSuccess(res, req, { integration }, 201);
}

export async function testIntegration(req: Request, res: Response): Promise<void> {
  const integration = await integrationService.testWorkspaceIntegration(
    req.workspace!._id,
    getParam(req, "integrationId"),
    req.auth!.userId,
    req.auth!.name
  );
  sendSuccess(res, req, { integration });
}

export async function disconnectIntegration(req: Request, res: Response): Promise<void> {
  await integrationService.disconnectWorkspaceIntegration(
    req.workspace!._id,
    getParam(req, "integrationId"),
    req.auth!.userId,
    req.auth!.name
  );
  sendSuccess(res, req, { disconnected: true });
}

export async function listAutomations(req: Request, res: Response): Promise<void> {
  const data = await automationService.listWorkspaceAutomations(req.workspace!._id);
  sendSuccess(res, req, data);
}

export async function createAutomation(req: Request, res: Response): Promise<void> {
  const input = createAutomationSchema.parse(req.body);
  const rule = await automationService.createAutomationRule(
    req.workspace!._id,
    req.auth!.userId,
    req.auth!.name,
    input
  );
  sendSuccess(res, req, { rule }, 201);
}

export async function updateAutomation(req: Request, res: Response): Promise<void> {
  const input = updateAutomationSchema.parse(req.body);
  const rule = await automationService.updateAutomationRule(
    req.workspace!._id,
    getParam(req, "ruleId"),
    req.auth!.userId,
    req.auth!.name,
    input
  );
  sendSuccess(res, req, { rule });
}

export async function deleteAutomation(req: Request, res: Response): Promise<void> {
  await automationService.deleteAutomationRule(
    req.workspace!._id,
    getParam(req, "ruleId"),
    req.auth!.userId,
    req.auth!.name
  );
  sendSuccess(res, req, { deleted: true });
}

export async function testAutomation(req: Request, res: Response): Promise<void> {
  const execution = await automationService.testAutomationRule(
    req.workspace!._id,
    getParam(req, "ruleId")
  );
  sendSuccess(res, req, { execution });
}
