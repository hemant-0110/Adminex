import type { Request, Response } from "express";
import { z } from "zod";
import * as aiAssistantService from "../services/aiAssistant.service.js";
import * as aiIntelligenceService from "../services/aiIntelligence.service.js";
import { sendSuccess } from "../utils/apiResponse.js";

const rangeEnum = z.enum(["7d", "30d", "90d"]);
const providerEnum = z.enum(["openai", "google", "anthropic", "groq", "other"]);

const createBudgetSchema = z.object({
  name: z.string().trim().min(2).max(100),
  scope: z.enum(["workspace", "application", "provider"]),
  applicationId: z.string().trim().nullable().optional(),
  provider: providerEnum.nullable().optional(),
  monthlyLimitUsd: z.coerce.number().min(0.01),
  warningThresholdPct: z.coerce.number().min(10).max(100).optional(),
});

const assistantQuerySchema = z.object({
  question: z.string().trim().min(2, "Question is required").max(500),
});

function getParam(req: Request, key: string): string {
  const val = req.params[key];
  return Array.isArray(val) ? (val[0] ?? "") : (val ?? "");
}

export async function getAiAnalytics(req: Request, res: Response): Promise<void> {
  const rangeParse = rangeEnum.safeParse(req.query.range);
  const providerParse = providerEnum.safeParse(req.query.provider);
  const applicationId =
    typeof req.query.applicationId === "string" && req.query.applicationId.trim()
      ? req.query.applicationId.trim()
      : undefined;

  const data = await aiIntelligenceService.getAiAnalyticsOverview(req.workspace!._id, {
    range: rangeParse.success ? rangeParse.data : "30d",
    provider: providerParse.success ? providerParse.data : undefined,
    applicationId,
  });

  sendSuccess(res, req, data);
}

export async function createBudget(req: Request, res: Response): Promise<void> {
  const input = createBudgetSchema.parse(req.body);
  const budget = await aiIntelligenceService.createAiBudget(
    req.workspace!._id,
    req.auth!.userId,
    req.auth!.name,
    input
  );
  sendSuccess(res, req, { budget }, 201);
}

export async function deleteBudget(req: Request, res: Response): Promise<void> {
  await aiIntelligenceService.deleteAiBudget(
    req.workspace!._id,
    getParam(req, "budgetId")
  );
  sendSuccess(res, req, { deleted: true });
}

export async function askAssistant(req: Request, res: Response): Promise<void> {
  const { question } = assistantQuerySchema.parse(req.body);
  const result = await aiAssistantService.queryOperationalAssistant(
    req.workspace!._id,
    question
  );
  sendSuccess(res, req, result);
}
