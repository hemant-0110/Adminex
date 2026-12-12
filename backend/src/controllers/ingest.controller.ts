import type { Request, Response } from "express";
import { z } from "zod";
import * as ingestionService from "../services/ingestion.service.js";
import * as revenueService from "../services/revenue.service.js";
import { sendSuccess } from "../utils/apiResponse.js";

const healthSchema = z.object({
  status: z.enum(["healthy", "degraded", "unhealthy"]).default("healthy"),
  latencyMs: z.number().min(0).max(600_000).nullable().optional(),
  uptimeSeconds: z.number().min(0).nullable().optional(),
  version: z.string().trim().max(32).nullable().optional(),
  checks: z.record(z.unknown()).optional(),
  timestamp: z.string().optional(),
});

const eventItemSchema = z.object({
  name: z.string().trim().min(1).max(100),
  externalUserId: z.string().trim().max(120).nullable().optional(),
  properties: z.record(z.unknown()).optional(),
  timestamp: z.string().optional(),
});

const eventsPayloadSchema = z.union([
  eventItemSchema,
  z.object({ events: z.array(eventItemSchema).min(1).max(100) }),
]);

const errorItemSchema = z.object({
  name: z.string().trim().max(120).optional(),
  message: z.string().trim().min(1).max(1000),
  category: z.string().trim().max(80).optional(),
  severity: z.enum(["low", "medium", "high", "critical"]).optional(),
  stack: z.string().max(8000).nullable().optional(),
  context: z.record(z.unknown()).optional(),
  timestamp: z.string().optional(),
});

const errorsPayloadSchema = z.union([
  errorItemSchema,
  z.object({ errors: z.array(errorItemSchema).min(1).max(50) }),
]);

const metricItemSchema = z.object({
  endpoint: z.string().trim().min(1).max(200),
  method: z.string().trim().min(1).max(12),
  statusCode: z.number().int().min(100).max(599),
  durationMs: z.number().min(0).max(600_000),
  timestamp: z.string().optional(),
});

const metricsPayloadSchema = z.union([
  metricItemSchema,
  z.object({ metrics: z.array(metricItemSchema).min(1).max(100) }),
]);

const aiUsageItemSchema = z.object({
  provider: z.enum(["openai", "google", "anthropic", "groq", "other"]),
  model: z.string().trim().min(1).max(120),
  requestCount: z.number().int().min(1).max(100000).optional(),
  inputTokens: z.number().int().min(0),
  outputTokens: z.number().int().min(0),
  reportedCostUsd: z.number().min(0).optional(),
  costSource: z.enum(["estimated", "provider_verified", "app_reported"]).optional(),
  status: z.enum(["success", "error", "rate_limited"]).optional(),
  latencyMs: z.number().min(0).max(600_000).nullable().optional(),
  timestamp: z.string().optional(),
});

const aiUsagePayloadSchema = z.union([
  aiUsageItemSchema,
  z.object({ records: z.array(aiUsageItemSchema).min(1).max(100) }),
]);

const externalUserItemSchema = z.object({
  externalUserId: z.string().trim().min(1).max(160),
  displayName: z.string().trim().min(1).max(120),
  email: z.string().trim().email().nullable().optional(),
  status: z.enum(["active", "suspended", "pending", "disabled"]).optional(),
  metadata: z.record(z.unknown()).optional(),
  registeredAt: z.string().optional(),
  lastActivityAt: z.string().optional(),
});

const externalUsersPayloadSchema = z.union([
  externalUserItemSchema,
  z.object({ users: z.array(externalUserItemSchema).min(1).max(100) }),
]);

const revenueIngestSchema = z.object({
  externalEventId: z.string().trim().min(1).max(160),
  eventType: z.enum([
    "payment_succeeded",
    "payment_failed",
    "subscription_created",
    "subscription_updated",
    "subscription_cancelled",
    "refund",
  ]),
  amountCents: z.number().int().min(0),
  currency: z.string().trim().max(8).optional(),
  verificationLevel: z.enum(["app_reported", "estimated"]).default("app_reported"),
  externalCustomerId: z.string().trim().nullable().optional(),
  externalSubscriptionId: z.string().trim().nullable().optional(),
  planName: z.string().trim().nullable().optional(),
  billingInterval: z.enum(["monthly", "yearly", "one_time"]).optional(),
  timestamp: z.string().optional(),
});

