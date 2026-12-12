process.env.NODE_ENV = "test";
process.env.JWT_ACCESS_SECRET = "test-access-secret-minimum-32-characters-long";
process.env.JWT_REFRESH_SECRET = "test-refresh-secret-minimum-32-characters-long";
process.env.INTEGRATION_ENCRYPTION_KEY = "test-integration-encryption-key-32-bytes";

import http from "node:http";
import express from "express";
import { MongoMemoryServer } from "mongodb-memory-server";
import mongoose from "mongoose";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import Adminex from "../../sdk/src/index.js";
import { createApp } from "../src/app.js";
import { WorkspaceInvitation } from "../src/models/WorkspaceInvitation.js";
import { generateRandomToken, hashToken } from "../src/utils/crypto.js";

const app = createApp();
let mongoServer: MongoMemoryServer;
let adminexServer: http.Server;
let adminexBaseUrl: string;
let mockServer: http.Server;
let mockBaseUrl: string;
let simulateHealthDown = false;
let simulateGitHubValid = true;
let simulateSlackDown = false;
const slackDeliveries: Array<Record<string, unknown>> = [];

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create({
    binary: { version: "7.0.24" },
  });
  await mongoose.connect(mongoServer.getUri());

  adminexServer = await new Promise<http.Server>((resolve) => {
    const server = app.listen(0, "127.0.0.1", () => resolve(server));
  });
  const adminexAddr = adminexServer.address() as { port: number };
  adminexBaseUrl = `http://127.0.0.1:${adminexAddr.port}/api/v1`;

  const mockApp = express();
  mockApp.use(express.json());
  mockApp.get("/health", (_req, res) => {
    if (simulateHealthDown) {
      res.status(503).json({ status: "unavailable" });
      return;
    }
    res.status(200).json({ status: "ok" });
  });
  mockApp.get("/github-user", (req, res) => {
    if (!simulateGitHubValid || req.header("authorization") !== "Bearer ghp_valid_token_1234") {
      res.status(401).json({ message: "Bad credentials" });
      return;
    }
    res.status(200).json({ login: "adminex-org" });
  });
  mockApp.post("/slack-webhook", (req, res) => {
    if (simulateSlackDown) {
      res.status(500).json({ error: "webhook_down" });
      return;
    }
    slackDeliveries.push(req.body as Record<string, unknown>);
    res.status(200).json({ ok: true });
  });

  mockServer = await new Promise<http.Server>((resolve) => {
    const server = mockApp.listen(0, "127.0.0.1", () => resolve(server));
  });
  const mockAddr = mockServer.address() as { port: number };
  mockBaseUrl = `http://127.0.0.1:${mockAddr.port}`;
});

afterAll(async () => {
  await new Promise<void>((resolve) => mockServer.close(() => resolve()));
  await new Promise<void>((resolve) => adminexServer.close(() => resolve()));
  await mongoose.disconnect();
  if (mongoServer) {
    await mongoServer.stop();
  }
});

beforeEach(async () => {
  simulateHealthDown = false;
  simulateGitHubValid = true;
  simulateSlackDown = false;
  slackDeliveries.length = 0;
  const collections = await mongoose.connection.db?.collections();
  if (collections) {
    await Promise.all(collections.map((c) => c.deleteMany({})));
  }
});

