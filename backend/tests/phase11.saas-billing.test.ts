process.env.NODE_ENV = "test";
process.env.JWT_ACCESS_SECRET = "test-access-secret-minimum-32-characters-long";
process.env.JWT_REFRESH_SECRET = "test-refresh-secret-minimum-32-characters-long";

import { MongoMemoryServer } from "mongodb-memory-server";
import mongoose from "mongoose";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { WorkspaceInvitation } from "../src/models/WorkspaceInvitation.js";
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
});
