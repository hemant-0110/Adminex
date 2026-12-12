import mongoose from "mongoose";
import { AlertEvent } from "../models/AlertEvent.js";
import { AlertRule, type AlertRuleMetric } from "../models/AlertRule.js";
import { ApiMetric } from "../models/ApiMetric.js";
import { Application } from "../models/Application.js";
import {
  ApplicationEnvironment,
  type EnvironmentName,
} from "../models/ApplicationEnvironment.js";
import { ApplicationHealthCheck } from "../models/ApplicationHealthCheck.js";
import { ErrorEvent, type ErrorResolutionStatus } from "../models/ErrorEvent.js";
import { WorkspaceActivity } from "../models/WorkspaceActivity.js";
import { BadRequestError, NotFoundError } from "../utils/AppError.js";
import {
  evaluateEnvironmentAlertRules,
  runProbeForEnvironment,
} from "./healthProbe.service.js";

export type MonitoringTimeRange = "1h" | "24h" | "7d";

const SLOW_REQUEST_THRESHOLD_MS = 500;

function getRangeConfig(range: MonitoringTimeRange) {
  const now = Date.now();
  if (range === "1h") {
    return {
      start: new Date(now - 60 * 60 * 1000),
      bucketMs: 5 * 60 * 1000,
      bucketCount: 12,
      formatLabel: (d: Date) =>
        d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    };
  }
  if (range === "7d") {
    return {
      start: new Date(now - 7 * 24 * 60 * 60 * 1000),
      bucketMs: 24 * 60 * 60 * 1000,
      bucketCount: 7,
      formatLabel: (d: Date) =>
        d.toLocaleDateString([], { month: "short", day: "numeric" }),
    };
  }
  return {
    start: new Date(now - 24 * 60 * 60 * 1000),
    bucketMs: 60 * 60 * 1000,
    bucketCount: 24,
    formatLabel: (d: Date) =>
      d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
  };
}

function percentile(sortedAsc: number[], p: number): number | null {
  if (sortedAsc.length === 0) return null;
  const idx = Math.min(sortedAsc.length - 1, Math.floor(sortedAsc.length * p));
  return sortedAsc[idx] ?? null;
}

