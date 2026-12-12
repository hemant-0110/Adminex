import crypto from "node:crypto";
import mongoose from "mongoose";
import { Application } from "../models/Application.js";
import { AppSubscription } from "../models/AppSubscription.js";
import {
  PaymentIntegration,
  type PaymentProvider,
} from "../models/PaymentIntegration.js";
import {
  RevenueEvent,
  type RevenueEventType,
  type RevenueProvider,
  type RevenueVerificationLevel,
} from "../models/RevenueEvent.js";
import { type WorkspaceDocument } from "../models/Workspace.js";
import { WorkspaceActivity } from "../models/WorkspaceActivity.js";
import {
  BadRequestError,
  NotFoundError,
  UnauthorizedError,
} from "../utils/AppError.js";
import { generateRandomToken } from "../utils/crypto.js";
import { recordAuditEvent } from "./audit.service.js";

export type RevenueRange = "7d" | "30d" | "90d";

export interface NormalizedRevenueInput {
  workspaceId: mongoose.Types.ObjectId;
  applicationId: mongoose.Types.ObjectId;
  provider: RevenueProvider;
  externalEventId: string;
  eventType: RevenueEventType;
  amountCents: number;
  currency: string;
  verificationLevel: RevenueVerificationLevel;
  externalCustomerId?: string | null;
  externalSubscriptionId?: string | null;
  planName?: string | null;
  billingInterval?: "monthly" | "yearly" | "one_time";
  recordedAt?: Date;
}

function timingSafeHexMatch(aHex: string, bHex: string): boolean {
  try {
    const aBuf = Buffer.from(aHex, "hex");
    const bBuf = Buffer.from(bHex, "hex");
    if (aBuf.length === 0 || aBuf.length !== bBuf.length) {
      return false;
    }
    return crypto.timingSafeEqual(aBuf, bBuf);
  } catch {
    return false;
  }
}

function verifyStripeSignature(rawBody: string, signatureHeader: string, secret: string): boolean {
  const parts = signatureHeader.split(",").map((p) => p.trim());
  const timestamp = parts.find((p) => p.startsWith("t="))?.slice(2);
  const v1 = parts.find((p) => p.startsWith("v1="))?.slice(3);
  if (!timestamp || !v1) {
    return false;
  }
  const signedPayload = `${timestamp}.${rawBody}`;
  const expected = crypto.createHmac("sha256", secret).update(signedPayload).digest("hex");
  return timingSafeHexMatch(expected, v1);
}

function verifyRazorpaySignature(rawBody: string, signatureHeader: string, secret: string): boolean {
  if (!signatureHeader) return false;
  const expected = crypto.createHmac("sha256", secret).update(rawBody).digest("hex");
  return timingSafeHexMatch(expected, signatureHeader.trim());
}

function computeMrrCents(amountCents: number, interval: "monthly" | "yearly"): number {
  return interval === "yearly" ? Math.round(amountCents / 12) : amountCents;
}