describe("Phase 10: Integrations & Event-Driven Automation Engine", () => {
  it("verifies third-party integrations before advertising connected state and masks stored secrets", async () => {
    const ownerAgent = request.agent(app);
    const reg = await ownerAgent.post("/api/v1/auth/register").send({
      name: "Platform Integrator",
      email: "integrator@adminex.dev",
      password: "StrongPassword123!",
    });
    const workspaceId = reg.body.data.workspaces[0].id;

    // 1) Invalid credentials must fail verification and NOT create a connected integration
    const badGithub = await ownerAgent
      .post(`/api/v1/workspaces/${workspaceId}/integrations`)
      .send({
        provider: "github",
        name: "Bad GitHub",
        credential: "ghp_invalid_token",
        config: { verifyEndpointUrl: `${mockBaseUrl}/github-user` },
      });
    expect(badGithub.status).toBe(400);

    const listAfterBad = await ownerAgent.get(`/api/v1/workspaces/${workspaceId}/integrations`);
    expect(listAfterBad.body.data.integrations).toHaveLength(0);
    expect(listAfterBad.body.data.catalog.length).toBeGreaterThanOrEqual(11);

    // 2) Valid GitHub credentials succeed live verification and return masked hint only
    const goodGithub = await ownerAgent
      .post(`/api/v1/workspaces/${workspaceId}/integrations`)
      .send({
        provider: "github",
        name: "Adminex GitHub Org",
        credential: "ghp_valid_token_1234",
        config: { verifyEndpointUrl: `${mockBaseUrl}/github-user`, organization: "adminex" },
      });
    expect(goodGithub.status).toBe(201);
    const integration = goodGithub.body.data.integration;
    expect(integration.status).toBe("connected");
    expect(integration.credentialHint).not.toContain("valid_token");
    expect(integration.encryptedCredentials).toBeUndefined();

    // 3) Re-test after simulated credential revocation transitions integration to "error"
    simulateGitHubValid = false;
    const retest = await ownerAgent.post(
      `/api/v1/workspaces/${workspaceId}/integrations/${integration.id}/test`
    );
    expect(retest.status).toBe(200);
    expect(retest.body.data.integration.status).toBe("error");
    expect(retest.body.data.integration.lastError).toMatch(/401/);
  });

  it("executes end-to-end automation workflows for application downtime, 80% AI budget, failure handling, and disable controls", async () => {
    const ownerAgent = request.agent(app);
    const viewerAgent = request.agent(app);

    const reg = await ownerAgent.post("/api/v1/auth/register").send({
      name: "Automation Owner",
      email: "auto-owner@adminex.dev",
      password: "StrongPassword123!",
    });
    const workspaceId = reg.body.data.workspaces[0].id;

    // Invite a viewer for RBAC verification
    await viewerAgent.post("/api/v1/auth/register").send({
      name: "Automation Viewer",
      email: "auto-viewer@adminex.dev",
      password: "StrongPassword123!",
    });
    const inv = await ownerAgent
      .post(`/api/v1/workspaces/${workspaceId}/invitations`)
      .send({ email: "auto-viewer@adminex.dev", role: "viewer" });
    const rawToken = generateRandomToken(16);
    await WorkspaceInvitation.updateOne(
      { _id: inv.body.data.invitation.id },
      { $set: { tokenHash: hashToken(rawToken) } }
    );
    await viewerAgent.post("/api/v1/workspaces/invitations/accept").send({ token: rawToken });

    // Connect verified Slack integration
    const slackRes = await ownerAgent
      .post(`/api/v1/workspaces/${workspaceId}/integrations`)
      .send({
        provider: "slack",
        name: "SRE Ops Slack",
        credential: `${mockBaseUrl}/slack-webhook`,
        config: { channelName: "#sre-alerts" },
      });
    expect(slackRes.status).toBe(201);
    const slackIntegrationId = slackRes.body.data.integration.id;
    slackDeliveries.length = 0; // clear initial verification ping

    // Register test app + configure production healthCheckUrl
    const appRes = await ownerAgent.post(`/api/v1/workspaces/${workspaceId}/applications`).send({
      name: "Payments Edge API",
      type: "backend_api",
    });
    const appId = appRes.body.data.application.id;
    const publicAppId = appRes.body.data.application.publicAppId;
    const prodCred = appRes.body.data.initialCredentials.find(
      (c: { environmentName: string }) => c.environmentName === "production"
    );
    const prodEnv = appRes.body.data.environments.find(
      (e: { name: string }) => e.name === "production"
    );

    await ownerAgent
      .patch(`/api/v1/workspaces/${workspaceId}/applications/${appId}/environments/${prodEnv.id}`)
      .send({ healthCheckUrl: `${mockBaseUrl}/health`, healthCheckIntervalSec: 30 });

    // Workflow 1: WHEN application unavailable (production) -> create incident + notify admins + record event + Slack
    const wf1Res = await ownerAgent
      .post(`/api/v1/workspaces/${workspaceId}/automations`)
      .send({
        name: "Production Outage Escalation",
        triggerType: "application.unavailable",
        conditions: [{ field: "environment", operator: "eq", value: "production" }],
        actions: [
          {
            type: "create_incident",
            severity: "critical",
            titleTemplate: "Auto Escalation: {{applicationName}} ({{environment}}) down",
          },
          { type: "notify_admins", severity: "critical" },
          { type: "record_event", severity: "warning" },
          { type: "dispatch_integration", integrationId: slackIntegrationId },
        ],
      });
    expect(wf1Res.status).toBe(201);
    const wf1Id = wf1Res.body.data.rule.id;

    // Trigger Workflow 1 via real health probe failure
    simulateHealthDown = true;
    await ownerAgent.post(`/api/v1/workspaces/${workspaceId}/monitoring/probes/${prodEnv.id}/run`);

    // Assert incident, audit log, Slack delivery, and execution history
    const incidentsAfterOutage = await ownerAgent.get(`/api/v1/workspaces/${workspaceId}/incidents`);
    expect(
      incidentsAfterOutage.body.data.incidents.some(
        (i: { title: string; source: string }) =>
          i.title === "Auto Escalation: Payments Edge API (production) down" &&
          i.source === "alert_rule"
      )
    ).toBe(true);
    expect(slackDeliveries.length).toBeGreaterThanOrEqual(1);

    // Workflow 2: WHEN monthly AI budget >= 80% -> notify owner + record event
    await ownerAgent.post(`/api/v1/workspaces/${workspaceId}/ai/budgets`).send({
      name: "Workspace Monthly AI Cap",
      scope: "workspace",
      monthlyLimitUsd: 10,
      warningThresholdPct: 80,
    });

    const wf2Res = await ownerAgent
      .post(`/api/v1/workspaces/${workspaceId}/automations`)
      .send({
        name: "AI Budget 80% Warning",
        triggerType: "ai.budget_exceeded",
        conditions: [{ field: "pctUsed", operator: "gte", value: 80 }],
        actions: [
          { type: "notify_owner", severity: "warning" },
          { type: "record_event", severity: "warning" },
        ],
      });
    expect(wf2Res.status).toBe(201);
    const wf2Id = wf2Res.body.data.rule.id;

    // Ingest $9.00 cost via SDK (90% of $10 monthly limit -> breaches 80% condition)
    const sdk = new Adminex({
      appId: publicAppId,
      apiKey: prodCred.secretKey,
      environment: "production",
      baseUrl: adminexBaseUrl,
      flushIntervalMs: 0,
    });
    sdk.trackAiUsage({
      provider: "openai",
      model: "gpt-4o",
      inputTokens: 1000,
      outputTokens: 500,
      reportedCostUsd: 9.0,
      latencyMs: 320,
    });
    await sdk.flush();
    await sdk.shutdown();

    // Verify both workflows executed cleanly
    const autoList = await ownerAgent.get(`/api/v1/workspaces/${workspaceId}/automations`);
    expect(autoList.status).toBe(200);
    const rule1 = autoList.body.data.rules.find((r: { id: string }) => r.id === wf1Id);
    const rule2 = autoList.body.data.rules.find((r: { id: string }) => r.id === wf2Id);
    expect(rule1.executionCount).toBe(1);
    expect(rule1.lastStatus).toBe("succeeded");
    expect(rule2.executionCount).toBe(1);
    expect(rule2.lastStatus).toBe("succeeded");

    const notifs = await ownerAgent.get(`/api/v1/workspaces/${workspaceId}/notifications`);
    expect(
      notifs.body.data.notifications.some(
        (n: { category: string; severity: string }) =>
          n.category === "ai_budget" && n.severity === "warning"
      )
    ).toBe(true);

    // Partial failure handling: Slack goes down -> rule execution logs partial_failure cleanly without throwing
    simulateSlackDown = true;
    await ownerAgent.post(`/api/v1/workspaces/${workspaceId}/monitoring/probes/${prodEnv.id}/run`);
    const autoAfterPartial = await ownerAgent.get(`/api/v1/workspaces/${workspaceId}/automations`);
    const partialRule = autoAfterPartial.body.data.rules.find((r: { id: string }) => r.id === wf1Id);
    expect(partialRule.executionCount).toBe(2);
    expect(partialRule.lastStatus).toBe("partial_failure");

    // Disable rule -> subsequent trigger does NOT run disabled rule
    const disableRes = await ownerAgent
      .patch(`/api/v1/workspaces/${workspaceId}/automations/${wf1Id}`)
      .send({ enabled: false });
    expect(disableRes.status).toBe(200);
    expect(disableRes.body.data.rule.enabled).toBe(false);

    await ownerAgent.post(`/api/v1/workspaces/${workspaceId}/monitoring/probes/${prodEnv.id}/run`);
    const autoAfterDisable = await ownerAgent.get(`/api/v1/workspaces/${workspaceId}/automations`);
    const disabledRule = autoAfterDisable.body.data.rules.find((r: { id: string }) => r.id === wf1Id);
    expect(disabledRule.executionCount).toBe(2);

    // Viewer RBAC enforcement: can read, cannot create/modify integrations or automations
    const viewerRead = await viewerAgent.get(`/api/v1/workspaces/${workspaceId}/automations`);
    expect(viewerRead.status).toBe(200);

    const viewerCreateRule = await viewerAgent
      .post(`/api/v1/workspaces/${workspaceId}/automations`)
      .send({
        name: "Unauthorized Rule",
        triggerType: "ai.budget_exceeded",
        actions: [{ type: "record_event" }],
      });
    expect(viewerCreateRule.status).toBe(403);
  });
});