const batchSchema = z.object({
  health: healthSchema.optional(),
  events: z.array(eventItemSchema).max(100).optional(),
  errors: z.array(errorItemSchema).max(50).optional(),
  metrics: z.array(metricItemSchema).max(100).optional(),
  aiUsage: z.array(aiUsageItemSchema).max(100).optional(),
});

export async function getApplicationMetadata(req: Request, res: Response): Promise<void> {
  const ctx = req.sdkContext!;
  sendSuccess(res, req, {
    publicAppId: ctx.application.publicAppId,
    name: ctx.application.name,
    type: ctx.application.type,
    version: ctx.application.version,
    status: ctx.application.status,
    environment: ctx.environment.name,
    lastActivityAt: ctx.application.lastActivityAt,
  });
}

export async function getSdkStats(req: Request, res: Response): Promise<void> {
  const stats = await ingestionService.getSdkAppStats(req.sdkContext!);
  sendSuccess(res, req, stats);
}

export async function ingestHealth(req: Request, res: Response): Promise<void> {
  const input = healthSchema.parse(req.body ?? {});
  const report = await ingestionService.recordHealthReport(req.sdkContext!, input);
  sendSuccess(res, req, { report }, 201);
}

export async function ingestEvents(req: Request, res: Response): Promise<void> {
  const parsed = eventsPayloadSchema.parse(req.body);
  const events = "events" in parsed ? parsed.events : [parsed];
  const result = await ingestionService.recordEvents(req.sdkContext!, events);
  sendSuccess(res, req, result, 202);
}

export async function ingestErrors(req: Request, res: Response): Promise<void> {
  const parsed = errorsPayloadSchema.parse(req.body);
  const errors = "errors" in parsed ? parsed.errors : [parsed];
  const result = await ingestionService.recordErrors(req.sdkContext!, errors);
  sendSuccess(res, req, result, 202);
}

export async function ingestMetrics(req: Request, res: Response): Promise<void> {
  const parsed = metricsPayloadSchema.parse(req.body);
  const metrics = "metrics" in parsed ? parsed.metrics : [parsed];
  const result = await ingestionService.recordMetrics(req.sdkContext!, metrics);
  sendSuccess(res, req, result, 202);
}

export async function ingestAiUsage(req: Request, res: Response): Promise<void> {
  const parsed = aiUsagePayloadSchema.parse(req.body);
  const records = "records" in parsed ? parsed.records : [parsed];
  const result = await ingestionService.recordAiUsage(req.sdkContext!, records);
  sendSuccess(res, req, result, 202);
}

export async function ingestUsers(req: Request, res: Response): Promise<void> {
  const parsed = externalUsersPayloadSchema.parse(req.body);
  const users = "users" in parsed ? parsed.users : [parsed];
  const result = await ingestionService.syncExternalUsers(req.sdkContext!, users);
  sendSuccess(res, req, result, 202);
}

export async function ingestRevenue(req: Request, res: Response): Promise<void> {
  const input = revenueIngestSchema.parse(req.body);
  const ctx = req.sdkContext!;
  const result = await revenueService.recordNormalizedRevenueEvent({
    workspaceId: ctx.workspaceId,
    applicationId: ctx.application._id,
    provider: "app_sdk",
    externalEventId: input.externalEventId,
    eventType: input.eventType,
    amountCents: input.amountCents,
    currency: input.currency ?? "USD",
    verificationLevel: input.verificationLevel,
    externalCustomerId: input.externalCustomerId ?? null,
    externalSubscriptionId: input.externalSubscriptionId ?? null,
    planName: input.planName ?? null,
    billingInterval: input.billingInterval ?? "one_time",
    recordedAt: input.timestamp ? new Date(input.timestamp) : new Date(),
  });
  sendSuccess(res, req, result, result.duplicate ? 200 : 202);
}

export async function ingestBatch(req: Request, res: Response): Promise<void> {
  const batch = batchSchema.parse(req.body);
  const result = await ingestionService.recordBatch(req.sdkContext!, batch);
  sendSuccess(res, req, result, 202);
}
