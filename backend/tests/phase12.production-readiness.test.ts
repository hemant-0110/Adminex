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

const app = createApp();
let mongoServer: MongoMemoryServer;
let adminexServer: http.Server;
let adminexBaseUrl: string;
let targetServer: http.Server;
let targetBaseUrl: string;

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create({
    binary: { version: "7.0.24" },
  });
  await mongoose.connect(mongoServer.getUri());

  adminexServer = await new Promise<http.Server>((resolve) => {
    const server = app.listen(0, "127.0.0.1", () => resolve(server));
  });
  const addr = adminexServer.address() as { port: number };
  adminexBaseUrl = `http://127.0.0.1:${addr.port}/api/v1`;

  const targetApp = express();
  targetApp.get("/health", (_req, res) => {
    res.status(503).json({ status: "down" });
  });
  targetServer = await new Promise<http.Server>((resolve) => {
    const server = targetApp.listen(0, "127.0.0.1", () => resolve(server));
  });
  const tAddr = targetServer.address() as { port: number };
  targetBaseUrl = `http://127.0.0.1:${tAddr.port}`;
});

afterAll(async () => {
  await new Promise<void>((resolve) => targetServer.close(() => resolve()));
  await new Promise<void>((resolve) => adminexServer.close(() => resolve()));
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

describe("Phase 12: Production Readiness, Hardening & Full E2E Regression", () => {
  it("verifies readiness probes, security headers, CORS rejection, rate limiting, and NoSQL operator sanitization", async () => {
    const healthRes = await request(app).get("/api/v1/health");
    expect(healthRes.status).toBe(200);
    expect(healthRes.body.data.version).toBe("1.0.0");
    expect(healthRes.headers["x-powered-by"]).toBeUndefined();
    expect(healthRes.headers["x-content-type-options"]).toBe("nosniff");
    expect(healthRes.headers["x-frame-options"]).toBe("SAMEORIGIN");
    expect(healthRes.headers["ratelimit"] || healthRes.headers["ratelimit-limit"]).toBeTruthy();

    const readyRes = await request(app).get("/api/v1/health/ready");
    expect(readyRes.status).toBe(200);
    expect(readyRes.body.data.ready).toBe(true);

    const metaRes = await request(app).get("/api/v1/meta");
    expect(metaRes.status).toBe(200);
    expect(metaRes.body.data.currentPhase.number).toBe(12);
    expect(metaRes.body.data.capabilities.productionReady).toBe(true);

    // Reject untrusted CORS origins cleanly with 403
    const badCors = await request(app)
      .get("/api/v1/public/plans")
      .set("Origin", "https://malicious.untrusted.example");
    expect(badCors.status).toBe(403);

    // Block NoSQL operator injection attempts safely
    const nosqlInjection = await request(app)
      .post("/api/v1/auth/login")
      .send({
        email: { $ne: "" },
        password: { $gt: "" },
      });
    expect(nosqlInjection.status).toBe(400);
    expect(nosqlInjection.body.error.code).toBe("VALIDATION_ERROR");
  });

  it("verifies full multi-phase E2E journey and strict cross-tenant isolation across all 12 module surfaces", async () => {
    const tenantAAgent = request.agent(app);
    const tenantBAgent = request.agent(app);

    const regA = await tenantAAgent.post("/api/v1/auth/register").send({
      name: "Tenant A Owner",
      email: "tenant-a@adminex.dev",
      password: "StrongPassword123!",
    });
    expect(regA.status).toBe(201);
    const wsA = regA.body.data.workspaces[0].id;

    const regB = await tenantBAgent.post("/api/v1/auth/register").send({
      name: "Tenant B Owner",
      email: "tenant-b@adminex.dev",
      password: "StrongPassword123!",
    });
    expect(regB.status).toBe(201);

    // 1) Upgrade Tenant A, register app, configure probe, trigger E2E SDK telemetry + outage automation
    await tenantAAgent
      .post(`/api/v1/workspaces/${wsA}/billing/plan`)
      .send({ planTier: "pro", startTrial: true });

    const appRes = await tenantAAgent.post(`/api/v1/workspaces/${wsA}/applications`).send({
      name: "Production SaaS Core",
      type: "saas",
    });
    expect(appRes.status).toBe(201);
    const appId = appRes.body.data.application.id;
    const publicAppId = appRes.body.data.application.publicAppId;
    const prodEnv = appRes.body.data.environments.find(
      (e: { name: string }) => e.name === "production"
    );
    const prodCred = appRes.body.data.initialCredentials.find(
      (c: { environmentName: string }) => c.environmentName === "production"
    );

    await tenantAAgent
      .patch(`/api/v1/workspaces/${wsA}/applications/${appId}/environments/${prodEnv.id}`)
      .send({ healthCheckUrl: `${targetBaseUrl}/health`, healthCheckIntervalSec: 30 });

    await tenantAAgent.post(`/api/v1/workspaces/${wsA}/automations`).send({
      name: "Production Failover Alert",
      triggerType: "application.unavailable",
      actions: [
        { type: "create_incident", severity: "critical" },
        { type: "notify_admins", severity: "critical" },
      ],
    });

    const sdk = new Adminex({
      appId: publicAppId,
      apiKey: prodCred.secretKey,
      environment: "production",
      baseUrl: adminexBaseUrl,
      flushIntervalMs: 0,
    });
    sdk.trackEvent("checkout_completed", { orderValue: 99, password: "must_be_scrubbed" });
    sdk.trackAiUsage({
      provider: "openai",
      model: "gpt-4o",
      inputTokens: 1500,
      outputTokens: 500,
      reportedCostUsd: 0.25,
    });
    await sdk.identifyUser({
      externalUserId: "usr_e2e_1",
      displayName: "E2E Customer",
      email: "customer@saas.io",
    });
    await sdk.flush();
    await sdk.shutdown();

    await tenantAAgent.post(`/api/v1/workspaces/${wsA}/monitoring/probes/${prodEnv.id}/run`);

    // Verify all Tenant A surfaces populated with real data
    const [overviewA, billingA, auditA] = await Promise.all([
      tenantAAgent.get(`/api/v1/workspaces/${wsA}/overview`),
      tenantAAgent.get(`/api/v1/workspaces/${wsA}/billing`),
      tenantAAgent.get(`/api/v1/workspaces/${wsA}/audit`),
    ]);
    expect(overviewA.status).toBe(200);
    expect(overviewA.body.data.stats.activeIncidentsCount).toBeGreaterThanOrEqual(1);
    expect(billingA.body.data.usage.monthlyEventsCount).toBeGreaterThanOrEqual(2);
    expect(auditA.body.data.logs.length).toBeGreaterThanOrEqual(2);

    // 2) Verify Tenant B receives 403 across EVERY protected workspace module on Tenant A's workspace
    const tenantAProtectedEndpoints = [
      `/api/v1/workspaces/${wsA}/overview`,
      `/api/v1/workspaces/${wsA}/applications`,
      `/api/v1/workspaces/${wsA}/monitoring`,
      `/api/v1/workspaces/${wsA}/ai/analytics`,
      `/api/v1/workspaces/${wsA}/app-users`,
      `/api/v1/workspaces/${wsA}/revenue`,
      `/api/v1/workspaces/${wsA}/incidents`,
      `/api/v1/workspaces/${wsA}/notifications`,
      `/api/v1/workspaces/${wsA}/audit`,
      `/api/v1/workspaces/${wsA}/security/overview`,
      `/api/v1/workspaces/${wsA}/integrations`,
      `/api/v1/workspaces/${wsA}/automations`,
      `/api/v1/workspaces/${wsA}/billing`,
    ];

    for (const url of tenantAProtectedEndpoints) {
      const res = await tenantBAgent.get(url);
      expect(res.status).toBe(403);
    }
  });
});
