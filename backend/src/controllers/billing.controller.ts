import type { Request, Response } from "express";
import { z } from "zod";
import { logger } from "../config/logger.js";
import { ORDERED_PLAN_TIERS, PLAN_CATALOG } from "../config/plans.js";
import * as billingService from "../services/billing.service.js";
import { sendSuccess } from "../utils/apiResponse.js";

const changePlanSchema = z.object({
  planTier: z.enum(["free", "pro", "team", "enterprise"]),
  billingCycle: z.enum(["monthly", "yearly"]).optional(),
  startTrial: z.boolean().optional(),
  billingEmail: z.string().trim().email().optional(),
});

const cancelSchema = z.object({
  immediate: z.boolean().optional(),
});

const contactSchema = z.object({
  name: z.string().trim().min(2, "Please provide your name").max(100),
  email: z.string().trim().email("Please provide a valid email address"),
  company: z.string().trim().max(120).optional(),
  message: z.string().trim().min(10, "Message must be at least 10 characters").max(2000),
});

export async function getBillingOverview(req: Request, res: Response): Promise<void> {
  const data = await billingService.getWorkspaceBillingOverview(req.workspace!._id);
  sendSuccess(res, req, data);
}

export async function changePlan(req: Request, res: Response): Promise<void> {
  const input = changePlanSchema.parse(req.body);
  const data = await billingService.changeWorkspacePlan(
    req.workspace!._id,
    req.auth!.userId,
    req.auth!.name,
    input
  );
  sendSuccess(res, req, data);
}

export async function cancelSubscription(req: Request, res: Response): Promise<void> {
  const input = cancelSchema.parse(req.body ?? {});
  const data = await billingService.cancelWorkspaceSubscription(
    req.workspace!._id,
    req.auth!.userId,
    req.auth!.name,
    Boolean(input.immediate)
  );
  sendSuccess(res, req, data);
}

export async function getPublicPlans(req: Request, res: Response): Promise<void> {
  sendSuccess(res, req, {
    plans: ORDERED_PLAN_TIERS.map((tier) => PLAN_CATALOG[tier]),
  });
}

export async function submitContactInquiry(req: Request, res: Response): Promise<void> {
  const input = contactSchema.parse(req.body);
  logger.info("Public contact inquiry received", {
    requestId: req.requestId,
    email: input.email,
    company: input.company ?? null,
    name: input.name,
  });

  sendSuccess(
    res,
    req,
    {
      received: true,
      referenceId: req.requestId,
      message: "Your inquiry has been logged for the Adminex team.",
    },
    201
  );
}
