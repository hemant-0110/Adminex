import type { NextFunction, Request, Response } from "express";
import type mongoose from "mongoose";
import { env } from "../config/env.js";
import { PLAN_CATALOG } from "../config/plans.js";
import {
  assertMonthlyApiQuota,
  incrementWorkspaceApiCalls,
  resolveWorkspaceEffectiveTier,
} from "../services/billing.service.js";
import { AppError } from "../utils/AppError.js";

const WINDOW_MS = 60_000;

interface RateWindowEntry {
  count: number;
  resetAt: number;
}

const rateWindowStore = new Map<string, RateWindowEntry>();

export function resetPlanRateLimiterForTests(): void {
  rateWindowStore.clear();
}

function pruneExpiredWindows(now: number): void {
  if (rateWindowStore.size <= 5000) return;
  for (const [key, entry] of rateWindowStore.entries()) {
    if (entry.resetAt <= now) {
      rateWindowStore.delete(key);
    }
  }
}

function consumeRateWindow(
  key: string,
  limit: number,
  enforceWindow: boolean
): {
  allowed: boolean;
  remaining: number;
  resetEpochSeconds: number;
  retryAfterSeconds: number;
} {
  const now = Date.now();
  if (!enforceWindow) {
    return {
      allowed: true,
      remaining: limit,
      resetEpochSeconds: Math.ceil((now + WINDOW_MS) / 1000),
      retryAfterSeconds: 0,
    };
  }

  pruneExpiredWindows(now);

  let entry = rateWindowStore.get(key);
  if (!entry || entry.resetAt <= now) {
    entry = { count: 0, resetAt: now + WINDOW_MS };
    rateWindowStore.set(key, entry);
  }

  entry.count += 1;
  const resetEpochSeconds = Math.ceil(entry.resetAt / 1000);
  const retryAfterSeconds = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));

  if (entry.count > limit) {
    return {
      allowed: false,
      remaining: 0,
      resetEpochSeconds,
      retryAfterSeconds,
    };
  }

  return {
    allowed: true,
    remaining: Math.max(0, limit - entry.count),
    resetEpochSeconds,
    retryAfterSeconds,
  };
}

function setRateLimitHeaders(
  res: Response,
  planTier: string,
  limit: number,
  remaining: number,
  resetEpochSeconds: number
): void {
  res.setHeader("X-Adminex-Plan", planTier);
  res.setHeader("X-RateLimit-Limit", String(limit));
  res.setHeader("X-RateLimit-Remaining", String(remaining));
  res.setHeader("X-RateLimit-Reset", String(resetEpochSeconds));
}

function shouldEnforceWindow(req: Request): boolean {
  if (!env.isTest) return true;
  return req.header("x-test-enforce-rate-limit") === "1";
}

function estimateIncomingIngestUnits(req: Request): number {
  const body = (req.body ?? {}) as Record<string, unknown>;
  if (req.path.endsWith("/events") && Array.isArray(body.events)) {
    return Math.max(1, body.events.length);
  }
  if (req.path.endsWith("/errors") && Array.isArray(body.errors)) {
    return Math.max(1, body.errors.length);
  }
  if (req.path.endsWith("/metrics") && Array.isArray(body.metrics)) {
    return Math.max(1, body.metrics.length);
  }
  if (req.path.endsWith("/ai-usage") && Array.isArray(body.records)) {
    return Math.max(1, body.records.length);
  }
  if (req.path.endsWith("/users") && Array.isArray(body.users)) {
    return Math.max(1, body.users.length);
  }
  if (req.path.endsWith("/batch")) {
    const count =
      (body.health ? 1 : 0) +
      (Array.isArray(body.events) ? body.events.length : 0) +
      (Array.isArray(body.errors) ? body.errors.length : 0) +
      (Array.isArray(body.metrics) ? body.metrics.length : 0) +
      (Array.isArray(body.aiUsage) ? body.aiUsage.length : 0);
    return Math.max(1, count);
  }
  return 1;
}

