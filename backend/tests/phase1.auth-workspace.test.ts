process.env.NODE_ENV = "test";
process.env.JWT_ACCESS_SECRET = "test-access-secret-minimum-32-characters-long";
process.env.JWT_REFRESH_SECRET = "test-refresh-secret-minimum-32-characters-long";

import { MongoMemoryServer } from "mongodb-memory-server";
import mongoose from "mongoose";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { Session } from "../src/models/Session.js";
import { User } from "../src/models/User.js";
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

describe("Phase 1: Authentication, Sessions, Workspaces & RBAC", () => {
  it("registers a user with HTTP-only cookies, auto-creates personal workspace, and rejects duplicate emails", async () => {
    const agent = request.agent(app);

    const res = await agent.post("/api/v1/auth/register").send({
      name: "Alice Founder",
      email: "alice@example.com",
      password: "StrongPassword123!",
    });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.user.email).toBe("alice@example.com");
    expect(res.body.data.user.status).toBe("pending_verification");
    expect(res.body.data.workspaces).toHaveLength(1);
    expect(res.body.data.workspaces[0].type).toBe("personal");
    expect(res.body.data.workspaces[0].role).toBe("owner");

    const cookies = res.headers["set-cookie"] as unknown as string[];
    expect(cookies.some((c) => c.includes("adminex_access_token") && c.includes("HttpOnly"))).toBe(true);
    expect(cookies.some((c) => c.includes("adminex_refresh_token") && c.includes("HttpOnly"))).toBe(true);

    const meRes = await agent.get("/api/v1/auth/me");
    expect(meRes.status).toBe(200);
    expect(meRes.body.data.user.email).toBe("alice@example.com");

    const dupRes = await request(app).post("/api/v1/auth/register").send({
      name: "Alice Two",
      email: "alice@example.com",
      password: "StrongPassword123!",
    });
    expect(dupRes.status).toBe(409);
  });

  it("rotates refresh tokens and enforces immediate session revocation", async () => {
    const agent1 = request.agent(app);
    await agent1.post("/api/v1/auth/register").send({
      name: "Bob Ops",
      email: "bob@example.com",
      password: "StrongPassword123!",
    });

    // Capture initial refresh cookie before rotating
    const agent2 = request.agent(app);
    const loginRes = await agent2.post("/api/v1/auth/login").send({
      email: "bob@example.com",
      password: "StrongPassword123!",
    });
    expect(loginRes.status).toBe(200);

    const badLogin = await request(app).post("/api/v1/auth/login").send({
      email: "bob@example.com",
      password: "WrongPassword!",
    });
    expect(badLogin.status).toBe(401);

    // Refresh rotates token
    const refreshRes = await agent2.post("/api/v1/auth/refresh");
    expect(refreshRes.status).toBe(200);

    // List active sessions -> should see 2 sessions
    const sessionsRes = await agent1.get("/api/v1/auth/sessions");
    expect(sessionsRes.status).toBe(200);
    expect(sessionsRes.body.data.sessions).toHaveLength(2);

    const otherSession = sessionsRes.body.data.sessions.find(
      (s: { isCurrent: boolean }) => !s.isCurrent
    );
    expect(otherSession).toBeDefined();

    // Revoke agent2's session from agent1
    const revokeRes = await agent1.delete(`/api/v1/auth/sessions/${otherSession.id}`);
    expect(revokeRes.status).toBe(200);

    // agent2's existing access token must immediately fail
    const revokedMe = await agent2.get("/api/v1/auth/me");
    expect(revokedMe.status).toBe(401);

    // Logout all revokes remaining sessions
    const logoutAllRes = await agent1.post("/api/v1/auth/logout-all");
    expect(logoutAllRes.status).toBe(200);
    expect(await Session.countDocuments({ revokedAt: null })).toBe(0);
  });

  it("verifies email and resets password while revoking active sessions", async () => {
    const agent = request.agent(app);
    await agent.post("/api/v1/auth/register").send({
      name: "Carol Admin",
      email: "carol@example.com",
      password: "InitialPassword123!",
    });

    const rawVerifyToken = generateRandomToken(16);
    await User.updateOne(
      { email: "carol@example.com" },
      {
        $set: {
          emailVerificationTokenHash: hashToken(rawVerifyToken),
          emailVerificationExpiresAt: new Date(Date.now() + 60_000),
        },
      }
    );

    const verifyRes = await request(app)
      .post("/api/v1/auth/verify-email")
      .send({ token: rawVerifyToken });
    expect(verifyRes.status).toBe(200);
    expect(verifyRes.body.data.user.status).toBe("active");

    const rawResetToken = generateRandomToken(16);
    await User.updateOne(
      { email: "carol@example.com" },
      {
        $set: {
          passwordResetTokenHash: hashToken(rawResetToken),
          passwordResetExpiresAt: new Date(Date.now() + 60_000),
        },
      }
    );

    const resetRes = await request(app).post("/api/v1/auth/reset-password").send({
      token: rawResetToken,
      password: "NewSecurePassword123!",
    });
    expect(resetRes.status).toBe(200);

    // Existing session should be revoked
    const meAfterReset = await agent.get("/api/v1/auth/me");
    expect(meAfterReset.status).toBe(401);

    // Login with new password works
    const relogin = await request(app).post("/api/v1/auth/login").send({
      email: "carol@example.com",
      password: "NewSecurePassword123!",
    });
    expect(relogin.status).toBe(200);
  });

  it("enforces multi-tenant isolation, invitations, and RBAC permissions", async () => {
    const ownerAgent = request.agent(app);
    const outsiderAgent = request.agent(app);

    await ownerAgent.post("/api/v1/auth/register").send({
      name: "Owner User",
      email: "owner@example.com",
      password: "StrongPassword123!",
    });

    await outsiderAgent.post("/api/v1/auth/register").send({
      name: "Teammate User",
      email: "teammate@example.com",
      password: "StrongPassword123!",
    });

    // Owner creates an organization workspace
    const createWsRes = await ownerAgent.post("/api/v1/workspaces").send({
      name: "Acme Core Ops",
      type: "organization",
    });
    expect(createWsRes.status).toBe(201);
    const orgWorkspaceId = createWsRes.body.data.workspace.id;

    // Cross-tenant isolation: outsider cannot read or mutate owner's workspace
    const outsiderRead = await outsiderAgent.get(`/api/v1/workspaces/${orgWorkspaceId}/overview`);
    expect(outsiderRead.status).toBe(403);

    const outsiderUpdate = await outsiderAgent
      .patch(`/api/v1/workspaces/${orgWorkspaceId}`)
      .send({ name: "Hijacked" });
    expect(outsiderUpdate.status).toBe(403);

    // Owner invites teammate as viewer
    const inviteRes = await ownerAgent
      .post(`/api/v1/workspaces/${orgWorkspaceId}/invitations`)
      .send({ email: "teammate@example.com", role: "viewer" });
    expect(inviteRes.status).toBe(201);

    const rawInviteToken = generateRandomToken(16);
    await WorkspaceInvitation.updateOne(
      { _id: inviteRes.body.data.invitation.id },
      { $set: { tokenHash: hashToken(rawInviteToken) } }
    );

    // Teammate accepts invitation
    const acceptRes = await outsiderAgent
      .post("/api/v1/workspaces/invitations/accept")
      .send({ token: rawInviteToken });
    expect(acceptRes.status).toBe(200);
    expect(acceptRes.body.data.role).toBe("viewer");

    // Viewer can read overview and members
    const viewerOverview = await outsiderAgent.get(
      `/api/v1/workspaces/${orgWorkspaceId}/overview`
    );
    expect(viewerOverview.status).toBe(200);
    expect(viewerOverview.body.data.stats.memberCount).toBe(2);

    // Viewer cannot update workspace or invite members
    const viewerPatch = await outsiderAgent
      .patch(`/api/v1/workspaces/${orgWorkspaceId}`)
      .send({ name: "Viewer Rename" });
    expect(viewerPatch.status).toBe(403);

    const viewerInvite = await outsiderAgent
      .post(`/api/v1/workspaces/${orgWorkspaceId}/invitations`)
      .send({ email: "someone@example.com", role: "member" });
    expect(viewerInvite.status).toBe(403);

    // Owner promotes teammate to admin
    const membersRes = await ownerAgent.get(`/api/v1/workspaces/${orgWorkspaceId}/members`);
    const teammateMember = membersRes.body.data.members.find(
      (m: { email: string }) => m.email === "teammate@example.com"
    );

    const promoteRes = await ownerAgent
      .patch(`/api/v1/workspaces/${orgWorkspaceId}/members/${teammateMember.id}`)
      .send({ role: "admin" });
    expect(promoteRes.status).toBe(200);

    // Admin can update workspace name, but cannot demote owner
    const adminUpdate = await outsiderAgent
      .patch(`/api/v1/workspaces/${orgWorkspaceId}`)
      .send({ name: "Acme Platform Ops" });
    expect(adminUpdate.status).toBe(200);
    expect(adminUpdate.body.data.workspace.name).toBe("Acme Platform Ops");

    const ownerMember = membersRes.body.data.members.find(
      (m: { email: string }) => m.email === "owner@example.com"
    );
    const adminDemoteOwner = await outsiderAgent
      .patch(`/api/v1/workspaces/${orgWorkspaceId}/members/${ownerMember.id}`)
      .send({ role: "member" });
    expect(adminDemoteOwner.status).toBe(400);
  });
});
