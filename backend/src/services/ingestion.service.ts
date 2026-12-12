import crypto from "node:crypto";
import type mongoose from "mongoose";
import {
  AiUsageRecord,
  type AiCostSource,
  type AiProvider,
  type AiRequestStatus,
} from "../models/AiUsageRecord.js";
import { ApiMetric } from "../models/ApiMetric.js";
import { evaluateAndDispatchAiBudgetTriggers } from "./aiIntelligence.service.js";
import { estimateAiRequestCostUsd } from "./aiPricing.js";
import { Application } from "../models/Application.js";
import { ApplicationCredential } from "../models/ApplicationCredential.js";
import { ApplicationEnvironment, type EnvironmentName } from "../models/ApplicationEnvironment.js";
import { ApplicationEvent } from "../models/ApplicationEvent.js";
import { ApplicationHealthCheck, type HealthReportStatus } from "../models/ApplicationHealthCheck.js";
import { ErrorEvent, type ErrorSeverity } from "../models/ErrorEvent.js";
import {
  ExternalAppUser,
  type ExternalUserStatus,
} from "../models/ExternalAppUser.js";
import type { SdkAuthContext } from "../middleware/sdkAuth.js";
import { BadRequestError, NotFoundError } from "../utils/AppError.js";
import { scrubSensitiveData } from "../utils/scrubber.js";

export interface HealthIngestInput {
  status: HealthReportStatus;
  latencyMs?: number | null;
  uptimeSeconds?: number | null;
  version?: string | null;
  checks?: Record<string, unknown>;
  timestamp?: string;
}

export interface EventIngestInput {
  name: string;
  externalUserId?: string | null;
  properties?: Record<string, unknown>;
  timestamp?: string;
}

export interface ErrorIngestInput {
  name?: string;
  message: string;
  category?: string;
  severity?: ErrorSeverity;
  stack?: string | null;
  context?: Record<string, unknown>;
  timestamp?: string;
}

export interface MetricIngestInput {
  endpoint: string;
  method: string;
  statusCode: number;
  durationMs: number;
  timestamp?: string;
}

export interface AiUsageIngestInput {
  provider: AiProvider;
  model: string;
  requestCount?: number;
  inputTokens: number;
  outputTokens: number;
  reportedCostUsd?: number;
  costSource?: AiCostSource;
  status?: AiRequestStatus;
  latencyMs?: number | null;
  timestamp?: string;
}

export interface ExternalUserSyncInput {
  externalUserId: string;
  displayName: string;
  email?: string | null;
  status?: ExternalUserStatus;
  metadata?: Record<string, unknown>;
  registeredAt?: string;
  lastActivityAt?: string;
}

function parseTimestamp(value?: string): Date {
  if (!value) return new Date();
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? new Date() : parsed;
}

async function touchApplicationActivity(ctx: SdkAuthContext): Promise<void> {
  const now = new Date();
  await Promise.all([
    Application.updateOne({ _id: ctx.application._id }, { $set: { lastActivityAt: now } }),
    ApplicationCredential.updateOne({ _id: ctx.credential._id }, { $set: { lastUsedAt: now } }),
  ]);
}

function computeErrorFingerprint(name: string, message: string, category: string): string {
  return crypto
    .createHash("sha256")
    .update(`${name.trim()}|${message.trim()}|${category.trim()}`)
    .digest("hex");
}

export async function recordHealthReport(ctx: SdkAuthContext, input: HealthIngestInput) {
  const doc = await ApplicationHealthCheck.create({
    workspaceId: ctx.workspaceId,
    applicationId: ctx.application._id,
    environmentId: ctx.environment._id,
    environment: ctx.environment.name,
    source: "sdk",
    status: input.status,
    latencyMs: input.latencyMs ?? null,
    uptimeSeconds: input.uptimeSeconds ?? null,
    version: input.version?.trim() || ctx.application.version,
    checks: scrubSensitiveData(input.checks),
    recordedAt: parseTimestamp(input.timestamp),
  });

  await touchApplicationActivity(ctx);

  return {
    id: doc._id.toString(),
    status: doc.status,
    environment: doc.environment,
    recordedAt: doc.recordedAt,
  };
}

