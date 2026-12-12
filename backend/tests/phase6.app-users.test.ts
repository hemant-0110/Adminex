process.env.NODE_ENV = "test";
process.env.JWT_ACCESS_SECRET = "test-access-secret-minimum-32-characters-long";
process.env.JWT_REFRESH_SECRET = "test-refresh-secret-minimum-32-characters-long";

import crypto from "node:crypto";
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
let webhookServer: http.Server;
let webhookUrl: string;

let expectedWebhookSecret = "";
const receivedWebhookActions: Array<{
  action: string;
  externalUserId: string;
  signatureValid: boolean;
}> = [];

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

  const externalMgmtApp = express();
  externalMgmtApp.use(
    express.json({
      verify: (req, _res, buf) => {
        (req as express.Request & { rawBody?: Buffer }).rawBody = buf;
      },
    })
  );
  externalMgmtApp.post("/adminex/user-actions", (req, res) => {
    const sigHeader = String(req.header("x-adminex-signature") || "");
    const rawBody = (req as express.Request & { rawBody?: Buffer }).rawBody ?? Buffer.from("");
    const expectedSig = `sha256=${crypto
      .createHmac("sha256", expectedWebhookSecret)
      .update(rawBody)
      .digest("hex")}`;

    const signatureValid = sigHeader === expectedSig;
    receivedWebhookActions.push({
      action: req.body.action,
      externalUserId: req.body.externalUserId,
      signatureValid,
    });

    if (!signatureValid) {
      res.status(401).json({ error: "Invalid signature" });
      return;
    }
    res.status(200).json({ acknowledged: true });
  });

  webhookServer = await new Promise<http.Server>((resolve) => {
    const server = externalMgmtApp.listen(0, "127.0.0.1", () => resolve(server));
  });
  const whAddr = webhookServer.address() as { port: number };
  webhookUrl = `http://127.0.0.1:${whAddr.port}/adminex/user-actions`;
});

afterAll(async () => {
  await new Promise<void>((resolve) => webhookServer.close(() => resolve()));
  await new Promise<void>((resolve) => adminexServer.close(() => resolve()));
  await mongoose.disconnect();
  if (mongoServer) {
    await mongoServer.stop();
  }
});

beforeEach(async () => {
  expectedWebhookSecret = "";
  receivedWebhookActions.length = 0;
  const collections = await mongoose.connection.db?.collections();
  if (collections) {
    await Promise.all(collections.map((c) => c.deleteMany({})));
  }
});

