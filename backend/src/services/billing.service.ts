import mongoose from "mongoose";
import {
  ORDERED_PLAN_TIERS,
  PLAN_CATALOG,
  type EntitlementResource,
} from "../config/plans.js";
import { AiUsageRecord } from "../models/AiUsageRecord.js";
import { ApiMetric } from "../models/ApiMetric.js";
import { Application } from "../models/Application.js";
import { ApplicationEvent } from "../models/ApplicationEvent.js";
import { AutomationRule } from "../models/AutomationRule.js";
import { Integration } from "../models/Integration.js";
import {
  Subscription,
  type BillingCycle,
  type SubscriptionDocument,
} from "../models/Subscription.js";
import { UsageRecord } from "../models/UsageRecord.js";
import { Workspace, type PlanTier } from "../models/Workspace.js";
import { WorkspaceActivity } from "../models/WorkspaceActivity.js";
import { WorkspaceInvitation } from "../models/WorkspaceInvitation.js";
import { WorkspaceMember } from "../models/WorkspaceMember.js";
import { AppError, BadRequestError } from "../utils/AppError.js";
import { recordAuditEvent } from "./audit.service.js";
import { emitWorkspaceNotification } from "./notification.service.js";

export function getCurrentPeriodKey(now = new Date()): string {
  const year = now.getUTCFullYear();
  const month = String(now.getUTCMonth() + 1).padStart(2, "0");
  return `${year}-${month}`;
}

function getStartOfMonthUtc(now = new Date()): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1, 0, 0, 0, 0));
}

export function getEffectivePlanTier(sub: Pick<SubscriptionDocument, "planTier" | "status" | "cancelAtPeriodEnd">): PlanTier {
  return sub.status === "cancelled" && !sub.cancelAtPeriodEnd ? "free" : sub.planTier;
}

export async function resolveWorkspaceEffectiveTier(
  workspaceId: mongoose.Types.ObjectId
): Promise<PlanTier> {
  const sub = await ensureWorkspaceSubscription(workspaceId);
  return getEffectivePlanTier(sub);
}

export async function incrementWorkspaceApiCalls(
  workspaceId: mongoose.Types.ObjectId,
  delta = 1
): Promise<void> {
  const now = new Date();
  await UsageRecord.updateOne(
    { workspaceId, periodKey: getCurrentPeriodKey(now) },
    {
      $inc: { apiCallsCount: delta },
      $set: { syncedAt: now },
    },
    { upsert: true }
  );
}

export async function ensureWorkspaceSubscription(
  workspaceId: mongoose.Types.ObjectId
): Promise<SubscriptionDocument> {
  const existing = await Subscription.findOne({ workspaceId });
  if (existing) {
    // Auto-expire finished trials cleanly to free unless upgraded
    if (
      existing.status === "trialing" &&
      existing.trialEndsAt &&
      existing.trialEndsAt.getTime() <= Date.now()
    ) {
      existing.planTier = "free";
      existing.status = "active";
      existing.trialEndsAt = null;
      existing.history.push({
        action: "downgraded",
        fromPlan: existing.planTier,
        toPlan: "free",
        note: "Trial period ended; reverted to Free plan",
        actorName: "Adminex Billing",
        createdAt: new Date(),
      });
      await existing.save();
      await Workspace.updateOne({ _id: workspaceId }, { $set: { planTier: "free" } });
    }
    return existing;
  }

  const ws = await Workspace.findById(workspaceId).select("planTier").lean();
  const initialTier: PlanTier = (ws?.planTier as PlanTier | undefined) ?? "free";

  const now = new Date();
  const sub = await Subscription.create({
    workspaceId,
    planTier: initialTier,
    status: "active",
    billingCycle: "monthly",
    currentPeriodStart: now,
    currentPeriodEnd: new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000),
    history: [
      {
        action: "initialized",
        fromPlan: null,
        toPlan: initialTier,
        note: `Workspace initialized on ${PLAN_CATALOG[initialTier].name} plan`,
        actorName: "System",
        createdAt: now,
      },
    ],
  });
  return sub;
}

