process.env.NODE_ENV = "test";
process.env.JWT_ACCESS_SECRET = "test-access-secret-minimum-32-characters-long";
process.env.JWT_REFRESH_SECRET = "test-refresh-secret-minimum-32-characters-long";

import http from "node:http";
import express from "express";
import { MongoMemoryServer } from "mongodb-memory-server";
import mongoose from "mongoose";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import Adminex from "../../sdk/src/index.js";
import { createApp } from "../src/app.js";
import { WorkspaceActivity } from "../src/models/WorkspaceActivity.js";
import { WorkspaceInvitation } from "../src/models/WorkspaceInvitation.js";
import { generateRandomToken, hashToken } from "../src/utils/crypto.js";

const app = createApp();
let mongoServer: MongoMemoryServer;
let adminexServer: http.Server;
let adminexBaseUrl: string;
let targetServer: http.Server;
let targetHealthUrl: string;
let simulateTargetDown = false;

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
    if (simulateTargetDown) {
      res.status(500).json({ status: "down" });
      return;
    }
    res.status(200).json({ status: "ok" });
  });
  targetServer = await new Promise<http.Server>((resolve) => {
    const server = targetApp.listen(0, "127.0.0.1", () => resolve(server));
  });
  const targetAddr = targetServer.address() as { port: number };
  targetHealthUrl = `http://127.0.0.1:${targetAddr.port}/health`;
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
  simulateTargetDown = false;
  const collections = await mongoose.connection.db?.collections();
  if (collections) {
    await Promise.all(collections.map((c) => c.deleteMany({})));
  }
});

