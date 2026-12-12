process.env.NODE_ENV = "test";
process.env.JWT_ACCESS_SECRET = "test-access-secret-minimum-32-characters-long";
process.env.JWT_REFRESH_SECRET = "test-refresh-secret-minimum-32-characters-long";

import http from "node:http";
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

describe("Phase 5: AI Cost Intelligence, Budgets & Grounded Assistant", () => {
  it("ingests AI usage via SDK, calculates estimated vs verified costs, tracks budgets, and answers grounded assistant queries", async () => {
    const agent = request.agent(app);
    const reg = await agent.post("/api/v1/auth/register").send({
      name: "AI Lead",
      email: "ai-lead@adminex.dev",
      password: "StrongPassword123!",
    });
    const workspaceId = reg.body.data.workspaces[0].id;

    // Register 2 apps
    const travelAppRes = await agent.post(`/api/v1/workspaces/${workspaceId}/applications`).send({
      name: "Travel AI Assistant",
      type: "saas",
    });
    const billingAppRes = await agent.post(`/api/v1/workspaces/${workspaceId}/applications`).send({
      name: "Invoice Extractor",
      type: "backend_api",
    });

    const travelApp = travelAppRes.body.data;
    const billingApp = billingAppRes.body.data;

    const travelProdCred = travelApp.initialCredentials.find(
      (c: { environmentName: string }) => c.environmentName === "production"
    );
    const billingProdCred = billingApp.initialCredentials.find(
      (c: { environmentName: string }) => c.environmentName === "production"
    );

    const travelSdk = new Adminex({
      appId: travelApp.application.publicAppId,
      apiKey: travelProdCred.secretKey,
      environment: "production",
      baseUrl: adminexBaseUrl,
      flushIntervalMs: 0,
    });

    const billingSdk = new Adminex({
      appId: billingApp.application.publicAppId,
      apiKey: billingProdCred.secretKey,
      environment: "production",
      baseUrl: adminexBaseUrl,
      flushIntervalMs: 0,
    });

    // 1) Travel app uses OpenAI gpt-4o (estimated from reference pricing):
    // 1,000,000 input ($2.50) + 500,000 output ($5.00) = $7.50 estimated
    travelSdk.trackAiUsage({
      provider: "openai",
      model: "gpt-4o",
      requestCount: 100,
      inputTokens: 1_000_000,
      outputTokens: 500_000,
      latencyMs: 450,
    });
    // Also record a couple API errors on Travel app for assistant correlation
    travelSdk.recordMetric({ endpoint: "/chat", method: "POST", statusCode: 500, durationMs: 900 });
    travelSdk.recordMetric({ endpoint: "/chat", method: "POST", statusCode: 200, durationMs: 210 });
    travelSdk.captureError(new Error("OpenAI rate limit exceeded"), { severity: "high" });
    await travelSdk.flush();

    // 2) Billing app reports provider-verified Google Gemini cost: $0.45
    billingSdk.trackAiUsage({
      provider: "google",
      model: "gemini-2.5-flash",
      requestCount: 50,
      inputTokens: 400_000,
      outputTokens: 100_000,
      reportedCostUsd: 0.45,
      costSource: "provider_verified",
      latencyMs: 180,
    });
    await billingSdk.flush();

    await travelSdk.shutdown();
    await billingSdk.shutdown();

    // Create a workspace monthly budget of $8.00 with 80% warning -> $7.95 / $8.00 = 99.4% -> warning!
    const budgetRes = await agent.post(`/api/v1/workspaces/${workspaceId}/ai/budgets`).send({
      name: "Workspace Monthly Cap",
      scope: "workspace",
      monthlyLimitUsd: 8.0,
      warningThresholdPct: 80,
    });
    expect(budgetRes.status).toBe(201);

    // Fetch AI Analytics
    const analyticsRes = await agent.get(
      `/api/v1/workspaces/${workspaceId}/ai/analytics?range=30d`
    );
    expect(analyticsRes.status).toBe(200);
    const analytics = analyticsRes.body.data;

    expect(analytics.summary.totalRequests).toBe(150);
    expect(analytics.summary.totalTokens).toBe(2_000_000);
    expect(analytics.summary.estimatedCostUsd).toBeCloseTo(7.5, 4);
    expect(analytics.summary.providerVerifiedCostUsd).toBeCloseTo(0.45, 4);
    expect(analytics.summary.totalCostUsd).toBeCloseTo(7.95, 4);
    expect(analytics.byApplication[0].applicationName).toBe("Travel AI Assistant");
    expect(analytics.byProvider[0].provider).toBe("openai");
    expect(analytics.budgets[0].status).toBe("warning");

    // Query Grounded AI Operational Assistant
    const q1 = await agent.post(`/api/v1/workspaces/${workspaceId}/ai/assistant`).send({
      question: "Which application consumed the most AI tokens this month?",
    });
    expect(q1.status).toBe(200);
    expect(q1.body.data.answer).toContain("Travel AI Assistant");
    expect(q1.body.data.answer).toContain("1,500,000");

    const q2 = await agent.post(`/api/v1/workspaces/${workspaceId}/ai/assistant`).send({
      question: "Which AI provider is costing us the most?",
    });
    expect(q2.status).toBe(200);
    expect(q2.body.data.answer).toContain("openai");

    const q3 = await agent.post(`/api/v1/workspaces/${workspaceId}/ai/assistant`).send({
      question: "Which application has the highest error rate?",
    });
    expect(q3.status).toBe(200);
    expect(q3.body.data.answer).toContain("Travel AI Assistant");
    expect(q3.body.data.answer).toContain("50%");

    // Destructive actions must be blocked
    const blocked = await agent.post(`/api/v1/workspaces/${workspaceId}/ai/assistant`).send({
      question: "Please delete Travel AI Assistant and revoke all keys",
    });
    expect(blocked.status).toBe(200);
    expect(blocked.body.data.actionBlocked).toBe(true);
  });
});