export async function recordNormalizedRevenueEvent(input: NormalizedRevenueInput): Promise<{
  recorded: boolean;
  duplicate: boolean;
  eventId: string | null;
}> {
  const existing = await RevenueEvent.findOne({
    provider: input.provider,
    externalEventId: input.externalEventId,
  }).select("_id");

  if (existing) {
    return { recorded: false, duplicate: true, eventId: existing._id.toString() };
  }

  let created;
  try {
    created = await RevenueEvent.create({
      workspaceId: input.workspaceId,
      applicationId: input.applicationId,
      provider: input.provider,
      externalEventId: input.externalEventId,
      eventType: input.eventType,
      amountCents: Math.max(0, Math.round(input.amountCents)),
      currency: (input.currency || "USD").toUpperCase(),
      verificationLevel: input.verificationLevel,
      externalCustomerId: input.externalCustomerId ?? null,
      externalSubscriptionId: input.externalSubscriptionId ?? null,
      planName: input.planName ?? null,
      billingInterval: input.billingInterval ?? "one_time",
      recordedAt: input.recordedAt ?? new Date(),
    });
  } catch (err) {
    if ((err as { code?: number }).code === 11000) {
      return { recorded: false, duplicate: true, eventId: null };
    }
    throw err;
  }

  // Synchronize normalized AppSubscription state when subscription ID is present
  if (input.externalSubscriptionId) {
    const subInterval: "monthly" | "yearly" =
      input.billingInterval === "yearly" ? "yearly" : "monthly";
    const subStatus =
      input.eventType === "subscription_cancelled"
        ? "cancelled"
        : input.eventType === "payment_failed"
          ? "past_due"
          : "active";

    const updateSet: Record<string, unknown> = {
      workspaceId: input.workspaceId,
      provider: input.provider,
      status: subStatus,
      billingInterval: subInterval,
      currency: (input.currency || "USD").toUpperCase(),
      verificationLevel: input.verificationLevel,
      ...(input.externalCustomerId ? { externalCustomerId: input.externalCustomerId } : {}),
      ...(input.planName ? { planName: input.planName } : {}),
    };

    if (input.amountCents > 0) {
      updateSet.amountCents = Math.round(input.amountCents);
      updateSet.mrrCents = computeMrrCents(Math.round(input.amountCents), subInterval);
    }
    if (subStatus === "cancelled") {
      updateSet.cancelledAt = new Date();
    } else {
      updateSet.cancelledAt = null;
    }

    await AppSubscription.findOneAndUpdate(
      {
        applicationId: input.applicationId,
        externalSubscriptionId: input.externalSubscriptionId,
      },
      {
        $set: updateSet,
        $setOnInsert: {
          startedAt: input.recordedAt ?? new Date(),
          ...(input.amountCents > 0 ? {} : { amountCents: 0, mrrCents: 0 }),
        },
      },
      { upsert: true }
    );
  }

  return { recorded: true, duplicate: false, eventId: created._id.toString() };
}

function parseStripePayload(payload: Record<string, unknown>): Omit<
  NormalizedRevenueInput,
  "workspaceId" | "applicationId"
> {
  const eventId = String(payload.id || "").trim();
  const type = String(payload.type || "");
  const dataObj = ((payload.data as Record<string, unknown> | undefined)?.object ??
    {}) as Record<string, unknown>;

  const currency = String(dataObj.currency || "USD").toUpperCase();
  const customerId = dataObj.customer ? String(dataObj.customer) : null;
  const subscriptionId =
    type.startsWith("customer.subscription.") && dataObj.id
      ? String(dataObj.id)
      : dataObj.subscription
        ? String(dataObj.subscription)
        : null;

  let eventType: RevenueEventType = "payment_succeeded";
  let amountCents = Number(
    dataObj.amount_paid ?? dataObj.amount_received ?? dataObj.amount ?? 0
  );
  let billingInterval: "monthly" | "yearly" | "one_time" = "one_time";
  let planName: string | null = null;

  if (type === "invoice.payment_failed" || type === "payment_intent.payment_failed") {
    eventType = "payment_failed";
    amountCents = Number(dataObj.amount_due ?? dataObj.amount ?? 0);
  } else if (type === "charge.refunded") {
    eventType = "refund";
    amountCents = Number(dataObj.amount_refunded ?? dataObj.amount ?? 0);
  } else if (type === "customer.subscription.created") {
    eventType = "subscription_created";
  } else if (type === "customer.subscription.updated") {
    eventType = "subscription_updated";
  } else if (type === "customer.subscription.deleted") {
    eventType = "subscription_cancelled";
  }

  // Extract plan/price amount for subscription lifecycle events
  const plan = dataObj.plan as Record<string, unknown> | undefined;
  if (plan) {
    if (!amountCents && plan.amount) amountCents = Number(plan.amount);
    billingInterval = plan.interval === "year" ? "yearly" : "monthly";
    if (plan.nickname) planName = String(plan.nickname);
  }

  return {
    provider: "stripe",
    externalEventId: eventId || `stripe_${Date.now()}`,
    eventType,
    amountCents: Number.isFinite(amountCents) ? amountCents : 0,
    currency,
    verificationLevel: "provider_confirmed",
    externalCustomerId: customerId,
    externalSubscriptionId: subscriptionId,
    planName,
    billingInterval,
  };
}

function parseRazorpayPayload(payload: Record<string, unknown>): Omit<
  NormalizedRevenueInput,
  "workspaceId" | "applicationId"