describe("Phase 6: Centralized External User Management & Signed Actions", () => {
  it("isolates external identities per application and executes HMAC-signed suspend/revoke/reactivate actions", async () => {
    const ownerAgent = request.agent(app);
    const viewerAgent = request.agent(app);

    const reg = await ownerAgent.post("/api/v1/auth/register").send({
      name: "Admin Owner",
      email: "owner-p6@adminex.dev",
      password: "StrongPassword123!",
    });
    const workspaceId = reg.body.data.workspaces[0].id;

    await viewerAgent.post("/api/v1/auth/register").send({
      name: "Viewer P6",
      email: "viewer-p6@adminex.dev",
      password: "StrongPassword123!",
    });

    const app1Res = await ownerAgent.post(`/api/v1/workspaces/${workspaceId}/applications`).send({
      name: "FinApp",
      type: "saas",
    });
    const app2Res = await ownerAgent.post(`/api/v1/workspaces/${workspaceId}/applications`).send({
      name: "TravelApp",
      type: "web",
    });

    const app1 = app1Res.body.data;
    const app2 = app2Res.body.data;
    const app1Cred = app1.initialCredentials.find(
      (c: { environmentName: string }) => c.environmentName === "production"
    );
    const app2Cred = app2.initialCredentials.find(
      (c: { environmentName: string }) => c.environmentName === "production"
    );

    const sdk1 = new Adminex({
      appId: app1.application.publicAppId,
      apiKey: app1Cred.secretKey,
      environment: "production",
      baseUrl: adminexBaseUrl,
      flushIntervalMs: 0,
    });
    const sdk2 = new Adminex({
      appId: app2.application.publicAppId,
      apiKey: app2Cred.secretKey,
      environment: "production",
      baseUrl: adminexBaseUrl,
      flushIntervalMs: 0,
    });

    // Both apps report users sharing the same email — must remain separate app-scoped identities
    await sdk1.identifyUser({
      externalUserId: "fin_usr_1",
      displayName: "Jordan Fin",
      email: "shared@example.com",
      metadata: { tier: "enterprise", password: "secret" },
    });
    sdk1.trackEvent("invoice_exported", { format: "pdf" }, { userId: "fin_usr_1" });
    await sdk1.flush();

    await sdk2.identifyUser({
      externalUserId: "trv_usr_99",
      displayName: "Jordan Travel",
      email: "shared@example.com",
      metadata: { trips: 4 },
    });

    await sdk1.shutdown();
    await sdk2.shutdown();

    // List all external users -> 2 distinct records
    const listRes = await ownerAgent.get(`/api/v1/workspaces/${workspaceId}/app-users`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.data.users).toHaveLength(2);

    const finUser = listRes.body.data.users.find(
      (u: { externalUserId: string }) => u.externalUserId === "fin_usr_1"
    );

    // Detail includes scrubbed metadata + attributed event history
    const detailRes = await ownerAgent.get(
      `/api/v1/workspaces/${workspaceId}/app-users/${finUser.id}`
    );
    expect(detailRes.status).toBe(200);
    expect(detailRes.body.data.user.metadata.password).toBe("[Redacted]");
    expect(detailRes.body.data.recentEvents).toHaveLength(1);
    expect(detailRes.body.data.recentEvents[0].name).toBe("invoice_exported");

    // Attempting action before management webhook is configured must fail (400)
    const unconfiguredSuspend = await ownerAgent
      .post(`/api/v1/workspaces/${workspaceId}/app-users/${finUser.id}/suspend`)
      .send({ reason: "Policy check" });
    expect(unconfiguredSuspend.status).toBe(400);

    // Configure HMAC-signed management webhook on FinApp
    const mgmtRes = await ownerAgent
      .patch(`/api/v1/workspaces/${workspaceId}/applications/${app1.application.id}/management`)
      .send({ managementWebhookUrl: webhookUrl });
    expect(mgmtRes.status).toBe(200);
    expect(mgmtRes.body.data.managementIntegration.signingSecret).toMatch(/^whsec_/);
    expectedWebhookSecret = mgmtRes.body.data.managementIntegration.signingSecret;

    // Execute suspend -> revoke_sessions -> reactivate
    const suspendRes = await ownerAgent
      .post(`/api/v1/workspaces/${workspaceId}/app-users/${finUser.id}/suspend`)
      .send({ reason: "Suspicious billing activity" });
    expect(suspendRes.status).toBe(200);
    expect(suspendRes.body.data.user.status).toBe("suspended");

    const revokeRes = await ownerAgent
      .post(`/api/v1/workspaces/${workspaceId}/app-users/${finUser.id}/revoke-sessions`)
      .send({ reason: "Force re-login" });
    expect(revokeRes.status).toBe(200);
    expect(revokeRes.body.data.user.sessionsRevokedAt).not.toBeNull();

    const reactivateRes = await ownerAgent
      .post(`/api/v1/workspaces/${workspaceId}/app-users/${finUser.id}/reactivate`)
      .send({ reason: "Verified identity" });
    expect(reactivateRes.status).toBe(200);
    expect(reactivateRes.body.data.user.status).toBe("active");

    expect(receivedWebhookActions).toHaveLength(3);
    expect(receivedWebhookActions.every((a) => a.signatureValid)).toBe(true);
    expect(receivedWebhookActions.map((a) => a.action)).toEqual([
      "suspend",
      "revoke_sessions",
      "reactivate",
    ]);

    // Verify audit actions persisted on user detail
    const detailAfter = await ownerAgent.get(
      `/api/v1/workspaces/${workspaceId}/app-users/${finUser.id}`
    );
    expect(detailAfter.body.data.adminActions).toHaveLength(3);

    // Viewer RBAC check: can read app-users, blocked from executing actions (403)
    const inv = await ownerAgent
      .post(`/api/v1/workspaces/${workspaceId}/invitations`)
      .send({ email: "viewer-p6@adminex.dev", role: "viewer" });
    const rawToken = generateRandomToken(16);
    await WorkspaceInvitation.updateOne(
      { _id: inv.body.data.invitation.id },
      { $set: { tokenHash: hashToken(rawToken) } }
    );
    await viewerAgent.post("/api/v1/workspaces/invitations/accept").send({ token: rawToken });

    const viewerRead = await viewerAgent.get(`/api/v1/workspaces/${workspaceId}/app-users`);
    expect(viewerRead.status).toBe(200);

    const viewerSuspend = await viewerAgent
      .post(`/api/v1/workspaces/${workspaceId}/app-users/${finUser.id}/suspend`)
      .send({});
    expect(viewerSuspend.status).toBe(403);
  });
});