describe("Phase 4: Monitoring, Health Probes, Failure Simulation & Alerting", () => {
  it("detects simulated downtime, triggers alert threshold, and records recovery", async () => {
    const agent = request.agent(app);
    const reg = await agent.post("/api/v1/auth/register").send({
      name: "Monitor Owner",
      email: "monitor@adminex.dev",
      password: "StrongPassword123!",
    });
    const workspaceId = reg.body.data.workspaces[0].id;

    const appRes = await agent.post(`/api/v1/workspaces/${workspaceId}/applications`).send({
      name: "Checkout API",
      type: "backend_api",
    });
    const appId = appRes.body.data.application.id;
    const prodEnv = appRes.body.data.environments.find(
      (e: { name: string }) => e.name === "production"
    );

    // Configure health check URL pointing at the controllable external server
    await agent
      .patch(`/api/v1/workspaces/${workspaceId}/applications/${appId}/environments/${prodEnv.id}`)
      .send({ healthCheckUrl: targetHealthUrl, healthCheckIntervalSec: 30 });

    // Create downtime alert rule (threshold: 2 consecutive failures)
    const ruleRes = await agent
      .post(`/api/v1/workspaces/${workspaceId}/monitoring/alerts`)
      .send({
        name: "Checkout Downtime",
        applicationId: appId,
        environment: "production",
        metric: "downtime",
        threshold: 2,
      });
    expect(ruleRes.status).toBe(201);

    // 1) Initial healthy probe
    const probeOk = await agent.post(
      `/api/v1/workspaces/${workspaceId}/monitoring/probes/${prodEnv.id}/run`
    );
    expect(probeOk.status).toBe(200);
    expect(probeOk.body.data.probe.status).toBe("healthy");
    expect(probeOk.body.data.probe.consecutiveFailures).toBe(0);

    // 2) Simulate outage (HTTP 500) -> 2 consecutive failures trigger alert
    simulateTargetDown = true;

    const fail1 = await agent.post(
      `/api/v1/workspaces/${workspaceId}/monitoring/probes/${prodEnv.id}/run`
    );
    expect(fail1.body.data.probe.status).toBe("unhealthy");
    expect(fail1.body.data.probe.consecutiveFailures).toBe(1);

    const fail2 = await agent.post(
      `/api/v1/workspaces/${workspaceId}/monitoring/probes/${prodEnv.id}/run`
    );
    expect(fail2.body.data.probe.status).toBe("unhealthy");
    expect(fail2.body.data.probe.consecutiveFailures).toBe(2);

    // 3) Bring target service back up -> probe detects recovery
    simulateTargetDown = false;
    const recover = await agent.post(
      `/api/v1/workspaces/${workspaceId}/monitoring/probes/${prodEnv.id}/run`
    );
    expect(recover.body.data.probe.status).toBe("healthy");
    expect(recover.body.data.probe.consecutiveFailures).toBe(0);

    // Verify monitoring overview contains probe history, uptime %, alert trigger, and recovery activity
    const monRes = await agent.get(`/api/v1/workspaces/${workspaceId}/monitoring?range=1h`);
    expect(monRes.status).toBe(200);
    expect(monRes.body.data.summary.totalHealthChecks).toBe(4);
    expect(monRes.body.data.summary.uptimePct).toBe(50);
    expect(monRes.body.data.recentAlertEvents.length).toBeGreaterThanOrEqual(1);
    expect(monRes.body.data.recentAlertEvents[0].metric).toBe("downtime");

    const activities = await WorkspaceActivity.find({ workspaceId }).select("action");
    const actions = activities.map((a) => a.action);
    expect(actions).toContain("health.failed");
    expect(actions).toContain("health.recovered");
  });

  it("aggregates API metrics (P95/P99, slow requests, error rate), triages errors, and enforces viewer RBAC", async () => {
    const ownerAgent = request.agent(app);
    const viewerAgent = request.agent(app);

    const reg = await ownerAgent.post("/api/v1/auth/register").send({
      name: "Telemetry Owner",
      email: "metrics@adminex.dev",
      password: "StrongPassword123!",
    });
    const workspaceId = reg.body.data.workspaces[0].id;

    await viewerAgent.post("/api/v1/auth/register").send({
      name: "Viewer User",
      email: "viewer-mon@adminex.dev",
      password: "StrongPassword123!",
    });

    const appRes = await ownerAgent.post(`/api/v1/workspaces/${workspaceId}/applications`).send({
      name: "Analytics API",
      type: "backend_api",
    });
    const publicAppId = appRes.body.data.application.publicAppId;
    const prodCred = appRes.body.data.initialCredentials.find(
      (c: { environmentName: string }) => c.environmentName === "production"
    );

    const sdk = new Adminex({
      appId: publicAppId,
      apiKey: prodCred.secretKey,
      environment: "production",
      baseUrl: adminexBaseUrl,
      flushIntervalMs: 0,
    });

    // Send 20+ metrics including 3 server errors (500) and 2 slow requests (>500ms)
    for (let i = 0; i < 20; i += 1) {
      sdk.recordMetric({
        endpoint: i % 2 === 0 ? "/v1/users" : "/v1/orders",
        method: "GET",
        statusCode: i < 3 ? 500 : 200,
        durationMs: i < 2 ? 750 : 40 + i * 2,
      });
    }
    sdk.captureError(new Error("Upstream timeout"), { severity: "high", category: "network" });
    await sdk.flush();
    await sdk.shutdown();

    // Create error_rate alert rule (threshold: 10%) -> 3/20 = 15% should trigger on monitoring fetch
    await ownerAgent.post(`/api/v1/workspaces/${workspaceId}/monitoring/alerts`).send({
      name: "High 5xx Rate",
      metric: "error_rate",
      threshold: 10,
      environment: "production",
    });

    const monRes = await ownerAgent.get(`/api/v1/workspaces/${workspaceId}/monitoring?range=24h`);
    expect(monRes.status).toBe(200);
    expect(monRes.body.data.summary.totalRequests).toBe(20);
    expect(monRes.body.data.summary.errorRequests5xx).toBe(3);
    expect(monRes.body.data.summary.errorRatePct).toBe(15);
    expect(monRes.body.data.summary.slowRequestsCount).toBe(2);
    expect(monRes.body.data.summary.p95LatencyMs).not.toBeNull();
    expect(monRes.body.data.summary.p99LatencyMs).not.toBeNull();
    expect(monRes.body.data.endpoints).toHaveLength(2);
    expect(monRes.body.data.recentAlertEvents.some((e: { metric: string }) => e.metric === "error_rate")).toBe(true);

    const errorId = monRes.body.data.errors[0].id;
    const resolveRes = await ownerAgent
      .patch(`/api/v1/workspaces/${workspaceId}/monitoring/errors/${errorId}`)
      .send({ resolutionStatus: "resolved" });
    expect(resolveRes.status).toBe(200);
    expect(resolveRes.body.data.errorGroup.resolutionStatus).toBe("resolved");

    // Invite viewer -> can read monitoring, cannot mutate error status or create alert rules
    const inv = await ownerAgent
      .post(`/api/v1/workspaces/${workspaceId}/invitations`)
      .send({ email: "viewer-mon@adminex.dev", role: "viewer" });
    const rawToken = generateRandomToken(16);
    await WorkspaceInvitation.updateOne(
      { _id: inv.body.data.invitation.id },
      { $set: { tokenHash: hashToken(rawToken) } }
    );
    await viewerAgent.post("/api/v1/workspaces/invitations/accept").send({ token: rawToken });

    const viewerRead = await viewerAgent.get(`/api/v1/workspaces/${workspaceId}/monitoring`);
    expect(viewerRead.status).toBe(200);

    const viewerMutate = await viewerAgent
      .patch(`/api/v1/workspaces/${workspaceId}/monitoring/errors/${errorId}`)
      .send({ resolutionStatus: "open" });
    expect(viewerMutate.status).toBe(403);
  });
});