> {
  const event = String(payload.event || "");
  const payloadInner = (payload.payload ?? {}) as Record<string, unknown>;
  const paymentEntity = ((payloadInner.payment as Record<string, unknown> | undefined)?.entity ??
    {}) as Record<string, unknown>;
  const subEntity = ((payloadInner.subscription as Record<string, unknown> | undefined)?.entity ??
    {}) as Record<string, unknown>;

  const externalEventId = String(
    payload.event_id || paymentEntity.id || subEntity.id || `rzp_${Date.now()}`
  );
  const amountCents = Number(paymentEntity.amount ?? subEntity.amount ?? 0);
  const currency = String(paymentEntity.currency ?? subEntity.currency ?? "INR").toUpperCase();

  let eventType: RevenueEventType = "payment_succeeded";
  let billingInterval: "monthly" | "yearly" | "one_time" = "one_time";

  if (event === "payment.failed") {
    eventType = "payment_failed";
  } else if (event === "refund.created") {
    eventType = "refund";
  } else if (event === "subscription.activated" || event === "subscription.charged") {
    eventType = event === "subscription.activated" ? "subscription_created" : "payment_succeeded";
    billingInterval = subEntity.period === "yearly" ? "yearly" : "monthly";
  } else if (event === "subscription.cancelled") {
    eventType = "subscription_cancelled";
    billingInterval = subEntity.period === "yearly" ? "yearly" : "monthly";
  }

  return {
    provider: "razorpay",
    externalEventId,
    eventType,
    amountCents: Number.isFinite(amountCents) ? amountCents : 0,
    currency,
    verificationLevel: "provider_confirmed",
    externalCustomerId: paymentEntity.email
      ? String(paymentEntity.email)
      : subEntity.customer_id
        ? String(subEntity.customer_id)
        : null,
    externalSubscriptionId: subEntity.id ? String(subEntity.id) : null,
    planName: subEntity.plan_id ? String(subEntity.plan_id) : null,
    billingInterval,
  };
}

export async function processIncomingPaymentWebhook(input: {
  provider: PaymentProvider;
  webhookEndpointId: string;
  rawBody: string;
  signatureHeader: string;
  body: Record<string, unknown>;
}) {
  const integration = await PaymentIntegration.findOne({
    provider: input.provider,
    webhookEndpointId: input.webhookEndpointId,
    enabled: true,
  }).select("+webhookSecret");

  if (!integration) {
    throw new NotFoundError("Payment webhook integration not found or disabled");
  }

  const isValid =
    input.provider === "stripe"
      ? verifyStripeSignature(input.rawBody, input.signatureHeader, integration.webhookSecret)
      : verifyRazorpaySignature(input.rawBody, input.signatureHeader, integration.webhookSecret);

  if (!isValid) {
    throw new UnauthorizedError(`Invalid ${input.provider} webhook signature`);
  }

  const normalized =
    input.provider === "stripe"
      ? parseStripePayload(input.body)
      : parseRazorpayPayload(input.body);

  const result = await recordNormalizedRevenueEvent({
    ...normalized,
    workspaceId: integration.workspaceId,
    applicationId: integration.applicationId,
  });

  integration.lastEventAt = new Date();
  await integration.save();

  return {
    ...result,
    provider: input.provider,
    eventType: normalized.eventType,
  };
}