export async function measureWorkspaceUsage(workspaceId: mongoose.Types.ObjectId) {
  const now = new Date();
  const monthStart = getStartOfMonthUtc(now);
  const periodKey = getCurrentPeriodKey(now);

  const [
    activeApps,
    memberCount,
    pendingInvites,
    integrationsCount,
    automationsCount,
    eventsCount,
    metricsCount,
    aiCount,
    existingRecord,
  ] = await Promise.all([
    Application.countDocuments({ workspaceId, status: "active" }),
    WorkspaceMember.countDocuments({ workspaceId }),
    WorkspaceInvitation.countDocuments({
      workspaceId,
      acceptedAt: null,
      revokedAt: null,
      expiresAt: { $gt: now },
    }),
    Integration.countDocuments({ workspaceId }),
    AutomationRule.countDocuments({ workspaceId }),
    ApplicationEvent.countDocuments({ workspaceId, recordedAt: { $gte: monthStart } }),
    ApiMetric.countDocuments({ workspaceId, recordedAt: { $gte: monthStart } }),
    AiUsageRecord.countDocuments({ workspaceId, recordedAt: { $gte: monthStart } }),
    UsageRecord.findOne({ workspaceId, periodKey }).select("apiCallsCount").lean(),
  ]);

  const membersAndInvites = memberCount + pendingInvites;
  const monthlyEventsCount = eventsCount + metricsCount + aiCount;
  const apiCallsCount = existingRecord?.apiCallsCount ?? 0;
  const monthlyApiUsage = monthlyEventsCount + apiCallsCount;

  await UsageRecord.findOneAndUpdate(
    { workspaceId, periodKey },
    {
      $set: {
        applicationsCount: activeApps,
        membersCount: membersAndInvites,
        integrationsCount,
        automationsCount,
        monthlyEventsCount,
        syncedAt: now,
      },
    },
    { upsert: true, new: true }
  );

  return {
    periodKey,
    applicationsCount: activeApps,
    membersCount: membersAndInvites,
    integrationsCount,
    automationsCount,
    monthlyEventsCount,
    apiCallsCount,
    monthlyApiUsage,
  };
}

export async function assertMonthlyApiQuota(
  workspaceId: mongoose.Types.ObjectId,
  additionalUnits = 1
): Promise<{ current: number; limit: number | null }> {
  const [sub, usage] = await Promise.all([
    ensureWorkspaceSubscription(workspaceId),
    measureWorkspaceUsage(workspaceId),
  ]);

  const effectiveTier = getEffectivePlanTier(sub);
  const plan = PLAN_CATALOG[effectiveTier];
  const limit = plan.limits.monthlyApiEvents;

  if (limit === null) {
    return { current: usage.monthlyApiUsage, limit: null };
  }

  if (additionalUnits > 0 && usage.monthlyApiUsage + additionalUnits > limit) {
    throw new AppError(
      `Your ${plan.name} plan monthly API & telemetry limit (${limit.toLocaleString("en-US")} events/calls) has been reached (${usage.monthlyApiUsage.toLocaleString("en-US")}/${limit.toLocaleString("en-US")}). Upgrade your workspace subscription to continue ingesting telemetry.`,
      429,
      "PLAN_LIMIT_EXCEEDED",
      {
        resource: "monthlyApiEvents",
        current: usage.monthlyApiUsage,
        limit,
        requested: additionalUnits,
        planTier: effectiveTier,
      }
    );
  }

  return { current: usage.monthlyApiUsage, limit };
}

export async function assertWorkspaceEntitlement(
  workspaceId: mongoose.Types.ObjectId,
  resource: EntitlementResource
): Promise<void> {
  const [sub, usage] = await Promise.all([
    ensureWorkspaceSubscription(workspaceId),
    measureWorkspaceUsage(workspaceId),
  ]);

  const effectiveTier = getEffectivePlanTier(sub);
  const plan = PLAN_CATALOG[effectiveTier];
  const limit = plan.limits[resource];

  if (limit === null) {
    return;
  }

  const currentMap: Record<EntitlementResource, number> = {
    applications: usage.applicationsCount,
    members: usage.membersCount,
    integrations: usage.integrationsCount,
    automations: usage.automationsCount,
  };

  const current = currentMap[resource];
  if (current >= limit) {
    throw new AppError(
      `Your ${plan.name} plan limit of ${limit} ${resource} has been reached (${current}/${limit}). Upgrade your workspace subscription to add more.`,
      403,
      "PLAN_LIMIT_EXCEEDED",
      {
        resource,
        current,
        limit,
        planTier: effectiveTier,
      }
    );
  }
}