export async function recordEvents(ctx: SdkAuthContext, events: EventIngestInput[]) {
  if (events.length === 0) return { accepted: 0 };

  const docs = events.map((ev) => ({
    workspaceId: ctx.workspaceId,
    applicationId: ctx.application._id,
    environmentId: ctx.environment._id,
    environment: ctx.environment.name,
    name: ev.name.trim(),
    externalUserId: ev.externalUserId?.trim() || null,
    properties: scrubSensitiveData(ev.properties),
    recordedAt: parseTimestamp(ev.timestamp),
  }));

  const inserted = await ApplicationEvent.insertMany(docs);
  await touchApplicationActivity(ctx);
  return { accepted: inserted.length };
}

export async function recordErrors(ctx: SdkAuthContext, errors: ErrorIngestInput[]) {
  if (errors.length === 0) return { accepted: 0 };

  let accepted = 0;
  for (const err of errors) {
    const name = err.name?.trim() || "Error";
    const message = err.message.trim();
    const category = err.category?.trim() || "application";
    const fingerprintHash = computeErrorFingerprint(name, message, category);
    const seenAt = parseTimestamp(err.timestamp);

    const existingOpen = await ErrorEvent.findOne({
      applicationId: ctx.application._id,
      environmentId: ctx.environment._id,
      fingerprintHash,
      resolutionStatus: { $in: ["open", "acknowledged"] },
    });

    if (existingOpen) {
      existingOpen.occurrenceCount += 1;
      existingOpen.lastSeenAt = seenAt;
      if (err.severity) existingOpen.severity = err.severity;
      if (err.stack) existingOpen.stack = err.stack.slice(0, 8000);
      if (err.context) existingOpen.context = scrubSensitiveData(err.context);
      await existingOpen.save();
    } else {
      await ErrorEvent.create({
        workspaceId: ctx.workspaceId,
        applicationId: ctx.application._id,
        environmentId: ctx.environment._id,
        environment: ctx.environment.name,
        fingerprintHash,
        name,
        message,
        category,
        severity: err.severity ?? "medium",
        stack: err.stack ? err.stack.slice(0, 8000) : null,
        context: scrubSensitiveData(err.context),
        occurrenceCount: 1,
        resolutionStatus: "open",
        firstSeenAt: seenAt,
        lastSeenAt: seenAt,
      });
    }
    accepted += 1;
  }

  await touchApplicationActivity(ctx);
  return { accepted };
}

export async function recordMetrics(ctx: SdkAuthContext, metrics: MetricIngestInput[]) {
  if (metrics.length === 0) return { accepted: 0 };

  const docs = metrics.map((m) => ({
    workspaceId: ctx.workspaceId,
    applicationId: ctx.application._id,
    environmentId: ctx.environment._id,
    environment: ctx.environment.name,
    endpoint: m.endpoint.trim(),
    method: m.method.trim().toUpperCase(),
    statusCode: m.statusCode,
    durationMs: m.durationMs,
    recordedAt: parseTimestamp(m.timestamp),
  }));

  const inserted = await ApiMetric.insertMany(docs);
  await touchApplicationActivity(ctx);
  return { accepted: inserted.length };
}

export async function recordAiUsage(ctx: SdkAuthContext, records: AiUsageIngestInput[]) {
  if (records.length === 0) return { accepted: 0 };

  const docs = records.map((rec) => {
    const inputTokens = Math.max(0, Math.floor(rec.inputTokens));
    const outputTokens = Math.max(0, Math.floor(rec.outputTokens));
    const totalTokens = inputTokens + outputTokens;

    let estimatedCostUsd = 0;
    let costSource: AiCostSource = "estimated";
    let pricingKnown = false;

    if (rec.reportedCostUsd !== undefined && rec.reportedCostUsd >= 0) {
      estimatedCostUsd = Number(rec.reportedCostUsd.toFixed(6));
      costSource = rec.costSource ?? "app_reported";
      pricingKnown = true;
    } else {
      const est = estimateAiRequestCostUsd(rec.provider, rec.model, inputTokens, outputTokens);
      estimatedCostUsd = est.estimatedCostUsd;
      pricingKnown = est.pricingKnown;
      costSource = "estimated";
    }

    return {
      workspaceId: ctx.workspaceId,
      applicationId: ctx.application._id,
      environmentId: ctx.environment._id,
      environment: ctx.environment.name,
      provider: rec.provider,
      modelName: rec.model.trim(),
      requestCount: Math.max(1, rec.requestCount ?? 1),
      inputTokens,
      outputTokens,
      totalTokens,
      estimatedCostUsd,
      costSource,
      pricingKnown,
      status: rec.status ?? "success",
      latencyMs: rec.latencyMs ?? null,
      recordedAt: parseTimestamp(rec.timestamp),
    };
  });

  const inserted = await AiUsageRecord.insertMany(docs);
  await touchApplicationActivity(ctx);
  await evaluateAndDispatchAiBudgetTriggers(ctx.workspaceId);
  return { accepted: inserted.length };
}

