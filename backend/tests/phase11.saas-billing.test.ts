process.env.NODE_ENV = "test";
process.env.JWT_ACCESS_SECRET = "test-access-secret-minimum-32-characters-long";
process.env.JWT_REFRESH_SECRET = "test-refresh-secret-minimum-32-characters-long";

import { MongoMemoryServer } from "mongodb-memory-server";
import mongoose from "mongoose";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { resetPlanRateLimiterForTests } from "../src/middleware/planApiLimit.js";
import { UsageRecord } from "../src/models/UsageRecord.js";
import { WorkspaceInvitation } from "../src/models/WorkspaceInvitation.js";
import { getCurrentPeriodKey } from "../src/services/billing.service.js";
import { generateRandomToken, hashToken } from "../src/utils/crypto.js";

const app = createApp();
let mongoServer: MongoMemoryServer;

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create({
    binary: { version: "7.0.24" },
  });
  await mongoose.connect(mongoServer.getUri());
});

afterAll(async () => {
  await mongoose.disconnect();
  if (mongoServer) {
    await mongoServer.stop();
  }
});

beforeEach(async () => {
  resetPlanRateLimiterForTests();
  const collections = await mongoose.connection.db?.collections();
  if (collections) {
    await Promise.all(collections.map((c) => c.deleteMany({})));
  }
});