export async function getWorkspaceBillingOverview(workspaceId: mongoose.Types.ObjectId) {
  const [sub, usage, usageHistory] = await Promise.all([
    ensureWorkspaceSubscription(workspaceId),
    measureWorkspaceUsage(workspaceId),
    UsageRecord.find({ workspaceId }).sort({ periodKey: -1 }).limit(6).lean(),
  ]);

  const effectiveTier = getEffectivePlanTier(sub);
  const currentPlan = PLAN_CATALOG[effectiveTier];

  return {
    subscription: {
      id: sub._id.toString(),
      planTier: sub.planTier,
      effectiveTier,
      status: sub.status,
      billingCycle: sub.billingCycle,
      trialEndsAt: sub.trialEndsAt,
      currentPeriodStart: sub.currentPeriodStart,
      currentPeriodEnd: sub.currentPeriodEnd,
      cancelAtPeriodEnd: sub.cancelAtPeriodEnd,
      cancelledAt: sub.cancelledAt,
      billingEmail: sub.billingEmail,
      history: sub.history.slice(-15).reverse(),
    },
    currentPlan,
    availablePlans: ORDERED_PLAN_TIERS.map((tier) => PLAN_CATALOG[tier]),
    usage: {
      periodKey: usage.periodKey,
      applications: { current: usage.applicationsCount, limit: currentPlan.limits.applications },
      members: { current: usage.membersCount, limit: currentPlan.limits.members },
      integrations: { current: usage.integrationsCount, limit: currentPlan.limits.integrations },
      automations: { current: usage.automationsCount, limit: currentPlan.limits.automations },
      monthlyApiEvents: {
        current: usage.monthlyApiUsage,
        limit: currentPlan.limits.monthlyApiEvents,
      },
      monthlyEventsCount: usage.monthlyEventsCount,
      apiCallsCount: usage.apiCallsCount,
      apiRequestsPerMinute: currentPlan.limits.apiRequestsPerMinute,
      retentionDays: currentPlan.limits.retentionDays,
    },
    usageHistory: usageHistory.map((u) => ({
      periodKey: u.periodKey,
      applicationsCount: u.applicationsCount,
      membersCount: u.membersCount,
      integrationsCount: u.integrationsCount,
      automationsCount: u.automationsCount,
      monthlyEventsCount: u.monthlyEventsCount,
      apiCallsCount: u.apiCallsCount ?? 0,
    })),
    billingPortal: {
      provider: "built_in",
      selfServeManageable: true,
    },
  };
}

