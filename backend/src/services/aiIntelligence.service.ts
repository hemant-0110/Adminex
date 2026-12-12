import mongoose from "mongoose";
import { AiBudget, type AiBudgetScope } from "../models/AiBudget.js";
import { AiUsageRecord, type AiProvider } from "../models/AiUsageRecord.js";
import { Application } from "../models/Application.js";
import { WorkspaceActivity } from "../models/WorkspaceActivity.js";
import { BadRequestError, NotFoundError } from "../utils/AppError.js";
import { dispatchAutomationTrigger } from "./automation.service.js";

export type AiAnalyticsRange = "7d" | "30d" | "90d";

function getStartOfMonthUtc(): Date {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1, 0, 0, 0, 0));
}

function getRangeStart(range: AiAnalyticsRange): Date {
  const days = range === "7d" ? 7 : range === "90d" ? 90 : 30;
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000);
}

function roundUsd(value: number): number {
  return Number(value.toFixed(4));
}

export async function getAiAnalyticsOverview(
  workspaceId: mongoose.Types.ObjectId,
  filters: { applicationId?: string; provider?: AiProvider; range: AiAnalyticsRange }
) {
  if (filters.applicationId && !mongoose.Types.ObjectId.isValid(filters.applicationId)) {
    throw new BadRequestError("Invalid applicationId filter");
  }

  const apps = await Application.find({ workspaceId }).select("_id name publicAppId status");
  const appMap = new Map(apps.map((a) => [a._id.toString(), a]));

  const rangeStart = getRangeStart(filters.range);
  const query: Record<string, unknown> = {
    workspaceId,
    recordedAt: { $gte: rangeStart },
  };
  if (filters.applicationId) {
    query.applicationId = new mongoose.Types.ObjectId(filters.applicationId);
  }
  if (filters.provider) {
    query.provider = filters.provider;
  }

  const monthStart = getStartOfMonthUtc();

  const [records, mtdRecords, budgets] = await Promise.all([
    AiUsageRecord.find(query).sort({ recordedAt: 1 }).limit(10000),
    AiUsageRecord.find({ workspaceId, recordedAt: { $gte: monthStart } }).limit(10000),
    AiBudget.find({ workspaceId }).sort({ createdAt: -1 }),
  ]);

  let totalRequests = 0;
  let totalInputTokens = 0;
  let totalOutputTokens = 0;
  let totalTokens = 0;
  let estimatedCostUsd = 0;
  let providerVerifiedCostUsd = 0;
  let appReportedCostUsd = 0;
  let latencySum = 0;
  let latencyCount = 0;

  const byApplicationMap = new Map<
    string,
    {
      applicationId: string;
      applicationName: string;
      requests: number;
      inputTokens: number;
      outputTokens: number;
      totalTokens: number;
      estimatedCostUsd: number;
      verifiedCostUsd: number;
    }
  >();

  const byProviderMap = new Map<
    AiProvider,
    {
      provider: AiProvider;
      requests: number;
      totalTokens: number;
      estimatedCostUsd: number;
      verifiedCostUsd: number;
    }
  >();

  const byModelMap = new Map<
    string,
    {
      provider: AiProvider;
      model: string;
      requests: number;
      totalTokens: number;
      costUsd: number;
      latencySum: number;
      latencyCount: number;
    }
  >();

  const dailyTrendMap = new Map<
    string,
    { date: string; requests: number; totalTokens: number; costUsd: number }
  >();

  for (const r of records) {
    totalRequests += r.requestCount;
    totalInputTokens += r.inputTokens;
    totalOutputTokens += r.outputTokens;
    totalTokens += r.totalTokens;

    if (r.costSource === "provider_verified") {
      providerVerifiedCostUsd += r.estimatedCostUsd;
    } else if (r.costSource === "app_reported") {
      appReportedCostUsd += r.estimatedCostUsd;
    } else {
      estimatedCostUsd += r.estimatedCostUsd;
    }

    if (r.latencyMs !== null) {
      latencySum += r.latencyMs;
      latencyCount += 1;
    }

    const appIdStr = r.applicationId.toString();
    const appEntry = byApplicationMap.get(appIdStr) ?? {
      applicationId: appIdStr,
      applicationName: appMap.get(appIdStr)?.name ?? "Application",
      requests: 0,
      inputTokens: 0,
      outputTokens: 0,
      totalTokens: 0,
      estimatedCostUsd: 0,
      verifiedCostUsd: 0,
    };
    appEntry.requests += r.requestCount;
    appEntry.inputTokens += r.inputTokens;
    appEntry.outputTokens += r.outputTokens;
    appEntry.totalTokens += r.totalTokens;
    if (r.costSource === "provider_verified") {
      appEntry.verifiedCostUsd += r.estimatedCostUsd;
    } else {
      appEntry.estimatedCostUsd += r.estimatedCostUsd;
    }
    byApplicationMap.set(appIdStr, appEntry);

    const provEntry = byProviderMap.get(r.provider) ?? {
      provider: r.provider,
      requests: 0,
      totalTokens: 0,
      estimatedCostUsd: 0,
      verifiedCostUsd: 0,
    };
    provEntry.requests += r.requestCount;
    provEntry.totalTokens += r.totalTokens;
    if (r.costSource === "provider_verified") {
      provEntry.verifiedCostUsd += r.estimatedCostUsd;
    } else {
      provEntry.estimatedCostUsd += r.estimatedCostUsd;
    }
    byProviderMap.set(r.provider, provEntry);

    const modelKey = `${r.provider}:${r.modelName}`;
    const modelEntry = byModelMap.get(modelKey) ?? {
      provider: r.provider,
      model: r.modelName,
      requests: 0,
      totalTokens: 0,
      costUsd: 0,
      latencySum: 0,
      latencyCount: 0,
    };
    modelEntry.requests += r.requestCount;
    modelEntry.totalTokens += r.totalTokens;
    modelEntry.costUsd += r.estimatedCostUsd;
    if (r.latencyMs !== null) {
      modelEntry.latencySum += r.latencyMs;
      modelEntry.latencyCount += 1;
    }
    byModelMap.set(modelKey, modelEntry);

    const dayKey = r.recordedAt.toISOString().slice(0, 10);
    const dayEntry = dailyTrendMap.get(dayKey) ?? {
      date: dayKey,
      requests: 0,
      totalTokens: 0,
      costUsd: 0,
    };
    dayEntry.requests += r.requestCount;
    dayEntry.totalTokens += r.totalTokens;
    dayEntry.costUsd += r.estimatedCostUsd;
    dailyTrendMap.set(dayKey, dayEntry);
  }

  // Evaluate monthly budgets against month-to-date records
  const evaluatedBudgets = budgets.map((b) => {
    let mtdSpendUsd = 0;
    for (const mtd of mtdRecords) {
      if (b.scope === "workspace") {
        mtdSpendUsd += mtd.estimatedCostUsd;
      } else if (
        b.scope === "application" &&
        b.applicationId &&
        mtd.applicationId.equals(b.applicationId)
      ) {
        mtdSpendUsd += mtd.estimatedCostUsd;
      } else if (b.scope === "provider" && b.provider && mtd.provider === b.provider) {
        mtdSpendUsd += mtd.estimatedCostUsd;
      }
    }

    const pctUsed = Number(((mtdSpendUsd / b.monthlyLimitUsd) * 100).toFixed(1));
    const status: "ok" | "warning" | "exceeded" =
      pctUsed >= 100 ? "exceeded" : pctUsed >= b.warningThresholdPct ? "warning" : "ok";

    return {
      id: b._id.toString(),
      name: b.name,
      scope: b.scope,
      applicationId: b.applicationId ? b.applicationId.toString() : null,
      applicationName: b.applicationId
        ? (appMap.get(b.applicationId.toString())?.name ?? "Application")
        : null,
      provider: b.provider,
      monthlyLimitUsd: b.monthlyLimitUsd,
      warningThresholdPct: b.warningThresholdPct,
      enabled: b.enabled,
      mtdSpendUsd: roundUsd(mtdSpendUsd),
      pctUsed,
      status,
    };
  });

  const totalCostUsd = estimatedCostUsd + providerVerifiedCostUsd + appReportedCostUsd;

  return {
    range: filters.range,
    applications: apps
      .filter((a) => a.status === "active")
      .map((a) => ({ id: a._id.toString(), name: a.name })),
    summary: {
      totalRequests,
      totalInputTokens,
      totalOutputTokens,
      totalTokens,
      totalCostUsd: roundUsd(totalCostUsd),
      estimatedCostUsd: roundUsd(estimatedCostUsd),
      appReportedCostUsd: roundUsd(appReportedCostUsd),
      providerVerifiedCostUsd: roundUsd(providerVerifiedCostUsd),
      avgLatencyMs: latencyCount > 0 ? Math.round(latencySum / latencyCount) : null,
      budgetsInWarningOrExceeded: evaluatedBudgets.filter(
        (b) => b.enabled && b.status !== "ok"
      ).length,
    },
    byApplication: Array.from(byApplicationMap.values())
      .map((item) => ({
        ...item,
        estimatedCostUsd: roundUsd(item.estimatedCostUsd),
        verifiedCostUsd: roundUsd(item.verifiedCostUsd),
        totalCostUsd: roundUsd(item.estimatedCostUsd + item.verifiedCostUsd),
      }))
      .sort((a, b) => b.totalCostUsd - a.totalCostUsd || b.totalTokens - a.totalTokens),
    byProvider: Array.from(byProviderMap.values())
      .map((item) => ({
        ...item,
        estimatedCostUsd: roundUsd(item.estimatedCostUsd),
        verifiedCostUsd: roundUsd(item.verifiedCostUsd),
        totalCostUsd: roundUsd(item.estimatedCostUsd + item.verifiedCostUsd),
      }))
      .sort((a, b) => b.totalCostUsd - a.totalCostUsd || b.totalTokens - a.totalTokens),
    byModel: Array.from(byModelMap.values())
      .map((item) => ({
        provider: item.provider,
        model: item.model,
        requests: item.requests,
        totalTokens: item.totalTokens,
        costUsd: roundUsd(item.costUsd),
        avgLatencyMs:
          item.latencyCount > 0 ? Math.round(item.latencySum / item.latencyCount) : null,
      }))
      .sort((a, b) => b.costUsd - a.costUsd || b.totalTokens - a.totalTokens),
    dailyTrend: Array.from(dailyTrendMap.values()).map((d) => ({
      ...d,
      costUsd: roundUsd(d.costUsd),
    })),
    budgets: evaluatedBudgets,
  };
}

