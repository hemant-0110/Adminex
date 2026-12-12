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

const app = createApp();
let mongoServer: MongoMemoryServer;
let adminexServer: http.Server;
let adminexBaseUrl: string;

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
});

afterAll(async () => {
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

describe("Phase 3: SDK Connectivity, Ingestion API & External Test App", () => {
  it("connects an independent Express test app via @adminex/sdk and displays real telemetry in the dashboard", async () => {
    const ownerAgent = request.agent(app);
    const reg = await ownerAgent.post("/api/v1/auth/register").send({
      name: "SDK Owner",
      email: "sdk-owner@adminex.dev",
      password: "StrongPassword123!",
    });
    const workspaceId = reg.body.data.workspaces[0].id;

    // Register a target application in Adminex
    const appRes = await ownerAgent.post(`/api/v1/workspaces/${workspaceId}/applications`).send({
      name: "External Orders Service",
      type: "backend_api",
      techStack: ["Express", "TypeScript"],
    });
    expect(appRes.status).toBe(201);

    const appId = appRes.body.data.application.id;
    const publicAppId = appRes.body.data.application.publicAppId;
    const prodCred = appRes.body.data.initialCredentials.find(
      (c: { environmentName: string }) => c.environmentName === "production"
    );

    // Boot an independent external Express test application instrumented with @adminex/sdk
    const sdk = new Adminex({
      appId: publicAppId,
      apiKey: prodCred.secretKey,
      environment: "production",
      baseUrl: adminexBaseUrl,
      flushIntervalMs: 0,
    });

    const externalApp = express();
    externalApp.use(sdk.expressMiddleware());
    externalApp.post("/checkout", (_req, res) => {
      sdk.trackEvent("checkout_completed", {
        orderId: "ord_101",
        password: "should_never_leak",
      });
      res.status(201).json({ ok: true });
    });
    externalApp.get("/boom", (_req, res) => {
      const err = new Error("Payment gateway timeout");
      sdk.captureError(err, {
        category: "payment",
        severity: "high",
        context: { token: "secret_tok", gateway: "stripe" },
      });
      res.status(500).json({ error: "Payment gateway timeout" });
    });

    // Verify metadata handshake via SDK
    const metadata = await sdk.getMetadata();
    expect(metadata).not.toBeNull();
    expect((metadata!.data as { publicAppId: string }).publicAppId).toBe(publicAppId);

    // Report health from external app
    const healthOk = await sdk.reportHealth({ status: "healthy", latencyMs: 14 });
    expect(healthOk).toBe(true);

    // Simulate real HTTP traffic hitting the external test application
    await request(externalApp).post("/checkout");
    await request(externalApp).get("/boom").catch(() => undefined);

    // Duplicate error to test server-side grouping
    sdk.captureError(new Error("Payment gateway timeout"), {
      category: "payment",
      severity: "high",
    });

    const flushRes = await sdk.flush();
    expect(flushRes.flushed).toBe(true);
    expect(flushRes.eventsCount).toBe(1);
    expect(flushRes.errorsCount).toBe(2);
    expect(flushRes.metricsCount).toBeGreaterThanOrEqual(1);

    await sdk.shutdown();

    // Verify telemetry appears in the Adminex application dashboard API
    const telemetryRes = await ownerAgent.get(
      `/api/v1/workspaces/${workspaceId}/applications/${appId}/telemetry?environment=production`
    );
    expect(telemetryRes.status).toBe(200);
    const data = telemetryRes.body.data;
    expect(data.sdkConnected).toBe(true);
    expect(data.latestHealth.status).toBe("healthy");
    expect(data.summary24h.eventsCount).toBe(1);
    expect(data.summary24h.openErrorGroupsCount).toBe(1);
    expect(data.recentEvents[0].name).toBe("checkout_completed");
    expect(data.recentEvents[0].properties.password).toBe("[Redacted]");
    expect(data.recentErrors[0].message).toBe("Payment gateway timeout");
    expect(data.recentErrors[0].occurrenceCount).toBe(2);
    expect(data.recentMetrics.some((m: { endpoint: string }) => m.endpoint === "/checkout")).toBe(
      true
    );
  });

  it("rejects mismatched environment keys and revoked credentials", async () => {
    const agent = request.agent(app);
    const reg = await agent.post("/api/v1/auth/register").send({
      name: "Security Owner",
      email: "sec@adminex.dev",
      password: "StrongPassword123!",
    });
    const workspaceId = reg.body.data.workspaces[0].id;

    const appRes = await agent.post(`/api/v1/workspaces/${workspaceId}/applications`).send({
      name: "Env Guarded App",
      type: "web",
    });
    const appId = appRes.body.data.application.id;
    const publicAppId = appRes.body.data.application.publicAppId;
    const devCred = appRes.body.data.initialCredentials.find(
      (c: { environmentName: string }) => c.environmentName === "development"
    );

    // Using development key while claiming production environment must be rejected (403)
    const wrongEnvRes = await request(app)
      .post("/api/v1/ingest/health")
      .set("X-Adminex-App-Id", publicAppId)
      .set("X-Adminex-Api-Key", devCred.secretKey)
      .set("X-Adminex-Environment", "production")
      .send({ status: "healthy" });
    expect(wrongEnvRes.status).toBe(403);

    // Revoke key -> subsequent ingestion returns 401
    await agent.post(
      `/api/v1/workspaces/${workspaceId}/applications/${appId}/credentials/${devCred.credentialId}/revoke`
    );

    const revokedRes = await request(app)
      .post("/api/v1/ingest/health")
      .set("X-Adminex-App-Id", publicAppId)
      .set("X-Adminex-Api-Key", devCred.secretKey)
      .send({ status: "healthy" });
    expect(revokedRes.status).toBe(401);
  });
});
