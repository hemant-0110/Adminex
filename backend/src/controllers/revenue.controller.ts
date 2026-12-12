import type { Request, Response } from "express";
import { z } from "zod";
import * as revenueService from "../services/revenue.service.js";
import { sendSuccess } from "../utils/apiResponse.js";

const rangeEnum = z.enum(["7d", "30d", "90d"]);

const createIntegrationSchema = z.object({
  applicationId: z.string().trim().min(1),
  provider: z.enum(["stripe", "razorpay"]),
  label: z.string().trim().min(2).max(80),
  webhookSecret: z.string().trim().min(8, "Webhook secret must be at least 8 characters").max(200),
});

function getParam(req: Request, key: string): string {
  const val = req.params[key];
  return Array.isArray(val) ? (val[0] ?? "") : (val ?? "");
}

export async function getRevenueDashboard(req: Request, res: Response): Promise<void> {
  const rangeParse = rangeEnum.safeParse(req.query.range);
  const applicationId =
    typeof req.query.applicationId === "string" && req.query.applicationId.trim()
      ? req.query.applicationId.trim()
      : undefined;

  const data = await revenueService.getRevenueAnalytics(req.workspace!._id, {
    range: rangeParse.success ? rangeParse.data : "30d",
    applicationId,
  });

  sendSuccess(res, req, data);
}

export async function createPaymentIntegration(req: Request, res: Response): Promise<void> {
  const input = createIntegrationSchema.parse(req.body);
  const integration = await revenueService.createPaymentIntegration(
    req.workspace!,
    req.auth!.userId,
    req.auth!.name,
    input
  );
  sendSuccess(res, req, { integration }, 201);
}

export async function deletePaymentIntegration(req: Request, res: Response): Promise<void> {
  await revenueService.deletePaymentIntegration(
    req.workspace!._id,
    getParam(req, "integrationId")
  );
  sendSuccess(res, req, { deleted: true });
}

export async function receivePaymentWebhook(req: Request, res: Response): Promise<void> {
  const provider = getParam(req, "provider");
  const webhookEndpointId = getParam(req, "webhookEndpointId");
  if (provider !== "stripe" && provider !== "razorpay") {
    res.status(400).json({
      success: false,
      error: { code: "UNSUPPORTED_PROVIDER", message: "Unsupported payment provider" },
    });
    return;
  }

  const rawBodyBuf = (req as Request & { rawBody?: Buffer }).rawBody;
  const rawBody = rawBodyBuf ? rawBodyBuf.toString("utf8") : JSON.stringify(req.body ?? {});
  const signatureHeader =
    provider === "stripe"
      ? String(req.header("stripe-signature") || "")
      : String(req.header("x-razorpay-signature") || "");

  const result = await revenueService.processIncomingPaymentWebhook({
    provider,
    webhookEndpointId,
    rawBody,
    signatureHeader,
    body: (req.body ?? {}) as Record<string, unknown>,
  });

  sendSuccess(res, req, result);
}