export async function createAiBudget(
  workspaceId: mongoose.Types.ObjectId,
  actorId: string,
  actorName: string,
  input: {
    name: string;
    scope: AiBudgetScope;
    applicationId?: string | null;
    provider?: AiProvider | null;
    monthlyLimitUsd: number;
    warningThresholdPct?: number;
  }
) {
  let appObjectId: mongoose.Types.ObjectId | null = null;
  if (input.scope === "application") {
    if (!input.applicationId || !mongoose.Types.ObjectId.isValid(input.applicationId)) {
      throw new BadRequestError("An applicationId is required for application-scoped budgets");
    }
    const app = await Application.findOne({ _id: input.applicationId, workspaceId });
    if (!app) {
      throw new NotFoundError("Application not found in this workspace");
    }
    appObjectId = app._id;
  }

  if (input.scope === "provider" && !input.provider) {
    throw new BadRequestError("A provider is required for provider-scoped budgets");
  }

  const budget = await AiBudget.create({
    workspaceId,
    name: input.name.trim(),
    scope: input.scope,
    applicationId: appObjectId,
    provider: input.scope === "provider" ? input.provider : null,
    monthlyLimitUsd: input.monthlyLimitUsd,
    warningThresholdPct: input.warningThresholdPct ?? 80,
    enabled: true,
    createdBy: actorId,
  });

  await WorkspaceActivity.create({
    workspaceId,
    actorId,
    actorName,
    action: "ai_budget.created",
    summary: `Configured ${budget.scope} AI budget "${budget.name}" ($${budget.monthlyLimitUsd}/mo)`,
    metadata: { budgetId: budget._id.toString() },
  });

  return {
    id: budget._id.toString(),
    name: budget.name,
    scope: budget.scope,
    monthlyLimitUsd: budget.monthlyLimitUsd,
    warningThresholdPct: budget.warningThresholdPct,
    enabled: budget.enabled,
  };
}

