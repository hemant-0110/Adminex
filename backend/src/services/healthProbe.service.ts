import { isDatabaseConnected } from "../config/database.js";
import { env } from "../config/env.js";
import { logger } from "../config/logger.js";
import { AlertEvent } from "../models/AlertEvent.js";
import { AlertRule } from "../models/AlertRule.js";
import { ApiMetric } from "../models/ApiMetric.js";
import { Application } from "../models/Application.js";
import {
  ApplicationEnvironment,
  type ApplicationEnvironmentDocument,
} from "../models/ApplicationEnvironment.js";
import { ApplicationHealthCheck } from "../models/ApplicationHealthCheck.js";
import { WorkspaceActivity } from "../models/WorkspaceActivity.js";
import { dispatchAutomationTrigger } from "./automation.service.js";
import { ensureProbeIncident } from "./incident.service.js";
import { emitWorkspaceNotification } from "./notification.service.js";

let schedulerTimer: ReturnType<typeof setInterval> | null = null;
let cycleRunning = false;

export async function evaluateEnvironmentAlertRules(
  envDoc: ApplicationEnvironmentDocument,
  appName: string
): Promise<void> {
  const rules = await AlertRule.find({
    workspaceId: envDoc.workspaceId,
    enabled: true,
    $and: [
      { $or: [{ applicationId: null }, { applicationId: envDoc.applicationId }] },
      { $or: [{ environment: "all" }, { environment: envDoc.name }] },
    ],
  });

  if (rules.length === 0) return;

  const now = new Date();

  for (const rule of rules) {
    let observedValue: number | null = null;
    let breached = false;
    let message = "";

    if (rule.metric === "downtime") {
      observedValue = envDoc.consecutiveFailures;
      breached = envDoc.healthStatus === "unhealthy" && observedValue >= rule.threshold;
      message = `${appName} (${envDoc.name}) failed ${observedValue} consecutive health checks (threshold: ${rule.threshold})`;
    } else if (rule.metric === "high_latency") {
      if (envDoc.lastLatencyMs !== null) {
        observedValue = envDoc.lastLatencyMs;
        breached = observedValue > rule.threshold;
        message = `${appName} (${envDoc.name}) latency ${observedValue}ms exceeded ${rule.threshold}ms`;
      }
    } else {
      const windowStart = new Date(now.getTime() - rule.windowMinutes * 60 * 1000);
      const recentMetrics = await ApiMetric.find({
        workspaceId: envDoc.workspaceId,
        applicationId: envDoc.applicationId,
        environmentId: envDoc._id,
        recordedAt: { $gte: windowStart },
      }).select("statusCode");

      if (rule.metric === "traffic_spike") {
        observedValue = recentMetrics.length;
        breached = observedValue > rule.threshold;
        message = `${appName} (${envDoc.name}) received ${observedValue} requests in ${rule.windowMinutes}m (threshold: ${rule.threshold})`;
      } else if (rule.metric === "error_rate" && recentMetrics.length > 0) {
        const errors5xx = recentMetrics.filter((m) => m.statusCode >= 500).length;
        observedValue = Number(((errors5xx / recentMetrics.length) * 100).toFixed(1));
        breached = observedValue > rule.threshold;
        message = `${appName} (${envDoc.name}) 5xx error rate ${observedValue}% exceeded ${rule.threshold}%`;
      }
    }

    if (breached && observedValue !== null) {
      const recentlyTriggered =
        rule.lastTriggeredAt && now.getTime() - rule.lastTriggeredAt.getTime() < 60_000;
      if (!recentlyTriggered || env.isTest) {
        await AlertEvent.create({
          workspaceId: envDoc.workspaceId,
          ruleId: rule._id,
          applicationId: envDoc.applicationId,
          environment: envDoc.name,
          metric: rule.metric,
          state: "triggered",
          observedValue,
          threshold: rule.threshold,
          message,
          recordedAt: now,
        });
        rule.lastTriggeredAt = now;
        await rule.save();

        const catMap = {
          downtime: "downtime",
          error_rate: "api_error",
          high_latency: "high_latency",
          traffic_spike: "usage_threshold",
        } as const;

        await emitWorkspaceNotification({
          workspaceId: envDoc.workspaceId,
          applicationId: envDoc.applicationId,
          category: catMap[rule.metric],
          severity: rule.metric === "downtime" ? "critical" : "warning",
          title: `Alert Triggered: ${rule.name}`,
          message,
        });

        await dispatchAutomationTrigger(envDoc.workspaceId, "monitoring.alert_triggered", {
          ruleId: rule._id.toString(),
          ruleName: rule.name,
          metric: rule.metric,
          observedValue,
          threshold: rule.threshold,
          applicationId: envDoc.applicationId.toString(),
          applicationName: appName,
          environment: envDoc.name,
          errorMessage: message,
        });
      }
    }
  }
}