export async function changeWorkspacePlan(
  workspaceId: mongoose.Types.ObjectId,
  actorId: string,
  actorName: string,
  input: {
    planTier: PlanTier;
    billingCycle?: BillingCycle;
    startTrial?: boolean;
    billingEmail?: string;
  }
) {
  const sub = await ensureWorkspaceSubscription(workspaceId);
  const previousTier = sub.planTier;
  const targetTier = input.planTier;

  const targetRank = ORDERED_PLAN_TIERS.indexOf(targetTier);
  const previousRank = ORDERED_PLAN_TIERS.indexOf(previousTier);

  if (input.startTrial && targetTier === "free") {
    throw new BadRequestError("Free plan does not require a trial");
  }

  const now = new Date();
  const billingCycle = input.billingCycle ?? sub.billingCycle;
  const periodDays = billingCycle === "yearly" ? 365 : 30;
  const trialDays = input.startTrial ? PLAN_CATALOG[targetTier].trialDays || 14 : 0;

  sub.planTier = targetTier;
  sub.billingCycle = billingCycle;
  sub.cancelAtPeriodEnd = false;
  sub.cancelledAt = null;
  if (input.billingEmail !== undefined) {
    sub.billingEmail = input.billingEmail.trim().toLowerCase() || null;
  }

  if (input.startTrial) {
    sub.status = "trialing";
    sub.trialEndsAt = new Date(now.getTime() + trialDays * 24 * 60 * 60 * 1000);
    sub.currentPeriodStart = now;
    sub.currentPeriodEnd = sub.trialEndsAt;
  } else {
    sub.status = "active";
    sub.trialEndsAt = null;
    sub.currentPeriodStart = now;
    sub.currentPeriodEnd = new Date(now.getTime() + periodDays * 24 * 60 * 60 * 1000);
  }

  const historyAction = input.startTrial
    ? "trial_started"
    : targetRank >= previousRank
      ? "upgraded"
      : "downgraded";

  sub.history.push({
    action: historyAction,
    fromPlan: previousTier,
    toPlan: targetTier,
    note: input.startTrial
      ? `Started ${trialDays}-day trial on ${PLAN_CATALOG[targetTier].name}`
      : `Changed plan from ${PLAN_CATALOG[previousTier].name} to ${PLAN_CATALOG[targetTier].name} (${billingCycle})`,
    actorName,
    createdAt: now,
  });

  await Promise.all([
    sub.save(),
    Workspace.updateOne({ _id: workspaceId }, { $set: { planTier: targetTier } }),
    WorkspaceActivity.create({
      workspaceId,
      actorId,
      actorName,
      action: "billing.plan_changed",
      summary: input.startTrial
        ? `Started ${trialDays}-day ${PLAN_CATALOG[targetTier].name} trial`
        : `Switched workspace plan from ${PLAN_CATALOG[previousTier].name} to ${PLAN_CATALOG[targetTier].name}`,
      metadata: { fromPlan: previousTier, toPlan: targetTier, billingCycle },
    }),
    recordAuditEvent({
      workspaceId,
      actorId,
      actorName,
      action: "billing.plan_changed",
      resource: "subscription",
      resourceId: sub._id.toString(),
      summary: `Changed workspace subscription from ${previousTier} to ${targetTier} (${sub.status})`,
      metadata: { fromPlan: previousTier, toPlan: targetTier, billingCycle, startTrial: Boolean(input.startTrial) },
    }),
    emitWorkspaceNotification({
      workspaceId,
      category: "usage_threshold",
      severity: "info",
      title: `Workspace Plan Updated: ${PLAN_CATALOG[targetTier].name}`,
      message: input.startTrial
        ? `Your ${trialDays}-day trial on the ${PLAN_CATALOG[targetTier].name} plan is now active.`
        : `Workspace subscription moved to ${PLAN_CATALOG[targetTier].name} (${billingCycle}).`,
    }),
  ]);

  return getWorkspaceBillingOverview(workspaceId);
}

export async function cancelWorkspaceSubscription(
  workspaceId: mongoose.Types.ObjectId,
  actorId: string,
  actorName: string,
  immediate = false
) {
  const sub = await ensureWorkspaceSubscription(workspaceId);
  const previousTier = sub.planTier;
  const now = new Date();

  if (previousTier === "free" && sub.status !== "trialing") {
    throw new BadRequestError("Workspace is already on the Free plan");
  }

  if (immediate) {
    sub.planTier = "free";
    sub.status = "cancelled";
    sub.cancelAtPeriodEnd = false;
    sub.trialEndsAt = null;
    sub.cancelledAt = now;
    await Workspace.updateOne({ _id: workspaceId }, { $set: { planTier: "free" } });
  } else {
    sub.cancelAtPeriodEnd = true;
    sub.cancelledAt = now;
  }

  sub.history.push({
    action: "cancelled",
    fromPlan: previousTier,
    toPlan: immediate ? "free" : previousTier,
    note: immediate
      ? "Subscription cancelled immediately; reverted to Free limits"
      : "Scheduled cancellation at end of current billing period",
    actorName,
    createdAt: now,
  });

  await Promise.all([
    sub.save(),
    WorkspaceActivity.create({
      workspaceId,
      actorId,
      actorName,
      action: "billing.subscription_cancelled",
      summary: immediate
        ? `Cancelled ${PLAN_CATALOG[previousTier].name} subscription immediately`
        : `Scheduled cancellation of ${PLAN_CATALOG[previousTier].name} subscription at period end`,
    }),
    recordAuditEvent({
      workspaceId,
      actorId,
      actorName,
      action: "billing.subscription_cancelled",
      resource: "subscription",
      resourceId: sub._id.toString(),
      severity: "warning",
      summary: immediate
        ? `Cancelled ${previousTier} subscription immediately`
        : `Scheduled cancellation at period end for ${previousTier} subscription`,
      metadata: { previousTier, immediate },
    }),
  ]);

  return getWorkspaceBillingOverview(workspaceId);
}