export async function deleteAiBudget(
  workspaceId: mongoose.Types.ObjectId,
  budgetId: string
): Promise<void> {
  if (!mongoose.Types.ObjectId.isValid(budgetId)) {
    throw new BadRequestError("Invalid budget ID");
  }
  const res = await AiBudget.deleteOne({ _id: budgetId, workspaceId });
  if (res.deletedCount === 0) {
    throw new NotFoundError("AI budget not found");
  }
}

export async function evaluateAndDispatchAiBudgetTriggers(
  workspaceId: mongoose.Types.ObjectId
): Promise<void> {
  const budgets = await AiBudget.find({ workspaceId, enabled: true }).lean();
  if (budgets.length === 0) return;

  const monthStart = getStartOfMonthUtc();
  const mtdRecords = await AiUsageRecord.find({
    workspaceId,
    recordedAt: { $gte: monthStart },
  })
    .select("applicationId provider estimatedCostUsd")
    .limit(10000)
    .lean();

  for (const b of budgets) {
    let mtdSpendUsd = 0;
    for (const mtd of mtdRecords) {
      if (b.scope === "workspace") {
        mtdSpendUsd += mtd.estimatedCostUsd;
      } else if (
        b.scope === "application" &&
        b.applicationId &&
        mtd.applicationId.equals(b.applicationId)
      ) {
        mtdSpendUsd += mtd.estimatedCostUsd;
      } else if (b.scope === "provider" && b.provider && mtd.provider === b.provider) {
        mtdSpendUsd += mtd.estimatedCostUsd;
      }
    }

    const pctUsed = Number(((mtdSpendUsd / b.monthlyLimitUsd) * 100).toFixed(1));
    if (pctUsed >= b.warningThresholdPct) {
      await dispatchAutomationTrigger(workspaceId, "ai.budget_exceeded", {
        budgetId: b._id.toString(),
        budgetName: b.name,
        scope: b.scope,
        applicationId: b.applicationId ? b.applicationId.toString() : null,
        provider: b.provider ?? null,
        pctUsed,
        mtdSpendUsd: roundUsd(mtdSpendUsd),
        monthlyLimitUsd: b.monthlyLimitUsd,
        warningThresholdPct: b.warningThresholdPct,
      });
    }
  }
}