/**
 * Enforces tier-based per-minute API rate limits for authenticated workspace users
 * and records workspace API usage counts. Billing management endpoints stay exempt
 * from rate-blocking so users on Free tier can always view usage and upgrade.
 */
export async function applyWorkspacePlanRateLimit(
  req: Request,
  res: Response
): Promise<void> {
  const workspaceId = req.workspace?._id as mongoose.Types.ObjectId | undefined;
  if (!workspaceId) return;

  const isBillingRoute =
    req.originalUrl.includes("/billing") || req.path.startsWith("/billing");

  const effectiveTier = await resolveWorkspaceEffectiveTier(workspaceId);
  const plan = PLAN_CATALOG[effectiveTier];
  const limit = plan.limits.apiRequestsPerMinute;
  const actorKey = req.auth?.userId ?? req.ip ?? "anonymous";

  const result = consumeRateWindow(
    `ws:${workspaceId.toString()}:${actorKey}`,
    limit,
    !isBillingRoute && shouldEnforceWindow(req)
  );

  setRateLimitHeaders(res, effectiveTier, limit, result.remaining, result.resetEpochSeconds);

  if (!result.allowed) {
    res.setHeader("Retry-After", String(result.retryAfterSeconds));
    throw new AppError(
      `Your ${plan.name} plan API rate limit (${limit} requests/minute) has been exceeded. Wait ${result.retryAfterSeconds}s or upgrade your workspace plan.`,
      429,
      "RATE_LIMIT_EXCEEDED",
      {
        planTier: effectiveTier,
        limit,
        retryAfterSeconds: result.retryAfterSeconds,
      }
    );
  }

  await incrementWorkspaceApiCalls(workspaceId, 1);
}

/**
 * Enforces plan-based per-minute rate limits and monthly API/telemetry quotas
 * on external application SDK ingestion routes.
 */
export async function enforceIngestPlanLimit(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const ctx = req.sdkContext;
    if (!ctx) {
      next();
      return;
    }

    const effectiveTier = await resolveWorkspaceEffectiveTier(ctx.workspaceId);
    const plan = PLAN_CATALOG[effectiveTier];
    const perMinuteLimit = plan.limits.apiRequestsPerMinute;

    const rateResult = consumeRateWindow(
      `ingest:${ctx.workspaceId.toString()}:${ctx.application._id.toString()}`,
      perMinuteLimit,
      shouldEnforceWindow(req)
    );

    setRateLimitHeaders(
      res,
      effectiveTier,
      perMinuteLimit,
      rateResult.remaining,
      rateResult.resetEpochSeconds
    );

    if (!rateResult.allowed) {
      res.setHeader("Retry-After", String(rateResult.retryAfterSeconds));
      throw new AppError(
        `SDK ingestion rate limit (${perMinuteLimit} requests/minute on ${plan.name} plan) exceeded. Retry after ${rateResult.retryAfterSeconds}s or upgrade your plan.`,
        429,
        "RATE_LIMIT_EXCEEDED",
        {
          planTier: effectiveTier,
          limit: perMinuteLimit,
          retryAfterSeconds: rateResult.retryAfterSeconds,
        }
      );
    }

    const incomingUnits = req.method === "POST" ? estimateIncomingIngestUnits(req) : 0;
    const quota = await assertMonthlyApiQuota(ctx.workspaceId, incomingUnits);

    if (quota.limit !== null) {
      res.setHeader("X-Monthly-Quota-Limit", String(quota.limit));
      res.setHeader(
        "X-Monthly-Quota-Remaining",
        String(Math.max(0, quota.limit - quota.current - incomingUnits))
      );
    }

    await incrementWorkspaceApiCalls(ctx.workspaceId, 1);
    next();
  } catch (error) {
    next(error);
  }
}
