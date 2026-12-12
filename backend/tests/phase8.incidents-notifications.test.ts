process.env.NODE_ENV = "test";
process.env.JWT_ACCESS_SECRET = "test-access-secret-minimum-32-characters-long";
process.env.JWT_REFRESH_SECRET = "test-refresh-secret-minimum-32-characters-long";

import http from "node:http";
import express from "express";
import { MongoMemoryServer } from "mongodb-memory-server";
import mongoose from "mongoose";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { WorkspaceInvitation } from "../src/models/WorkspaceInvitation.js";
import { generateRandomToken, hashToken } from "../src/utils/crypto.js";

const app = createApp();
let mongoServer: MongoMemoryServer;
let targetServer: http.Server;
let targetHealthUrl: string;
let webhookSinkUrl: string;
let simulateTargetDown = false;
const receivedWebhooks: Array<Record<string, unknown>> = [];

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create({
    binary: { version: "7.0.24" },
  });
  await mongoose.connect(mongoServer.getUri());

  const targetApp = express();
  targetApp.use(express.json());
  targetApp.get("/health", (_req, res) => {
    if (simulateTargetDown) {
      res.status(503).json({ status: "unavailable" });
      return;
    }
    res.status(200).json({ status: "ok" });
  });
  targetApp.post("/webhook-sink", (req, res) => {
    receivedWebhooks.push(req.body as Record<string, unknown>);
    res.status(200).json({ ok: true });
  });

  targetServer = await new Promise<http.Server>((resolve) => {
    const server = targetApp.listen(0, "127.0.0.1", () => resolve(server));
  });
  const addr = targetServer.address() as { port: number };
  targetHealthUrl = `http://127.0.0.1:${addr.port}/health`;
  webhookSinkUrl = `http://127.0.0.1:${addr.port}/webhook-sink`;
});

afterAll(async () => {
  await new Promise<void>((resolve) => targetServer.close(() => resolve()));
  await mongoose.disconnect();
  if (mongoServer) {
    await mongoServer.stop();
  }
});

beforeEach(async () => {
  simulateTargetDown = false;
  receivedWebhooks.length = 0;
  const collections = await mongoose.connection.db?.collections();
  if (collections) {
    await Promise.all(collections.map((c) => c.deleteMany({})));
  }
});