export async function syncExternalUsers(
  ctx: SdkAuthContext,
  users: ExternalUserSyncInput[]
) {
  if (users.length === 0) return { synced: 0 };

  for (const item of users) {
    const extId = item.externalUserId.trim();
    const updateDoc: Record<string, unknown> = {
      workspaceId: ctx.workspaceId,
      applicationId: ctx.application._id,
      environment: ctx.environment.name,
      displayName: item.displayName.trim(),
      email: item.email ? item.email.trim().toLowerCase() : null,
      lastActivityAt: item.lastActivityAt ? parseTimestamp(item.lastActivityAt) : new Date(),
    };
    if (item.status) {
      updateDoc.status = item.status;
    }
    if (item.metadata !== undefined) {
      updateDoc.metadata = scrubSensitiveData(item.metadata);
    }

    await ExternalAppUser.findOneAndUpdate(
      { applicationId: ctx.application._id, externalUserId: extId },
      {
        $set: updateDoc,
        $setOnInsert: {
          registeredAt: item.registeredAt ? parseTimestamp(item.registeredAt) : new Date(),
          ...(item.status ? {} : { status: "active" }),
        },
      },
      { upsert: true, new: true }
    );
  }

  await touchApplicationActivity(ctx);
  return { synced: users.length };
}

export async function recordBatch(
  ctx: SdkAuthContext,
  batch: {
    health?: HealthIngestInput;
    events?: EventIngestInput[];
    errors?: ErrorIngestInput[];
    metrics?: MetricIngestInput[];
    aiUsage?: AiUsageIngestInput[];
  }
) {
  const results = {
    healthRecorded: false,
    eventsAccepted: 0,
    errorsAccepted: 0,
    metricsAccepted: 0,
    aiUsageAccepted: 0,
  };

  if (batch.health) {
    await recordHealthReport(ctx, batch.health);
    results.healthRecorded = true;
  }
  if (batch.events && batch.events.length > 0) {
    const res = await recordEvents(ctx, batch.events);
    results.eventsAccepted = res.accepted;
  }
  if (batch.errors && batch.errors.length > 0) {
    const res = await recordErrors(ctx, batch.errors);
    results.errorsAccepted = res.accepted;
  }
  if (batch.metrics && batch.metrics.length > 0) {
    const res = await recordMetrics(ctx, batch.metrics);
    results.metricsAccepted = res.accepted;
  }
  if (batch.aiUsage && batch.aiUsage.length > 0) {
    const res = await recordAiUsage(ctx, batch.aiUsage);
    results.aiUsageAccepted = res.accepted;
  }

  return results;
}

export async function getSdkAppStats(ctx: SdkAuthContext) {
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const filter = {
    applicationId: ctx.application._id,
    environmentId: ctx.environment._id,
    recordedAt: { $gte: since },
  };

  const [latestHealth, events24h, openErrors, metrics24h] = await Promise.all([
    ApplicationHealthCheck.findOne({
      applicationId: ctx.application._id,
      environmentId: ctx.environment._id,
    }).sort({ recordedAt: -1 }),
    ApplicationEvent.countDocuments(filter),
    ErrorEvent.countDocuments({
      applicationId: ctx.application._id,
      environmentId: ctx.environment._id,
      resolutionStatus: { $in: ["open", "acknowledged"] },
    }),
    ApiMetric.countDocuments(filter),
  ]);

  return {
    application: {
      publicAppId: ctx.application.publicAppId,
      name: ctx.application.name,
      version: ctx.application.version,
      environment: ctx.environment.name,
      lastActivityAt: ctx.application.lastActivityAt,
    },
    last24Hours: {
      eventsCount: events24h,
      apiRequestsCount: metrics24h,
      openErrorGroupsCount: openErrors,
      latestHealthStatus: latestHealth?.status ?? null,
    },
  };
}