export async function getWorkspaceMonitoringOverview(
  workspaceId: mongoose.Types.ObjectId,
  filters: {
    applicationId?: string;
    environment?: EnvironmentName;
    range: MonitoringTimeRange;
  }
) {
  const apps = await Application.find({ workspaceId, status: "active" }).select(
    "_id name publicAppId"
  );
  const appMap = new Map(apps.map((a) => [a._id.toString(), a]));

  if (filters.applicationId && !mongoose.Types.ObjectId.isValid(filters.applicationId)) {
    throw new BadRequestError("Invalid applicationId filter");
  }

  const scopeFilter: Record<string, unknown> = { workspaceId };
  if (filters.applicationId) {
    scopeFilter.applicationId = new mongoose.Types.ObjectId(filters.applicationId);
  }
  if (filters.environment) {
    scopeFilter.environment = filters.environment;
  }

  const rangeCfg = getRangeConfig(filters.range);
  const timeScopeFilter = {
    ...scopeFilter,
    recordedAt: { $gte: rangeCfg.start },
  };

  const envFilter: Record<string, unknown> = {
    workspaceId,
    applicationId: filters.applicationId
      ? new mongoose.Types.ObjectId(filters.applicationId)
      : { $in: apps.map((a) => a._id) },
  };
  if (filters.environment) {
    envFilter.name = filters.environment;
  }

  const [metrics, healthChecks, errors, environments, alertRules] =
    await Promise.all([
      ApiMetric.find(timeScopeFilter).sort({ recordedAt: 1 }).limit(5000),
      ApplicationHealthCheck.find(timeScopeFilter).sort({ recordedAt: -1 }).limit(200),
      ErrorEvent.find(scopeFilter).sort({ lastSeenAt: -1 }).limit(50),
      ApplicationEnvironment.find(envFilter).sort({ applicationId: 1, name: 1 }),
      AlertRule.find({ workspaceId }).sort({ createdAt: -1 }),
    ]);

  // Evaluate metric-based rules cleanly against latest data before reading alert events
  for (const envDoc of environments) {
    const appName = appMap.get(envDoc.applicationId.toString())?.name ?? "Application";
    await evaluateEnvironmentAlertRules(envDoc, appName);
  }

  const alertEvents = await AlertEvent.find({ workspaceId })
    .sort({ recordedAt: -1 })
    .limit(25);

  // Summary metrics
  const totalRequests = metrics.length;
  const errorRequests5xx = metrics.filter((m) => m.statusCode >= 500).length;
  const clientErrorRequests4xx = metrics.filter(
    (m) => m.statusCode >= 400 && m.statusCode < 500
  ).length;
  const slowRequestsCount = metrics.filter(
    (m) => m.durationMs > SLOW_REQUEST_THRESHOLD_MS
  ).length;
  const durations = metrics.map((m) => m.durationMs).sort((a, b) => a - b);

  const avgLatencyMs =
    durations.length > 0
      ? Math.round(durations.reduce((sum, v) => sum + v, 0) / durations.length)
      : null;
  const p95LatencyMs = percentile(durations, 0.95);
  const p99LatencyMs = durations.length >= 20 ? percentile(durations, 0.99) : null;
  const errorRatePct =
    totalRequests > 0 ? Number(((errorRequests5xx / totalRequests) * 100).toFixed(2)) : 0;

  const healthyChecksCount = healthChecks.filter((h) => h.status === "healthy").length;
  const uptimePct =
    healthChecks.length > 0
      ? Number(((healthyChecksCount / healthChecks.length) * 100).toFixed(2))
      : null;

  // Build time series buckets from actual metric timestamps
  const startMs = rangeCfg.start.getTime();
  const buckets = Array.from({ length: rangeCfg.bucketCount }, (_, index) => {
    const bucketStart = new Date(startMs + index * rangeCfg.bucketMs);
    return {
      label: rangeCfg.formatLabel(bucketStart),
      requests: 0,
      errors: 0,
      durations: [] as number[],
    };
  });

  for (const m of metrics) {
    const idx = Math.floor((m.recordedAt.getTime() - startMs) / rangeCfg.bucketMs);
    const bucket = buckets[Math.max(0, Math.min(buckets.length - 1, idx))];
    if (!bucket) continue;
    bucket.requests += 1;
    if (m.statusCode >= 500) {
      bucket.errors += 1;
    }
    bucket.durations.push(m.durationMs);
  }

  const timeSeries = buckets.map((b) => {
    const sorted = [...b.durations].sort((x, y) => x - y);
    return {
      label: b.label,
      requests: b.requests,
      errors: b.errors,
      errorRatePct:
        b.requests > 0 ? Number(((b.errors / b.requests) * 100).toFixed(1)) : 0,
      avgLatencyMs:
        sorted.length > 0
          ? Math.round(sorted.reduce((sum, v) => sum + v, 0) / sorted.length)
          : 0,
      p95LatencyMs: percentile(sorted, 0.95) ?? 0,
    };
  });

  // Endpoint breakdown
  const endpointGroups = new Map<
    string,
    { method: string; endpoint: string; requests: number; errors: number; durations: number[] }
  >();
  for (const m of metrics) {
    const key = `${m.method} ${m.endpoint}`;
    const existing = endpointGroups.get(key) ?? {
      method: m.method,
      endpoint: m.endpoint,
      requests: 0,
      errors: 0,
      durations: [],
    };
    existing.requests += 1;
    if (m.statusCode >= 500) existing.errors += 1;
    existing.durations.push(m.durationMs);
    endpointGroups.set(key, existing);
  }

  const endpoints = Array.from(endpointGroups.values())
    .sort((a, b) => b.requests - a.requests)
    .slice(0, 15)
    .map((ep) => {
      const sorted = [...ep.durations].sort((x, y) => x - y);
      return {
        method: ep.method,
        endpoint: ep.endpoint,
        requests: ep.requests,
        errors: ep.errors,
        errorRatePct: Number(((ep.errors / ep.requests) * 100).toFixed(1)),
        avgLatencyMs: Math.round(sorted.reduce((s, v) => s + v, 0) / sorted.length),
        p95LatencyMs: percentile(sorted, 0.95) ?? 0,
      };
    });

  return {
    range: filters.range,
    applications: apps.map((a) => ({
      id: a._id.toString(),
      name: a.name,
      publicAppId: a.publicAppId,
    })),
    summary: {
      totalRequests,
      clientErrorRequests4xx,
      errorRequests5xx,
      errorRatePct,
      slowRequestsCount,
      avgLatencyMs,
      p95LatencyMs,
      p99LatencyMs,
      uptimePct,
      totalHealthChecks: healthChecks.length,
      openErrorGroupsCount: errors.filter((e) => e.resolutionStatus !== "resolved").length,
      activeAlertRulesCount: alertRules.filter((r) => r.enabled).length,
      recentAlertTriggersCount: alertEvents.length,
    },
    timeSeries,
    endpoints,
    environmentsHealth: environments.map((e) => ({
      environmentId: e._id.toString(),
      applicationId: e.applicationId.toString(),
      applicationName: appMap.get(e.applicationId.toString())?.name ?? "Application",
      environment: e.name,
      healthCheckUrl: e.healthCheckUrl,
      healthCheckIntervalSec: e.healthCheckIntervalSec,
      healthStatus: e.healthStatus,
      consecutiveFailures: e.consecutiveFailures,
      lastCheckedAt: e.lastCheckedAt,
      lastSuccessAt: e.lastSuccessAt,
      lastStatusCode: e.lastStatusCode,
      lastLatencyMs: e.lastLatencyMs,
      lastError: e.lastError,
    })),
    recentHealthChecks: healthChecks.slice(0, 20).map((h) => ({
      id: h._id.toString(),
      applicationId: h.applicationId.toString(),
      applicationName: appMap.get(h.applicationId.toString())?.name ?? "Application",
      environment: h.environment,
      source: h.source,
      status: h.status,
      latencyMs: h.latencyMs,
      recordedAt: h.recordedAt,
    })),
    errors: errors.map((err) => ({
      id: err._id.toString(),
      applicationId: err.applicationId.toString(),
      applicationName: appMap.get(err.applicationId.toString())?.name ?? "Application",
      environment: err.environment,
      name: err.name,
      message: err.message,
      category: err.category,
      severity: err.severity,
      stack: err.stack,
      occurrenceCount: err.occurrenceCount,
      resolutionStatus: err.resolutionStatus,
      firstSeenAt: err.firstSeenAt,
      lastSeenAt: err.lastSeenAt,
    })),
    alertRules: alertRules.map((r) => ({
      id: r._id.toString(),
      applicationId: r.applicationId ? r.applicationId.toString() : null,
      applicationName: r.applicationId
        ? (appMap.get(r.applicationId.toString())?.name ?? "Application")
        : "All Applications",
      environment: r.environment,
      name: r.name,
      metric: r.metric,
      threshold: r.threshold,
      windowMinutes: r.windowMinutes,
      enabled: r.enabled,
      lastTriggeredAt: r.lastTriggeredAt,
      createdAt: r.createdAt,
    })),
    recentAlertEvents: alertEvents.map((ev) => ({
      id: ev._id.toString(),
      ruleId: ev.ruleId.toString(),
      applicationId: ev.applicationId.toString(),
      applicationName: appMap.get(ev.applicationId.toString())?.name ?? "Application",
      environment: ev.environment,
      metric: ev.metric,
      state: ev.state,
      observedValue: ev.observedValue,
      threshold: ev.threshold,
      message: ev.message,
      recordedAt: ev.recordedAt,
    })),
  };
}

