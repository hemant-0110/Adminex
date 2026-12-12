import type mongoose from "mongoose";
import { ApiMetric } from "../models/ApiMetric.js";
import { Application } from "../models/Application.js";
import { ApplicationEnvironment } from "../models/ApplicationEnvironment.js";
import { ErrorEvent } from "../models/ErrorEvent.js";
import { getAiAnalyticsOverview } from "./aiIntelligence.service.js";

export interface AssistantResponse {
  answer: string;
  dataWindow: string;
  actionBlocked: boolean;
  providerMode: "grounded_deterministic";
  citations: Array<{ label: string; value: string }>;
}

const DESTRUCTIVE_INTENT_PATTERN =
  /\b(delete|drop|remove|revoke|suspend|disable|terminate|destroy|reset\s+password|change\s+role)\b/i;

export async function queryOperationalAssistant(
  workspaceId: mongoose.Types.ObjectId,
  question: string
): Promise<AssistantResponse> {
  const trimmed = question.trim();

  if (DESTRUCTIVE_INTENT_PATTERN.test(trimmed)) {
    return {
      answer:
        "I operate strictly in read-only operational intelligence mode and cannot execute destructive or administrative mutations (such as deleting applications, revoking keys, or changing permissions). Please perform authorized changes directly through the Adminex management views.",
      dataWindow: "N/A",
      actionBlocked: true,
      providerMode: "grounded_deterministic",
      citations: [],
    };
  }

  const since7d = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

  const [apps, metrics7d, openErrors, envHealth, aiAnalytics30d] = await Promise.all([
    Application.find({ workspaceId, status: "active" }).select("_id name publicAppId"),
    ApiMetric.find({ workspaceId, recordedAt: { $gte: since7d } }).select(
      "applicationId statusCode durationMs endpoint method"
    ),
    ErrorEvent.find({
      workspaceId,
      resolutionStatus: { $in: ["open", "acknowledged"] },
    })
      .sort({ occurrenceCount: -1, lastSeenAt: -1 })
      .limit(10),
    ApplicationEnvironment.find({ workspaceId, healthStatus: "unhealthy" }).select(
      "applicationId name lastError consecutiveFailures"
    ),
    getAiAnalyticsOverview(workspaceId, { range: "30d" }),
  ]);

  const appNameMap = new Map(apps.map((a) => [a._id.toString(), a.name]));

  // Compute error rate per app over last 7d
  const appStats = new Map<
    string,
    { name: string; total: number; errors5xx: number; avgLatency: number; sumLatency: number }
  >();
  for (const m of metrics7d) {
    const id = m.applicationId.toString();
    const current = appStats.get(id) ?? {
      name: appNameMap.get(id) ?? "Application",
      total: 0,
      errors5xx: 0,
      avgLatency: 0,
      sumLatency: 0,
    };
    current.total += 1;
    if (m.statusCode >= 500) current.errors5xx += 1;
    current.sumLatency += m.durationMs;
    current.avgLatency = Math.round(current.sumLatency / current.total);
    appStats.set(id, current);
  }

  const rankedByErrorRate = Array.from(appStats.values())
    .map((s) => ({
      ...s,
      errorRatePct: s.total > 0 ? Number(((s.errors5xx / s.total) * 100).toFixed(2)) : 0,
    }))
    .sort((a, b) => b.errorRatePct - a.errorRatePct || b.errors5xx - a.errors5xx);

  const lower = trimmed.toLowerCase();

  // 1) Highest error rate question
  if (lower.includes("error rate") || (lower.includes("highest") && lower.includes("error"))) {
    if (rankedByErrorRate.length === 0 || rankedByErrorRate[0]!.errors5xx === 0) {
      return {
        answer:
          apps.length === 0
            ? "No active applications are registered in this workspace yet."
            : `No 5xx API errors were recorded across ${apps.length} active application(s) in the last 7 days (${metrics7d.length} total requests). Open error groups: ${openErrors.length}.`,
        dataWindow: "Last 7 days",
        actionBlocked: false,
        providerMode: "grounded_deterministic",
        citations: [
          { label: "Requests (7d)", value: String(metrics7d.length) },
          { label: "Open error groups", value: String(openErrors.length) },
        ],
      };
    }

    const top = rankedByErrorRate[0]!;
    return {
      answer: `${top.name} has the highest 5xx error rate over the last 7 days at ${top.errorRatePct}% (${top.errors5xx} server errors out of ${top.total} recorded requests).`,
      dataWindow: "Last 7 days",
      actionBlocked: false,
      providerMode: "grounded_deterministic",
      citations: [
        { label: "Top Error App", value: top.name },
        { label: "5xx Error Rate", value: `${top.errorRatePct}%` },
        { label: "5xx / Total", value: `${top.errors5xx} / ${top.total}` },
      ],
    };
  }

  // 2) AI tokens / most expensive app / most expensive provider
  if (
    lower.includes("token") ||
    lower.includes("cost") ||
    lower.includes("expensive") ||
    lower.includes("provider") ||
    lower.includes("ai")
  ) {
    if (aiAnalytics30d.summary.totalRequests === 0) {
      return {
        answer:
          "No AI usage records have been ingested into this workspace in the last 30 days. Instrument your application with `adminex.trackAiUsage(...)` or POST to `/api/v1/ingest/ai-usage` to populate token and cost analytics.",
        dataWindow: "Last 30 days",
        actionBlocked: false,
        providerMode: "grounded_deterministic",
        citations: [{ label: "AI Requests (30d)", value: "0" }],
      };
    }

    const topApp = aiAnalytics30d.byApplication[0];
    const topProvider = aiAnalytics30d.byProvider[0];
    const costNote =
      aiAnalytics30d.summary.providerVerifiedCostUsd > 0
        ? `($${aiAnalytics30d.summary.providerVerifiedCostUsd} provider-verified, $${aiAnalytics30d.summary.estimatedCostUsd} estimated)`
        : `(estimated from reference model pricing; $0 provider-verified billing linked)`;

    if (lower.includes("provider")) {
      return {
        answer: `${topProvider!.provider} is the highest-cost AI provider over the last 30 days at $${topProvider!.totalCostUsd} across ${topProvider!.requests} requests and ${topProvider!.totalTokens.toLocaleString("en-US")} tokens ${costNote}.`,
        dataWindow: "Last 30 days",
        actionBlocked: false,
        providerMode: "grounded_deterministic",
        citations: [
          { label: "Top Provider", value: topProvider!.provider },
          { label: "Provider Cost (30d)", value: `$${topProvider!.totalCostUsd}` },
          { label: "Total Tokens", value: topProvider!.totalTokens.toLocaleString("en-US") },
        ],
      };
    }

    return {
      answer: `${topApp!.applicationName} consumed the most AI resources over the last 30 days with ${topApp!.totalTokens.toLocaleString("en-US")} total tokens (${topApp!.inputTokens.toLocaleString("en-US")} input / ${topApp!.outputTokens.toLocaleString("en-US")} output) and $${topApp!.totalCostUsd} total spend ${costNote}. Workspace total: $${aiAnalytics30d.summary.totalCostUsd}.`,
      dataWindow: "Last 30 days",
      actionBlocked: false,
      providerMode: "grounded_deterministic",
      citations: [
        { label: "Top AI App", value: topApp!.applicationName },
        { label: "App Tokens (30d)", value: topApp!.totalTokens.toLocaleString("en-US") },
        { label: "Workspace AI Spend (30d)", value: `$${aiAnalytics30d.summary.totalCostUsd}` },
      ],
    };
  }

  // 3) Cause of recent API failures
  if (lower.includes("fail") || lower.includes("cause") || lower.includes("outage")) {
    const failingEndpoints = metrics7d.filter((m) => m.statusCode >= 500);
    const endpointCounts = new Map<string, number>();
    for (const m of failingEndpoints) {
      const k = `${m.method} ${m.endpoint}`;
      endpointCounts.set(k, (endpointCounts.get(k) ?? 0) + 1);
    }
    const topEndpoint = Array.from(endpointCounts.entries()).sort((a, b) => b[1] - a[1])[0];
    const topError = openErrors[0];

    if (failingEndpoints.length === 0 && openErrors.length === 0 && envHealth.length === 0) {
      return {
        answer:
          "No API failures, open error groups, or unhealthy environment probes were observed over the last 7 days.",
        dataWindow: "Last 7 days",
        actionBlocked: false,
        providerMode: "grounded_deterministic",
        citations: [{ label: "5xx Failures (7d)", value: "0" }],
      };
    }

    const parts: string[] = [];
    if (failingEndpoints.length > 0 && topEndpoint) {
      parts.push(
        `${failingEndpoints.length} 5xx responses occurred in the last 7 days (most affected endpoint: ${topEndpoint[0]} with ${topEndpoint[1]} failures)`
      );
    }
    if (topError) {
      parts.push(
        `top open error group is "${topError.message}" (${topError.occurrenceCount} occurrences in ${appNameMap.get(topError.applicationId.toString()) ?? "app"})`
      );
    }
    if (envHealth.length > 0) {
      parts.push(
        `${envHealth.length} environment(s) currently failing health checks (latest: ${envHealth[0]!.lastError ?? "unhealthy"})`
      );
    }

    return {
      answer: `Observed failure signals: ${parts.join("; ")}.`,
      dataWindow: "Last 7 days",
      actionBlocked: false,
      providerMode: "grounded_deterministic",
      citations: [
        { label: "5xx Responses (7d)", value: String(failingEndpoints.length) },
        { label: "Open Error Groups", value: String(openErrors.length) },
        { label: "Unhealthy Envs", value: String(envHealth.length) },
      ],
    };
  }

  // 4) General 7-day operational summary
  const total5xx = metrics7d.filter((m) => m.statusCode >= 500).length;
  const topAppLine =
    rankedByErrorRate[0] && rankedByErrorRate[0].total > 0
      ? `Highest traffic/error app: ${rankedByErrorRate[0].name} (${rankedByErrorRate[0].errorRatePct}% 5xx rate).`
      : "No API traffic recorded in the last 7 days.";

  return {
    answer: `Workspace Operational Summary (Last 7 days): ${apps.length} active application(s), ${metrics7d.length} API requests (${total5xx} 5xx errors), ${openErrors.length} open error group(s), and ${envHealth.length} unhealthy environment(s). ${topAppLine} AI spend over the last 30 days: $${aiAnalytics30d.summary.totalCostUsd} across ${aiAnalytics30d.summary.totalTokens.toLocaleString("en-US")} tokens ($${aiAnalytics30d.summary.providerVerifiedCostUsd} provider-verified, $${aiAnalytics30d.summary.estimatedCostUsd} estimated).`,
    dataWindow: "Last 7 days (AI: 30 days)",
    actionBlocked: false,
    providerMode: "grounded_deterministic",
    citations: [
      { label: "Active Apps", value: String(apps.length) },
      { label: "API Requests (7d)", value: String(metrics7d.length) },
      { label: "Open Error Groups", value: String(openErrors.length) },
      { label: "AI Cost (30d)", value: `$${aiAnalytics30d.summary.totalCostUsd}` },
    ],
  };
}