export async function getApplicationTelemetry(
  workspaceId: mongoose.Types.ObjectId,
  applicationId: string,
  environmentName?: EnvironmentName
) {
  const app = await Application.findOne({ _id: applicationId, workspaceId });
  if (!app) {
    throw new NotFoundError("Application not found in this workspace");
  }

  const baseFilter: Record<string, unknown> = {
    workspaceId,
    applicationId: app._id,
  };

  if (environmentName) {
    const envDoc = await ApplicationEnvironment.findOne({
      workspaceId,
      applicationId: app._id,
      name: environmentName,
    });
    if (!envDoc) {
      throw new BadRequestError(`Environment '${environmentName}' is not configured on this app`);
    }
    baseFilter.environmentId = envDoc._id;
  }

  const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000);

  const [
    latestHealth,
    recentHealthChecks,
    recentEvents,
    recentErrors,
    recentMetrics,
    events24hCount,
    metrics24h,
  ] = await Promise.all([
    ApplicationHealthCheck.findOne(baseFilter).sort({ recordedAt: -1 }),
    ApplicationHealthCheck.find(baseFilter).sort({ recordedAt: -1 }).limit(10),
    ApplicationEvent.find(baseFilter).sort({ recordedAt: -1 }).limit(20),
    ErrorEvent.find(baseFilter).sort({ lastSeenAt: -1 }).limit(20),
    ApiMetric.find(baseFilter).sort({ recordedAt: -1 }).limit(20),
    ApplicationEvent.countDocuments({ ...baseFilter, recordedAt: { $gte: since24h } }),
    ApiMetric.find({ ...baseFilter, recordedAt: { $gte: since24h } })
      .select("statusCode durationMs")
      .limit(2000),
  ]);

  const durations = metrics24h.map((m) => m.durationMs).sort((a, b) => a - b);
  const avgLatencyMs =
    durations.length > 0
      ? Math.round(durations.reduce((acc, v) => acc + v, 0) / durations.length)
      : null;
  const p95LatencyMs =
    durations.length > 0
      ? (durations[Math.min(durations.length - 1, Math.floor(durations.length * 0.95))] ?? null)
      : null;
  const errorResponses24h = metrics24h.filter((m) => m.statusCode >= 500).length;

  return {
    sdkConnected: Boolean(app.lastActivityAt),
    lastActivityAt: app.lastActivityAt,
    latestHealth: latestHealth
      ? {
          id: latestHealth._id.toString(),
          environment: latestHealth.environment,
          status: latestHealth.status,
          latencyMs: latestHealth.latencyMs,
          uptimeSeconds: latestHealth.uptimeSeconds,
          version: latestHealth.version,
          checks: latestHealth.checks,
          recordedAt: latestHealth.recordedAt,
        }
      : null,
    recentHealthChecks: recentHealthChecks.map((h) => ({
      id: h._id.toString(),
      environment: h.environment,
      status: h.status,
      latencyMs: h.latencyMs,
      recordedAt: h.recordedAt,
    })),
    summary24h: {
      eventsCount: events24hCount,
      apiRequestsCount: metrics24h.length,
      serverErrorResponsesCount: errorResponses24h,
      avgLatencyMs,
      p95LatencyMs,
      openErrorGroupsCount: recentErrors.filter((e) => e.resolutionStatus !== "resolved").length,
    },
    recentEvents: recentEvents.map((ev) => ({
      id: ev._id.toString(),
      environment: ev.environment,
      name: ev.name,
      externalUserId: ev.externalUserId,
      properties: ev.properties,
      recordedAt: ev.recordedAt,
    })),
    recentErrors: recentErrors.map((err) => ({
      id: err._id.toString(),
      environment: err.environment,
      name: err.name,
      message: err.message,
      category: err.category,
      severity: err.severity,
      occurrenceCount: err.occurrenceCount,
      resolutionStatus: err.resolutionStatus,
      stack: err.stack,
      firstSeenAt: err.firstSeenAt,
      lastSeenAt: err.lastSeenAt,
    })),
    recentMetrics: recentMetrics.map((m) => ({
      id: m._id.toString(),
      environment: m.environment,
      endpoint: m.endpoint,
      method: m.method,
      statusCode: m.statusCode,
      durationMs: m.durationMs,
      recordedAt: m.recordedAt,
    })),
  };
}