export async function createPaymentIntegration(
  workspace: WorkspaceDocument,
  actorId: string,
  actorName: string,
  input: {
    applicationId: string;
    provider: PaymentProvider;
    label: string;
    webhookSecret: string;
  }
) {
  if (!mongoose.Types.ObjectId.isValid(input.applicationId)) {
    throw new BadRequestError("Invalid applicationId");
  }
  const app = await Application.findOne({
    _id: input.applicationId,
    workspaceId: workspace._id,
  });
  if (!app) {
    throw new NotFoundError("Application not found in this workspace");
  }

  const webhookEndpointId = `pay_${input.provider}_${generateRandomToken(10)}`;
  const integration = await PaymentIntegration.create({
    workspaceId: workspace._id,
    applicationId: app._id,
    provider: input.provider,
    label: input.label.trim(),
    webhookEndpointId,
    webhookSecret: input.webhookSecret.trim(),
    enabled: true,
    createdBy: actorId,
  });

  await WorkspaceActivity.create({
    workspaceId: workspace._id,
    actorId,
    actorName,
    action: "payment_integration.created",
    summary: `Connected ${input.provider} webhook "${integration.label}" for "${app.name}"`,
    metadata: { applicationId: app._id.toString(), provider: input.provider },
  });

  await recordAuditEvent({
    workspaceId: workspace._id,
    applicationId: app._id,
    actorId,
    actorName,
    action: "integration.payment_created",
    resource: "payment_integration",
    resourceId: integration._id.toString(),
    summary: `Connected ${input.provider} payment webhook "${integration.label}" for "${app.name}"`,
    metadata: { provider: input.provider, webhookEndpointId: integration.webhookEndpointId },
  });

  return {
    id: integration._id.toString(),
    applicationId: app._id.toString(),
    applicationName: app.name,
    provider: integration.provider,
    label: integration.label,
    webhookEndpointId: integration.webhookEndpointId,
    webhookPath: `/api/v1/webhooks/payments/${integration.provider}/${integration.webhookEndpointId}`,
    enabled: integration.enabled,
    createdAt: integration.createdAt,
  };
}

export async function deletePaymentIntegration(
  workspaceId: mongoose.Types.ObjectId,
  integrationId: string
): Promise<void> {
  if (!mongoose.Types.ObjectId.isValid(integrationId)) {
    throw new BadRequestError("Invalid integrationId");
  }
  const deleted = await PaymentIntegration.deleteOne({ _id: integrationId, workspaceId });
  if (deleted.deletedCount === 0) {
    throw new NotFoundError("Payment integration not found");
  }
}