describe("Phase 11: Multi-Tenant SaaS Commercialization & Entitlements", () => {
  it("exposes public SaaS plan catalog and contact inquiry endpoints without authentication", async () => {
    const plansRes = await request(app).get("/api/v1/public/plans");
    expect(plansRes.status).toBe(200);
    expect(plansRes.body.data.plans.map((p: { id: string }) => p.id)).toEqual([
      "free",
      "pro",
      "team",
      "enterprise",
    ]);

    const badContact = await request(app)
      .post("/api/v1/public/contact")
      .send({ name: "A", email: "not-an-email", message: "short" });
    expect(badContact.status).toBe(400);

    const goodContact = await request(app).post("/api/v1/public/contact").send({
      name: "Jordan Lee",
      email: "jordan@enterprise.io",
      company: "Enterprise Corp",
      message: "Interested in 365-day audit log retention and custom SLAs.",
    });
    expect(goodContact.status).toBe(201);
    expect(goodContact.body.data.received).toBe(true);
    expect(goodContact.body.data.referenceId).toBeTruthy();
  });

  it("enforces centralized plan limits, supports trial/upgrade/downgrade/cancellation, and verifies viewer RBAC", async () => {
    const ownerAgent = request.agent(app);
    const viewerAgent = request.agent(app);

    const reg = await ownerAgent.post("/api/v1/auth/register").send({
      name: "SaaS Founder",
      email: "saas-founder@adminex.dev",
      password: "StrongPassword123!",
    });
    const workspaceId = reg.body.data.workspaces[0].id;

    // 1) Free tier allows up to 3 active applications; 4th is blocked by centralized entitlement check
    for (let i = 1; i <= 3; i += 1) {
      const appRes = await ownerAgent
        .post(`/api/v1/workspaces/${workspaceId}/applications`)
        .send({ name: `Service ${i}`, type: "backend_api" });
      expect(appRes.status).toBe(201);
    }

    const fourthApp = await ownerAgent
      .post(`/api/v1/workspaces/${workspaceId}/applications`)
      .send({ name: "Service 4", type: "backend_api" });
    expect(fourthApp.status).toBe(403);
    expect(fourthApp.body.error.code).toBe("PLAN_LIMIT_EXCEEDED");

    // 2) Free tier allows up to 2 workspace members (owner + 1 invitee); 2nd invite is blocked
    await viewerAgent.post("/api/v1/auth/register").send({
      name: "Free Viewer",
      email: "free-viewer@adminex.dev",
      password: "StrongPassword123!",
    });
    const firstInv = await ownerAgent
      .post(`/api/v1/workspaces/${workspaceId}/invitations`)
      .send({ email: "free-viewer@adminex.dev", role: "viewer" });
    expect(firstInv.status).toBe(201);

    const rawToken = generateRandomToken(16);
    await WorkspaceInvitation.updateOne(
      { _id: firstInv.body.data.invitation.id },
      { $set: { tokenHash: hashToken(rawToken) } }
    );
    await viewerAgent.post("/api/v1/workspaces/invitations/accept").send({ token: rawToken });

    const secondInv = await ownerAgent
      .post(`/api/v1/workspaces/${workspaceId}/invitations`)
      .send({ email: "blocked-third@adminex.dev", role: "member" });
    expect(secondInv.status).toBe(403);
    expect(secondInv.body.error.code).toBe("PLAN_LIMIT_EXCEEDED");

    // 3) Free tier allows up to 3 automation rules; 4th is blocked
    for (let i = 1; i <= 3; i += 1) {
      const ruleRes = await ownerAgent
        .post(`/api/v1/workspaces/${workspaceId}/automations`)
        .send({
          name: `Rule ${i}`,
          triggerType: "ai.budget_exceeded",
          actions: [{ type: "record_event" }],
        });
      expect(ruleRes.status).toBe(201);
    }
    const fourthRule = await ownerAgent
      .post(`/api/v1/workspaces/${workspaceId}/automations`)
      .send({
        name: "Rule 4",
        triggerType: "ai.budget_exceeded",
        actions: [{ type: "record_event" }],
      });
    expect(fourthRule.status).toBe(403);
    expect(fourthRule.body.error.code).toBe("PLAN_LIMIT_EXCEEDED");

    // 4) Start 14-day Pro trial -> unlocks up to 15 apps and 5 members
    const trialRes = await ownerAgent
      .post(`/api/v1/workspaces/${workspaceId}/billing/plan`)
      .send({ planTier: "pro", startTrial: true, billingCycle: "monthly" });
    expect(trialRes.status).toBe(200);
    expect(trialRes.body.data.subscription.status).toBe("trialing");
    expect(trialRes.body.data.subscription.planTier).toBe("pro");
    expect(trialRes.body.data.subscription.trialEndsAt).not.toBeNull();

    const fourthAppAfterUpgrade = await ownerAgent
      .post(`/api/v1/workspaces/${workspaceId}/applications`)
      .send({ name: "Service 4 Unlocked", type: "backend_api" });
    expect(fourthAppAfterUpgrade.status).toBe(201);

    // 5) Viewer cannot change or cancel workspace subscription (403)
    const viewerReadBilling = await viewerAgent.get(`/api/v1/workspaces/${workspaceId}/billing`);
    expect(viewerReadBilling.status).toBe(200);

    const viewerUpgrade = await viewerAgent
      .post(`/api/v1/workspaces/${workspaceId}/billing/plan`)
      .send({ planTier: "enterprise" });
    expect(viewerUpgrade.status).toBe(403);

    // 6) Upgrade to yearly Team plan, then cancel immediately -> reverts to Free entitlements
    const teamRes = await ownerAgent
      .post(`/api/v1/workspaces/${workspaceId}/billing/plan`)
      .send({ planTier: "team", billingCycle: "yearly" });
    expect(teamRes.status).toBe(200);
    expect(teamRes.body.data.subscription.planTier).toBe("team");
    expect(teamRes.body.data.subscription.status).toBe("active");
    expect(teamRes.body.data.subscription.billingCycle).toBe("yearly");

    const cancelRes = await ownerAgent
      .post(`/api/v1/workspaces/${workspaceId}/billing/cancel`)
      .send({ immediate: true });
    expect(cancelRes.status).toBe(200);
    expect(cancelRes.body.data.subscription.status).toBe("cancelled");
    expect(cancelRes.body.data.subscription.effectiveTier).toBe("free");
    expect(cancelRes.body.data.usage.applications.current).toBe(4);
    expect(cancelRes.body.data.usage.applications.limit).toBe(3);

    const fifthAppBlocked = await ownerAgent
      .post(`/api/v1/workspaces/${workspaceId}/applications`)
      .send({ name: "Service 5 Blocked", type: "backend_api" });
    expect(fifthAppBlocked.status).toBe(403);
    expect(fifthAppBlocked.body.error.code).toBe("PLAN_LIMIT_EXCEEDED");

    // Audit trail captures billing mutations
    const auditRes = await ownerAgent.get(`/api/v1/workspaces/${workspaceId}/audit?limit=30`);
    const actions = auditRes.body.data.logs.map((l: { action: string }) => l.action);
    expect(actions).toContain("billing.plan_changed");
    expect(actions).toContain("billing.subscription_cancelled");
  });

  it("enforces Free-tier minimum per-minute API rate limit (60 req/min) and 10,000 monthly API/event quota", async () => {
    const ownerAgent = request.agent(app);
    const regRes = await ownerAgent.post("/api/v1/auth/register").send({
      name: "Quota Tester",
      email: "quota-free@adminex.dev",
      password: "Password123!",
    });
    expect(regRes.status).toBe(201);
    const workspaceId = regRes.body.data.workspaces[0].id as string;

    const appRes = await ownerAgent
      .post(`/api/v1/workspaces/${workspaceId}/applications`)
      .send({ name: "Quota App", type: "backend_api" });
    expect(appRes.status).toBe(201);
    const publicAppId = appRes.body.data.application.publicAppId as string;
    const prodCred = (
      appRes.body.data.initialCredentials as Array<{
        environmentName: string;
        secretKey: string;
      }>
    ).find((c) => c.environmentName === "production")!;
    const apiKey = prodCred.secretKey;

    // 1) Billing overview reflects Free-tier minimum API usage limits
    const billingRes = await ownerAgent.get(`/api/v1/workspaces/${workspaceId}/billing`);
    expect(billingRes.status).toBe(200);
    expect(billingRes.body.data.usage.monthlyApiEvents.limit).toBe(10_000);
    expect(billingRes.body.data.usage.apiRequestsPerMinute).toBe(60);

    // 2) Per-minute Free-tier rate cap (60 req/min) blocks the 61st workspace API request
    for (let i = 1; i <= 60; i += 1) {
      const okRes = await ownerAgent
        .get(`/api/v1/workspaces/${workspaceId}/overview`)
        .set("x-test-enforce-rate-limit", "1");
      expect(okRes.status).toBe(200);
      expect(okRes.headers["x-ratelimit-limit"]).toBe("60");
      expect(okRes.headers["x-adminex-plan"]).toBe("free");
    }

    const blockedBurst = await ownerAgent
      .get(`/api/v1/workspaces/${workspaceId}/overview`)
      .set("x-test-enforce-rate-limit", "1");
    expect(blockedBurst.status).toBe(429);
    expect(blockedBurst.body.error.code).toBe("RATE_LIMIT_EXCEEDED");

    // Billing route stays reachable even while rate-blocked so users can upgrade
    const billingWhileThrottled = await ownerAgent
      .get(`/api/v1/workspaces/${workspaceId}/billing`)
      .set("x-test-enforce-rate-limit", "1");
    expect(billingWhileThrottled.status).toBe(200);

    // 3) Simulate reaching 10,000 monthly API calls/events on Free tier -> SDK ingestion blocked
    await UsageRecord.updateOne(
      { workspaceId: new mongoose.Types.ObjectId(workspaceId), periodKey: getCurrentPeriodKey() },
      { $set: { apiCallsCount: 10_000 } },
      { upsert: true }
    );

    const quotaBlockedIngest = await request(app)
      .post("/api/v1/ingest/events")
      .set("x-adminex-app-id", publicAppId)
      .set("x-adminex-api-key", apiKey)
      .set("x-adminex-environment", "production")
      .send({ name: "quota_exceeded_check" });
    expect(quotaBlockedIngest.status).toBe(429);
    expect(quotaBlockedIngest.body.error.code).toBe("PLAN_LIMIT_EXCEEDED");

    // 4) Upgrade to Pro -> monthly limit jumps to 250,000 and per-minute cap to 300
    const upgradeRes = await ownerAgent
      .post(`/api/v1/workspaces/${workspaceId}/billing/plan`)
      .send({ planTier: "pro", billingCycle: "monthly" });
    expect(upgradeRes.status).toBe(200);
    expect(upgradeRes.body.data.usage.monthlyApiEvents.limit).toBe(250_000);
    expect(upgradeRes.body.data.usage.apiRequestsPerMinute).toBe(300);

    const unlockedIngest = await request(app)
      .post("/api/v1/ingest/events")
      .set("x-adminex-app-id", publicAppId)
      .set("x-adminex-api-key", apiKey)
      .set("x-adminex-environment", "production")
      .set("x-test-enforce-rate-limit", "1")
      .send({ name: "quota_unlocked_after_upgrade" });
    expect(unlockedIngest.status).toBe(202);
    expect(unlockedIngest.headers["x-ratelimit-limit"]).toBe("300");
    expect(unlockedIngest.headers["x-adminex-plan"]).toBe("pro");
  });
});