describe("Phase 8: Notifications & Incident Management", () => {
  it("generates notification, opens incident, dispatches webhook, and updates overview on simulated failure", async () => {
    const ownerAgent = request.agent(app);
    const reg = await ownerAgent.post("/api/v1/auth/register").send({
      name: "Incident Owner",
      email: "incident-owner@adminex.dev",
      password: "StrongPassword123!",
    });
    expect(reg.status).toBe(201);
    const workspaceId = reg.body.data.workspaces[0].id;

    // 1) Configure an external webhook channel for warning+ alerts
    const channelRes = await ownerAgent
      .post(`/api/v1/workspaces/${workspaceId}/notifications/channels`)
      .send({
        name: "Ops Webhook Sink",
        type: "webhook",
        target: webhookSinkUrl,
        minSeverity: "warning",
      });
    expect(channelRes.status).toBe(201);
    expect(channelRes.body.data.channel.type).toBe("webhook");

    // 2) Register an application and bind production healthCheckUrl
    const appRes = await ownerAgent.post(`/api/v1/workspaces/${workspaceId}/applications`).send({
      name: "Billing Gateway",
      type: "backend_api",
    });
    expect(appRes.status).toBe(201);
    const appId = appRes.body.data.application.id;
    const prodEnv = appRes.body.data.environments.find(
      (e: { name: string }) => e.name === "production"
    );

    const patchEnv = await ownerAgent
      .patch(`/api/v1/workspaces/${workspaceId}/applications/${appId}/environments/${prodEnv.id}`)
      .send({ healthCheckUrl: targetHealthUrl, healthCheckIntervalSec: 30 });
    expect(patchEnv.status).toBe(200);

    // 3) Simulate outage (HTTP 503) and run health probe
    simulateTargetDown = true;
    const probeFail = await ownerAgent.post(
      `/api/v1/workspaces/${workspaceId}/monitoring/probes/${prodEnv.id}/run`
    );
    expect(probeFail.status).toBe(200);
    expect(probeFail.body.data.probe.status).toBe("unhealthy");

    // Verify incident was auto-created
    const incRes = await ownerAgent.get(`/api/v1/workspaces/${workspaceId}/incidents`);
    expect(incRes.status).toBe(200);
    expect(incRes.body.data.incidents).toHaveLength(1);
    const autoIncident = incRes.body.data.incidents[0];
    expect(autoIncident.source).toBe("health_probe");
    expect(autoIncident.status).toBe("open");
    expect(autoIncident.severity).toBe("critical");
    expect(autoIncident.applicationName).toBe("Billing Gateway");

    // Verify in-app notification & external webhook dispatch
    const notifRes = await ownerAgent.get(`/api/v1/workspaces/${workspaceId}/notifications`);
    expect(notifRes.status).toBe(200);
    expect(notifRes.body.data.unreadCount).toBe(1);
    expect(notifRes.body.data.notifications[0].category).toBe("downtime");
    expect(notifRes.body.data.notifications[0].channelsDelivered).toContain("in_app");
    expect(notifRes.body.data.notifications[0].channelsDelivered).toContain("webhook");

    expect(receivedWebhooks).toHaveLength(1);
    expect(receivedWebhooks[0].severity).toBe("critical");
    expect(receivedWebhooks[0].category).toBe("downtime");

    // Verify Workspace Overview reflects live active incident and unread notification counts
    const overviewRes = await ownerAgent.get(`/api/v1/workspaces/${workspaceId}/overview`);
    expect(overviewRes.status).toBe(200);
    expect(overviewRes.body.data.stats.activeIncidentsCount).toBe(1);
    expect(overviewRes.body.data.stats.unreadNotificationsCount).toBe(1);
    expect(overviewRes.body.data.moduleAvailability.incidents.enabled).toBe(true);
    expect(overviewRes.body.data.moduleAvailability.notifications.enabled).toBe(true);

    // 4) Simulate recovery and re-run probe -> emits info recovery notification (does not trigger warning+ webhook)
    simulateTargetDown = false;
    const probeRecover = await ownerAgent.post(
      `/api/v1/workspaces/${workspaceId}/monitoring/probes/${prodEnv.id}/run`
    );
    expect(probeRecover.status).toBe(200);
    expect(probeRecover.body.data.probe.status).toBe("healthy");

    const notifAfterRecover = await ownerAgent.get(
      `/api/v1/workspaces/${workspaceId}/notifications`
    );
    expect(notifAfterRecover.body.data.unreadCount).toBe(2);
    expect(notifAfterRecover.body.data.notifications[0].severity).toBe("info");
    expect(receivedWebhooks).toHaveLength(1);
  });

  it("supports incident lifecycle, assignment, notes, read state, tenant isolation, and viewer RBAC", async () => {
    const ownerAgent = request.agent(app);
    const viewerAgent = request.agent(app);
    const outsiderAgent = request.agent(app);

    const ownerReg = await ownerAgent.post("/api/v1/auth/register").send({
      name: "Triage Owner",
      email: "triage-owner@adminex.dev",
      password: "StrongPassword123!",
    });
    const ownerId = ownerReg.body.data.user.id;
    const workspaceId = ownerReg.body.data.workspaces[0].id;

    await viewerAgent.post("/api/v1/auth/register").send({
      name: "Triage Viewer",
      email: "triage-viewer@adminex.dev",
      password: "StrongPassword123!",
    });
    const inv = await ownerAgent
      .post(`/api/v1/workspaces/${workspaceId}/invitations`)
      .send({ email: "triage-viewer@adminex.dev", role: "viewer" });
    const rawToken = generateRandomToken(16);
    await WorkspaceInvitation.updateOne(
      { _id: inv.body.data.invitation.id },
      { $set: { tokenHash: hashToken(rawToken) } }
    );
    await viewerAgent.post("/api/v1/workspaces/invitations/accept").send({ token: rawToken });

    await outsiderAgent.post("/api/v1/auth/register").send({
      name: "Outsider User",
      email: "outsider-p8@adminex.dev",
      password: "StrongPassword123!",
    });

    // Create manual incident
    const createRes = await ownerAgent
      .post(`/api/v1/workspaces/${workspaceId}/incidents`)
      .send({
        title: "Database connection pool saturation",
        description: "Checkout workers waiting >5s for primary pool slots.",
        severity: "high",
      });
    expect(createRes.status).toBe(201);
    const incidentId = createRes.body.data.incident.id;

    // Assign & progress status
    const patchInvestigating = await ownerAgent
      .patch(`/api/v1/workspaces/${workspaceId}/incidents/${incidentId}`)
      .send({ status: "investigating", assigneeId: ownerId });
    expect(patchInvestigating.status).toBe(200);
    expect(patchInvestigating.body.data.incident.status).toBe("investigating");

    // Add note
    const noteRes = await ownerAgent
      .post(`/api/v1/workspaces/${workspaceId}/incidents/${incidentId}/notes`)
      .send({ body: "Increased max pool size from 20 to 60 and draining stuck connections." });
    expect(noteRes.status).toBe(201);
    expect(noteRes.body.data.notesCount).toBe(1);

    // Resolve incident
    const resolveRes = await ownerAgent
      .patch(`/api/v1/workspaces/${workspaceId}/incidents/${incidentId}`)
      .send({
        status: "resolved",
        resolutionSummary: "Pool size tuned and idle timeouts enforced.",
      });
    expect(resolveRes.status).toBe(200);
    expect(resolveRes.body.data.incident.status).toBe("resolved");
    expect(resolveRes.body.data.incident.resolvedAt).not.toBeNull();

    // Check incident details, timeline, and notifications
    const listRes = await ownerAgent.get(`/api/v1/workspaces/${workspaceId}/incidents`);
    const inc = listRes.body.data.incidents[0];
    expect(inc.assignee.id).toBe(ownerId);
    expect(inc.notes).toHaveLength(1);
    expect(inc.timeline.length).toBeGreaterThanOrEqual(4);
    expect(inc.resolutionSummary).toBe("Pool size tuned and idle timeouts enforced.");

    const notifFeed = await ownerAgent.get(`/api/v1/workspaces/${workspaceId}/notifications`);
    expect(notifFeed.body.data.unreadCount).toBe(2);
    const firstId = notifFeed.body.data.notifications[0].id;

    const markOne = await ownerAgent.post(
      `/api/v1/workspaces/${workspaceId}/notifications/${firstId}/read`
    );
    expect(markOne.status).toBe(200);

    const afterOne = await ownerAgent.get(`/api/v1/workspaces/${workspaceId}/notifications`);
    expect(afterOne.body.data.unreadCount).toBe(1);

    const markAll = await ownerAgent.post(
      `/api/v1/workspaces/${workspaceId}/notifications/read-all`
    );
    expect(markAll.status).toBe(200);

    const afterAll = await ownerAgent.get(`/api/v1/workspaces/${workspaceId}/notifications`);
    expect(afterAll.body.data.unreadCount).toBe(0);

    // Viewer RBAC enforcement: can read, cannot mutate incidents or channels
    const viewerRead = await viewerAgent.get(`/api/v1/workspaces/${workspaceId}/incidents`);
    expect(viewerRead.status).toBe(200);

    const viewerCreate = await viewerAgent
      .post(`/api/v1/workspaces/${workspaceId}/incidents`)
      .send({ title: "Unauthorized incident", severity: "low" });
    expect(viewerCreate.status).toBe(403);

    const viewerAddNote = await viewerAgent
      .post(`/api/v1/workspaces/${workspaceId}/incidents/${incidentId}/notes`)
      .send({ body: "Viewer note attempt" });
    expect(viewerAddNote.status).toBe(403);

    const viewerChannel = await viewerAgent
      .post(`/api/v1/workspaces/${workspaceId}/notifications/channels`)
      .send({ name: "Bad channel", type: "webhook", target: webhookSinkUrl, minSeverity: "info" });
    expect(viewerChannel.status).toBe(403);

    // Cross-tenant isolation
    const outsiderRead = await outsiderAgent.get(`/api/v1/workspaces/${workspaceId}/incidents`);
    expect(outsiderRead.status).toBe(403);
  });
});
