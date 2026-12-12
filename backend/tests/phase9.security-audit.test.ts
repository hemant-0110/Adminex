process.env.NODE_ENV = "test";
process.env.JWT_ACCESS_SECRET = "test-access-secret-minimum-32-characters-long";
process.env.JWT_REFRESH_SECRET = "test-refresh-secret-minimum-32-characters-long";

import { MongoMemoryServer } from "mongodb-memory-server";
import mongoose from "mongoose";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { AuditLog } from "../src/models/AuditLog.js";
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

describe("Phase 9: Security & Audit Management", () => {
  it("records immutable audit trails with request context for sensitive actions and blocks tampering", async () => {
    const ownerAgent = request.agent(app);

    const reg = await ownerAgent
      .post("/api/v1/auth/register")
      .set("User-Agent", "Adminex-Test-Suite/1.0")
      .set("X-Request-Id", "req_phase9_register_01")
      .send({
        name: "Security Owner",
        email: "sec-owner@adminex.dev",
        password: "StrongPassword123!",
      });
    expect(reg.status).toBe(201);
    const workspaceId = reg.body.data.workspaces[0].id;

    // 1) Create application + rotate credential + create notification channel
    const appRes = await ownerAgent
      .post(`/api/v1/workspaces/${workspaceId}/applications`)
      .set("User-Agent", "Adminex-Test-Suite/1.0")
      .send({ name: "Core Banking API", type: "backend_api" });
    expect(appRes.status).toBe(201);
    const appId = appRes.body.data.application.id;
    const prodCredId = appRes.body.data.initialCredentials.find(
      (c: { environmentName: string }) => c.environmentName === "production"
    ).credentialId;

    const rotateRes = await ownerAgent
      .post(`/api/v1/workspaces/${workspaceId}/applications/${appId}/credentials/${prodCredId}/rotate`)
      .send({});
    expect(rotateRes.status).toBe(200);

    const chanRes = await ownerAgent
      .post(`/api/v1/workspaces/${workspaceId}/notifications/channels`)
      .send({
        name: "SecOps Email",
        type: "email",
        target: "secops@adminex.dev",
        minSeverity: "critical",
      });
    expect(chanRes.status).toBe(201);

    // 2) Query audit trail and verify actor, action, resource, application, and requestContext
    const auditRes = await ownerAgent.get(`/api/v1/workspaces/${workspaceId}/audit?limit=50`);
    expect(auditRes.status).toBe(200);
    const actions = auditRes.body.data.logs.map((l: { action: string }) => l.action);
    expect(actions).toContain("workspace.created");
    expect(actions).toContain("application.created");
    expect(actions).toContain("credential.rotated");
    expect(actions).toContain("notification_channel.created");

    const rotatedLog = auditRes.body.data.logs.find(
      (l: { action: string }) => l.action === "credential.rotated"
    );
    expect(rotatedLog.actorEmail).toBe("sec-owner@adminex.dev");
    expect(rotatedLog.applicationId).toBe(appId);
    expect(rotatedLog.applicationName).toBe("Core Banking API");
    expect(rotatedLog.resource).toBe("credential");
    expect(rotatedLog.severity).toBe("warning");
    expect(rotatedLog.requestContext.ipAddress).toBeTruthy();

    const regLog = auditRes.body.data.logs.find(
      (l: { action: string }) => l.action === "workspace.created"
    );
    expect(regLog.requestContext.requestId).toBe("req_phase9_register_01");
    expect(regLog.requestContext.userAgent).toBe("Adminex-Test-Suite/1.0");

    // 3) Audit logs must be protected against modification and deletion via API & Mongoose
    const patchRes = await ownerAgent
      .patch(`/api/v1/workspaces/${workspaceId}/audit/${rotatedLog.id}`)
      .send({ summary: "Tampered summary" });
    expect(patchRes.status).toBe(403);
    expect(patchRes.body.error.code).toBe("AUDIT_LOG_IMMUTABLE");

    const delRes = await ownerAgent.delete(
      `/api/v1/workspaces/${workspaceId}/audit/${rotatedLog.id}`
    );
    expect(delRes.status).toBe(403);
    expect(delRes.body.error.code).toBe("AUDIT_LOG_IMMUTABLE");

    await expect(
      AuditLog.updateOne({ _id: rotatedLog.id }, { $set: { summary: "Direct tamper" } })
    ).rejects.toThrow(/append-only/i);
    await expect(AuditLog.deleteOne({ _id: rotatedLog.id })).rejects.toThrow(/append-only/i);
  });

  it("logs failed logins, suspicious activity, admin session revocation, and enforces strict RBAC/tenant isolation", async () => {
    const ownerAgent = request.agent(app);
    const memberAgent = request.agent(app);
    const outsiderAgent = request.agent(app);

    const reg = await ownerAgent.post("/api/v1/auth/register").send({
      name: "Chief Security Officer",
      email: "cso@adminex.dev",
      password: "StrongPassword123!",
    });
    const workspaceId = reg.body.data.workspaces[0].id;

    // Invite a member and verify member session exists
    await memberAgent
      .post("/api/v1/auth/register")
      .set("User-Agent", "Member-Browser/2.0")
      .send({
        name: "Regular Member",
        email: "member-sec@adminex.dev",
        password: "StrongPassword123!",
      });
    const inv = await ownerAgent
      .post(`/api/v1/workspaces/${workspaceId}/invitations`)
      .send({ email: "member-sec@adminex.dev", role: "member" });
    const rawToken = generateRandomToken(16);
    await WorkspaceInvitation.updateOne(
      { _id: inv.body.data.invitation.id },
      { $set: { tokenHash: hashToken(rawToken) } }
    );
    await memberAgent.post("/api/v1/workspaces/invitations/accept").send({ token: rawToken });

    await outsiderAgent.post("/api/v1/auth/register").send({
      name: "External Outsider",
      email: "outsider-p9@adminex.dev",
      password: "StrongPassword123!",
    });

    // 1) Simulate 3 failed login attempts against CSO account -> suspicious alert & notification
    for (let i = 0; i < 3; i += 1) {
      const fail = await request(app)
        .post("/api/v1/auth/login")
        .set("User-Agent", "CredentialStuffer/0.1")
        .send({ email: "cso@adminex.dev", password: "WrongPassword999!" });
      expect(fail.status).toBe(401);
    }

    // Wait briefly or check notifications & audit logs directly
    const notifRes = await ownerAgent.get(`/api/v1/workspaces/${workspaceId}/notifications`);
    expect(notifRes.status).toBe(200);
    expect(
      notifRes.body.data.notifications.some(
        (n: { category: string; severity: string }) =>
          n.category === "security_event" && n.severity === "critical"
      )
    ).toBe(true);

    // 2) Security overview shows active sessions, failed login history with suspicious flag, and posture
    const secRes = await ownerAgent.get(`/api/v1/workspaces/${workspaceId}/security/overview`);
    expect(secRes.status).toBe(200);
    expect(secRes.body.data.posture.immutableAuditLogs).toBe(true);
    expect(secRes.body.data.posture.httpOnlyCookies).toBe(true);
    expect(secRes.body.data.loginHistory.some((l: { isSuspicious: boolean }) => l.isSuspicious)).toBe(
      true
    );

    const memberSession = secRes.body.data.activeSessions.find(
      (s: { userEmail: string }) => s.userEmail === "member-sec@adminex.dev"
    );
    expect(memberSession).toBeTruthy();

    // 3) Unauthorized member & outsider attempts to read security/audit return 403 and log blocked audit events
    const memberAuditAttempt = await memberAgent.get(`/api/v1/workspaces/${workspaceId}/audit`);
    expect(memberAuditAttempt.status).toBe(403);

    const memberSecAttempt = await memberAgent.get(
      `/api/v1/workspaces/${workspaceId}/security/overview`
    );
    expect(memberSecAttempt.status).toBe(403);

    const outsiderAttempt = await outsiderAgent.get(`/api/v1/workspaces/${workspaceId}/audit`);
    expect(outsiderAttempt.status).toBe(403);

    // 4) Owner revokes member's active session -> member's /auth/me immediately returns 401
    const revokeRes = await ownerAgent.delete(
      `/api/v1/workspaces/${workspaceId}/security/sessions/${memberSession.id}`
    );
    expect(revokeRes.status).toBe(200);
    expect(revokeRes.body.data.revoked).toBe(true);

    const memberMeAfterRevoke = await memberAgent.get("/api/v1/auth/me");
    expect(memberMeAfterRevoke.status).toBe(401);

    // Verify all security events appear in workspace audit trail
    const finalAudit = await ownerAgent.get(`/api/v1/workspaces/${workspaceId}/audit?limit=50`);
    const actions = finalAudit.body.data.logs.map((l: { action: string }) => l.action);
    expect(actions).toContain("user.login_failed");
    expect(actions).toContain("security.suspicious_activity");
    expect(actions).toContain("security.rbac_denied");
    expect(actions).toContain("security.access_denied");
    expect(actions).toContain("session.revoked_by_admin");
  });
});