export async function getRevenueAnalytics(
  workspaceId: mongoose.Types.ObjectId,
  filters: { applicationId?: string; range: RevenueRange }
) {
  if (filters.applicationId && !mongoose.Types.ObjectId.isValid(filters.applicationId)) {
    throw new BadRequestError("Invalid applicationId");
  }

  const apps = await Application.find({ workspaceId, status: "active" }).select("_id name");
  const appMap = new Map(apps.map((a) => [a._id.toString(), a.name]));

  const days = filters.range === "7d" ? 7 : filters.range === "90d" ? 90 : 30;
  const rangeStart = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

  const baseFilter: Record<string, unknown> = { workspaceId };
  if (filters.applicationId) {
    baseFilter.applicationId = new mongoose.Types.ObjectId(filters.applicationId);
  }

  const [events, subscriptions, integrations] = await Promise.all([
    RevenueEvent.find({ ...baseFilter, recordedAt: { $gte: rangeStart } })
      .sort({ recordedAt: 1 })
      .limit(10000),
    AppSubscription.find(baseFilter),
    PaymentIntegration.find({ workspaceId }).sort({ createdAt: -1 }),
  ]);

  let confirmedRevenueCents = 0;
  let appReportedRevenueCents = 0;
  let estimatedRevenueCents = 0;
  let refundsCents = 0;
  let paymentFailuresCount = 0;

  const dailyMap = new Map<
    string,
    { date: string; confirmedUsd: number; appReportedUsd: number; estimatedUsd: number }
  >();

  for (const ev of events) {
    if (ev.eventType === "payment_failed") {
      paymentFailuresCount += 1;
      continue;
    }
    if (ev.eventType === "refund") {
      refundsCents += ev.amountCents;
      continue;
    }
    if (ev.eventType === "payment_succeeded") {
      if (ev.verificationLevel === "provider_confirmed") {
        confirmedRevenueCents += ev.amountCents;
      } else if (ev.verificationLevel === "app_reported") {
        appReportedRevenueCents += ev.amountCents;
      } else {
        estimatedRevenueCents += ev.amountCents;
      }

      const day = ev.recordedAt.toISOString().slice(0, 10);
      const entry = dailyMap.get(day) ?? {
        date: day,
        confirmedUsd: 0,
        appReportedUsd: 0,
        estimatedUsd: 0,
      };
      const dollars = ev.amountCents / 100;
      if (ev.verificationLevel === "provider_confirmed") {
        entry.confirmedUsd = Number((entry.confirmedUsd + dollars).toFixed(2));
      } else if (ev.verificationLevel === "app_reported") {
        entry.appReportedUsd = Number((entry.appReportedUsd + dollars).toFixed(2));
      } else {
        entry.estimatedUsd = Number((entry.estimatedUsd + dollars).toFixed(2));
      }
      dailyMap.set(day, entry);
    }
  }

  const activeSubs = subscriptions.filter((s) => s.status === "active");
  const cancelledSubs = subscriptions.filter((s) => s.status === "cancelled");
  const pastDueSubs = subscriptions.filter((s) => s.status === "past_due");

  const mrrCents = activeSubs.reduce((sum, s) => sum + s.mrrCents, 0);
  const mrrUsd = Number((mrrCents / 100).toFixed(2));
  const arrUsd = Number((mrrUsd * 12).toFixed(2));

  // LTV is computed ONLY when real active + churn data exists
  let estimatedLtvUsd: number | null = null;
  if (activeSubs.length >= 1 && cancelledSubs.length >= 1 && mrrUsd > 0) {
    const arpuUsd = mrrUsd / activeSubs.length;
    const churnRate = cancelledSubs.length / (activeSubs.length + cancelledSubs.length);
    if (churnRate > 0) {
      estimatedLtvUsd = Number((arpuUsd / churnRate).toFixed(2));
    }
  }

  const totalGrossCents =
    confirmedRevenueCents + appReportedRevenueCents + estimatedRevenueCents;

  return {
    range: filters.range,
    applications: apps.map((a) => ({ id: a._id.toString(), name: a.name })),
    summary: {
      totalRevenueUsd: Number((totalGrossCents / 100).toFixed(2)),
      providerConfirmedUsd: Number((confirmedRevenueCents / 100).toFixed(2)),
      appReportedUsd: Number((appReportedRevenueCents / 100).toFixed(2)),
      estimatedUsd: Number((estimatedRevenueCents / 100).toFixed(2)),
      refundsUsd: Number((refundsCents / 100).toFixed(2)),
      mrrUsd,
      arrUsd,
      estimatedLtvUsd,
      activeSubscriptions: activeSubs.length,
      cancelledSubscriptions: cancelledSubs.length,
      pastDueSubscriptions: pastDueSubs.length,
      paymentFailuresCount,
    },
    dailyTrend: Array.from(dailyMap.values()),
    recentEvents: [...events]
      .reverse()
      .slice(0, 25)
      .map((ev) => ({
        id: ev._id.toString(),
        applicationId: ev.applicationId.toString(),
        applicationName: appMap.get(ev.applicationId.toString()) ?? "Application",
        provider: ev.provider,
        externalEventId: ev.externalEventId,
        eventType: ev.eventType,
        amountUsd: Number((ev.amountCents / 100).toFixed(2)),
        currency: ev.currency,
        verificationLevel: ev.verificationLevel,
        planName: ev.planName,
        recordedAt: ev.recordedAt,
      })),
    subscriptions: subscriptions.slice(0, 30).map((s) => ({
      id: s._id.toString(),
      applicationName: appMap.get(s.applicationId.toString()) ?? "Application",
      provider: s.provider,
      externalSubscriptionId: s.externalSubscriptionId,
      planName: s.planName,
      status: s.status,
      billingInterval: s.billingInterval,
      mrrUsd: Number((s.mrrCents / 100).toFixed(2)),
      currency: s.currency,
      verificationLevel: s.verificationLevel,
      startedAt: s.startedAt,
      cancelledAt: s.cancelledAt,
    })),
    integrations: integrations.map((intg) => ({
      id: intg._id.toString(),
      applicationId: intg.applicationId.toString(),
      applicationName: appMap.get(intg.applicationId.toString()) ?? "Application",
      provider: intg.provider,
      label: intg.label,
      webhookEndpointId: intg.webhookEndpointId,
      webhookPath: `/api/v1/webhooks/payments/${intg.provider}/${intg.webhookEndpointId}`,
      enabled: intg.enabled,
      lastEventAt: intg.lastEventAt,
    })),
  };
}