export async function updateErrorResolution(
  workspaceId: mongoose.Types.ObjectId,
  errorId: string,
  resolutionStatus: ErrorResolutionStatus,
  actorId: string,
  actorName: string
) {
  if (!mongoose.Types.ObjectId.isValid(errorId)) {
    throw new BadRequestError("Invalid errorId");
  }

  const errDoc = await ErrorEvent.findOne({ _id: errorId, workspaceId });
  if (!errDoc) {
    throw new NotFoundError("Error group not found in this workspace");
  }

  errDoc.resolutionStatus = resolutionStatus;
  await errDoc.save();

  await WorkspaceActivity.create({
    workspaceId,
    actorId,
    actorName,
    action: "error.status_updated",
    summary: `Marked error "${errDoc.message.slice(0, 60)}" as ${resolutionStatus}`,
    metadata: { errorId: errDoc._id.toString(), resolutionStatus },
  });

  return {
    id: errDoc._id.toString(),
    resolutionStatus: errDoc.resolutionStatus,
  };
}

export async function createAlertRule(
  workspaceId: mongoose.Types.ObjectId,
  actorId: string,
  actorName: string,
  input: {
    name: string;
    applicationId?: string | null;
    environment: EnvironmentName | "all";
    metric: AlertRuleMetric;
    threshold: number;
    windowMinutes?: number;
  }
) {
  let appObjectId: mongoose.Types.ObjectId | null = null;
  if (input.applicationId) {
    if (!mongoose.Types.ObjectId.isValid(input.applicationId)) {
      throw new BadRequestError("Invalid applicationId");
    }
    const app = await Application.findOne({
      _id: input.applicationId,
      workspaceId,
    });
    if (!app) {
      throw new NotFoundError("Application not found in this workspace");
    }
    appObjectId = app._id;
  }

  const rule = await AlertRule.create({
    workspaceId,
    applicationId: appObjectId,
    environment: input.environment,
    name: input.name.trim(),
    metric: input.metric,
    threshold: input.threshold,
    windowMinutes: input.windowMinutes ?? 15,
    enabled: true,
    createdBy: actorId,
  });

  await WorkspaceActivity.create({
    workspaceId,
    actorId,
    actorName,
    action: "alert_rule.created",
    summary: `Created alert rule "${rule.name}" (${rule.metric} >= ${rule.threshold})`,
    metadata: { ruleId: rule._id.toString() },
  });

  return {
    id: rule._id.toString(),
    name: rule.name,
    metric: rule.metric,
    threshold: rule.threshold,
    environment: rule.environment,
    enabled: rule.enabled,
  };
}