export async function runProbeForEnvironment(
  envDoc: ApplicationEnvironmentDocument,
  appName: string
) {
  if (!envDoc.healthCheckUrl) {
    return null;
  }

  const previousStatus = envDoc.healthStatus;
  const previousFailures = envDoc.consecutiveFailures;
  const start = performance.now();

  let statusCode: number | null = null;
  let errorMessage: string | null = null;
  let nextStatus: "healthy" | "unhealthy" = "unhealthy";

  try {
    const response = await fetch(envDoc.healthCheckUrl, {
      method: "GET",
      signal: AbortSignal.timeout(8000),
      headers: {
        "User-Agent": "Adminex-HealthProbe/1.0",
      },
    });
    statusCode = response.status;
    if (response.ok) {
      nextStatus = "healthy";
    } else {
      errorMessage = `HTTP ${response.status} ${response.statusText || ""}`.trim();
    }
  } catch (err) {
    errorMessage = err instanceof Error ? err.message : "Health probe request failed";
  }

  const latencyMs = Math.round(performance.now() - start);
  const now = new Date();

  envDoc.lastCheckedAt = now;
  envDoc.lastStatusCode = statusCode;
  envDoc.lastLatencyMs = latencyMs;
  envDoc.healthStatus = nextStatus;

  if (nextStatus === "healthy") {
    envDoc.consecutiveFailures = 0;
    envDoc.lastSuccessAt = now;
    envDoc.lastError = null;
  } else {
    envDoc.consecutiveFailures = previousFailures + 1;
    envDoc.lastError = errorMessage ?? "Health check failed";
  }

  await envDoc.save();

  const checkDoc = await ApplicationHealthCheck.create({
    workspaceId: envDoc.workspaceId,
    applicationId: envDoc.applicationId,
    environmentId: envDoc._id,
    environment: envDoc.name,
    source: "probe",
    status: nextStatus,
    latencyMs,
    checks: {
      statusCode,
      ...(errorMessage ? { error: errorMessage } : {}),
    },
    recordedAt: now,
  });

  if (nextStatus === "healthy" && previousStatus === "unhealthy") {
    await Promise.all([
      WorkspaceActivity.create({
        workspaceId: envDoc.workspaceId,
        actorId: null,
        actorName: "Adminex Monitor",
        action: "health.recovered",
        summary: `Recovered: "${appName}" (${envDoc.name}) is healthy again after ${previousFailures} failure(s)`,
        metadata: {
          applicationId: envDoc.applicationId.toString(),
          environment: envDoc.name,
        },
      }),
      emitWorkspaceNotification({
        workspaceId: envDoc.workspaceId,
        applicationId: envDoc.applicationId,
        category: "downtime",
        severity: "info",
        title: `Service Recovered: ${appName} (${envDoc.name})`,
        message: `Health checks recovered after ${previousFailures} consecutive failure(s).`,
      }),
      dispatchAutomationTrigger(envDoc.workspaceId, "application.recovered", {
        applicationId: envDoc.applicationId.toString(),
        applicationName: appName,
        environment: envDoc.name,
        previousFailures,
      }),
    ]);
  } else if (nextStatus === "unhealthy") {
    if (previousStatus !== "unhealthy") {
      await WorkspaceActivity.create({
        workspaceId: envDoc.workspaceId,
        actorId: null,
        actorName: "Adminex Monitor",
        action: "health.failed",
        summary: `Health probe failed for "${appName}" (${envDoc.name}): ${envDoc.lastError}`,
        metadata: {
          applicationId: envDoc.applicationId.toString(),
          environment: envDoc.name,
          statusCode,
        },
      });
    }
    await ensureProbeIncident(
      envDoc.workspaceId,
      envDoc.applicationId,
      appName,
      envDoc.name,
      envDoc.lastError ?? "Health check failed"
    );
    await dispatchAutomationTrigger(envDoc.workspaceId, "application.unavailable", {
      applicationId: envDoc.applicationId.toString(),
      applicationName: appName,
      environment: envDoc.name,
      statusCode,
      consecutiveFailures: envDoc.consecutiveFailures,
      errorMessage: envDoc.lastError ?? "Health check failed",
    });
  }

  await evaluateEnvironmentAlertRules(envDoc, appName);

  return {
    id: checkDoc._id.toString(),
    environmentId: envDoc._id.toString(),
    environment: envDoc.name,
    status: nextStatus,
    statusCode,
    latencyMs,
    consecutiveFailures: envDoc.consecutiveFailures,
    lastError: envDoc.lastError,
    recordedAt: now,
  };
}

export async function runDueHealthProbes(): Promise<number> {
  if (!isDatabaseConnected() || cycleRunning) {
    return 0;
  }

  cycleRunning = true;
  try {
    const activeApps = await Application.find({ status: "active" }).select("_id name");
    if (activeApps.length === 0) return 0;

    const appMap = new Map(activeApps.map((a) => [a._id.toString(), a.name]));
    const appIds = activeApps.map((a) => a._id);

    const configuredEnvs = await ApplicationEnvironment.find({
      applicationId: { $in: appIds },
      healthCheckUrl: { $nin: [null, ""] },
    });

    const nowMs = Date.now();
    const dueEnvs = configuredEnvs.filter((e) => {
      if (!e.lastCheckedAt) return true;
      return nowMs - e.lastCheckedAt.getTime() >= e.healthCheckIntervalSec * 1000;
    });

    let executed = 0;
    for (const envDoc of dueEnvs.slice(0, 20)) {
      const appName = appMap.get(envDoc.applicationId.toString()) ?? "Application";
      await runProbeForEnvironment(envDoc, appName);
      executed += 1;
    }

    return executed;
  } catch (err) {
    logger.warn("Health probe cycle encountered an error", {
      message: err instanceof Error ? err.message : String(err),
    });
    return 0;
  } finally {
    cycleRunning = false;
  }
}

export function startHealthProbeScheduler(): void {
  if (env.isTest || schedulerTimer) {
    return;
  }
  schedulerTimer = setInterval(() => {
    void runDueHealthProbes();
  }, 15_000);

  if (
    typeof schedulerTimer === "object" &&
    schedulerTimer !== null &&
    "unref" in schedulerTimer &&
    typeof (schedulerTimer as { unref?: () => void }).unref === "function"
  ) {
    (schedulerTimer as { unref: () => void }).unref();
  }
  logger.info("Health probe scheduler started (15s poll interval)");
}

export function stopHealthProbeScheduler(): void {
  if (schedulerTimer) {
    clearInterval(schedulerTimer);
    schedulerTimer = null;
  }
}