export async function toggleAlertRule(
  workspaceId: mongoose.Types.ObjectId,
  ruleId: string,
  enabled: boolean
) {
  if (!mongoose.Types.ObjectId.isValid(ruleId)) {
    throw new BadRequestError("Invalid alert rule ID");
  }
  const rule = await AlertRule.findOne({ _id: ruleId, workspaceId });
  if (!rule) {
    throw new NotFoundError("Alert rule not found");
  }
  rule.enabled = enabled;
  await rule.save();
  return { id: rule._id.toString(), enabled: rule.enabled };
}

export async function deleteAlertRule(
  workspaceId: mongoose.Types.ObjectId,
  ruleId: string
): Promise<void> {
  if (!mongoose.Types.ObjectId.isValid(ruleId)) {
    throw new BadRequestError("Invalid alert rule ID");
  }
  const deleted = await AlertRule.deleteOne({ _id: ruleId, workspaceId });
  if (deleted.deletedCount === 0) {
    throw new NotFoundError("Alert rule not found");
  }
}

export async function triggerEnvironmentHealthProbe(
  workspaceId: mongoose.Types.ObjectId,
  environmentId: string
) {
  if (!mongoose.Types.ObjectId.isValid(environmentId)) {
    throw new BadRequestError("Invalid environmentId");
  }
  const envDoc = await ApplicationEnvironment.findOne({
    _id: environmentId,
    workspaceId,
  });
  if (!envDoc) {
    throw new NotFoundError("Environment not found in this workspace");
  }
  if (!envDoc.healthCheckUrl) {
    throw new BadRequestError("Configure a healthCheckUrl for this environment before running a probe");
  }

  const app = await Application.findById(envDoc.applicationId).select("name");
  return runProbeForEnvironment(envDoc, app?.name ?? "Application");
}
