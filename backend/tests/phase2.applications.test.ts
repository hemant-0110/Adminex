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

describe("Phase 2: Application Management, Environments, Credentials & Isolation", () => {
  it("registers multiple applications with isolated environments and one-time secret credentials", async () => {
    const agent = request.agent(app);
    const reg = await agent.post("/api/v1/auth/register").send({
      name: "Platform Owner",
      email: "founder@adminex.dev",
      password: "StrongPassword123!",
    });
    const workspaceId = reg.body.data.workspaces[0].id;

    // Register App 1
    const app1Res = await agent.post(`/api/v1/workspaces/${workspaceId}/applications`).send({
      name: "FinFlow SaaS",
      type: "saas",
      description: "Financial operations platform",
      appUrl: "https://finflow.example.com",
      techStack: ["React", "Node.js", "MongoDB"],
      version: "2.1.0",
    });

    expect(app1Res.status).toBe(201);
    expect(app1Res.body.data.application.publicAppId).toMatch(/^adx_app_/);
    expect(app1Res.body.data.environments).toHaveLength(3);
    expect(app1Res.body.data.initialCredentials).toHaveLength(3);

    const prodCred = app1Res.body.data.initialCredentials.find(
      (c: { environmentName: string }) => c.environmentName === "production"
    );
    expect(prodCred.publicKey).toMatch(/^pk_prd_/);
    expect(prodCred.secretKey).toMatch(/^sk_prd_/);

    // Register App 2
    const app2Res = await agent.post(`/api/v1/workspaces/${workspaceId}/applications`).send({
      name: "Travel AI API",
      type: "backend_api",
      techStack: ["Python", "FastAPI"],
      environments: ["development", "production"],
    });
    expect(app2Res.status).toBe(201);
    expect(app2Res.body.data.environments).toHaveLength(2);

    // Verify list & overview reflect 2 active apps
    const listRes = await agent.get(`/api/v1/workspaces/${workspaceId}/applications`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.data.applications).toHaveLength(2);

    const overviewRes = await agent.get(`/api/v1/workspaces/${workspaceId}/overview`);
    expect(overviewRes.status).toBe(200);
    expect(overviewRes.body.data.stats.connectedApplicationsCount).toBe(2);

    // Subsequent GET detail must NEVER expose plaintext secretKey
    const detailRes = await agent.get(
      `/api/v1/workspaces/${workspaceId}/applications/${app1Res.body.data.application.id}`
    );
    expect(detailRes.status).toBe(200);
    for (const cred of detailRes.body.data.credentials) {
      expect(cred.secretKey).toBeUndefined();
      expect(cred.secretHash).toBeUndefined();
      expect(cred.maskedSecret).toContain("••••");
    }
  });

  it("supports credential rotation, revocation, environment config, and full lifecycle", async () => {
    const agent = request.agent(app);
    const reg = await agent.post("/api/v1/auth/register").send({
      name: "Ops Lead",
      email: "ops@adminex.dev",
      password: "StrongPassword123!",
    });
    const workspaceId = reg.body.data.workspaces[0].id;

    const created = await agent.post(`/api/v1/workspaces/${workspaceId}/applications`).send({
      name: "Billing Service",
      type: "backend_api",
    });
    const appId = created.body.data.application.id;
    const prodEnv = created.body.data.environments.find(
      (e: { name: string }) => e.name === "production"
    );
    const initialProdCred = created.body.data.initialCredentials.find(
      (c: { environmentName: string }) => c.environmentName === "production"
    );

    // Update environment health check config
    const envPatch = await agent
      .patch(`/api/v1/workspaces/${workspaceId}/applications/${appId}/environments/${prodEnv.id}`)
      .send({
        healthCheckUrl: "https://billing.example.com/health",
        healthCheckIntervalSec: 30,
        allowedOrigins: ["https://app.example.com"],
      });
    expect(envPatch.status).toBe(200);
    expect(envPatch.body.data.environment.healthCheckIntervalSec).toBe(30);

    // Rotate production credential -> old revoked, new plaintext returned once
    const rotateRes = await agent.post(
      `/api/v1/workspaces/${workspaceId}/applications/${appId}/credentials/${initialProdCred.credentialId}/rotate`
    );
    expect(rotateRes.status).toBe(200);
    expect(rotateRes.body.data.secretKey).toMatch(/^sk_prd_/);
    expect(rotateRes.body.data.secretKey).not.toBe(initialProdCred.secretKey);
    expect(rotateRes.body.data.revokedCredentialId).toBe(initialProdCred.credentialId);

    // Revoke rotated credential
    const newCredId = rotateRes.body.data.credential.id;
    const revokeRes = await agent.post(
      `/api/v1/workspaces/${workspaceId}/applications/${appId}/credentials/${newCredId}/revoke`
    );
    expect(revokeRes.status).toBe(200);
    expect(revokeRes.body.data.credential.status).toBe("revoked");

    // Edit, Archive, Restore
    const editRes = await agent
      .patch(`/api/v1/workspaces/${workspaceId}/applications/${appId}`)
      .send({ name: "Billing Engine", version: "1.2.0" });
    expect(editRes.status).toBe(200);
    expect(editRes.body.data.application.name).toBe("Billing Engine");

    const archiveRes = await agent.post(
      `/api/v1/workspaces/${workspaceId}/applications/${appId}/archive`
    );
    expect(archiveRes.status).toBe(200);
    expect(archiveRes.body.data.status).toBe("archived");

    const overviewArchived = await agent.get(`/api/v1/workspaces/${workspaceId}/overview`);
    expect(overviewArchived.body.data.stats.connectedApplicationsCount).toBe(0);
    expect(overviewArchived.body.data.stats.archivedApplicationsCount).toBe(1);

    const restoreRes = await agent.post(
      `/api/v1/workspaces/${workspaceId}/applications/${appId}/restore`
    );
    expect(restoreRes.status).toBe(200);
    expect(restoreRes.body.data.status).toBe("active");

    // Delete requires exact confirmation name
    const badDelete = await agent
      .delete(`/api/v1/workspaces/${workspaceId}/applications/${appId}`)
      .send({ confirmName: "Wrong Name" });
    expect(badDelete.status).toBe(400);

    const goodDelete = await agent
      .delete(`/api/v1/workspaces/${workspaceId}/applications/${appId}`)
      .send({ confirmName: "Billing Engine" });
    expect(goodDelete.status).toBe(200);

    const afterDelete = await agent.get(
      `/api/v1/workspaces/${workspaceId}/applications/${appId}`
    );
    expect(afterDelete.status).toBe(404);
  });

  it("enforces cross-tenant isolation and viewer RBAC boundaries on applications", async () => {
    const ownerAgent = request.agent(app);
    const outsiderAgent = request.agent(app);

    const ownerReg = await ownerAgent.post("/api/v1/auth/register").send({
      name: "Tenant One",
      email: "t1@adminex.dev",
      password: "StrongPassword123!",
    });
    const workspaceId = ownerReg.body.data.workspaces[0].id;

    await outsiderAgent.post("/api/v1/auth/register").send({
      name: "Tenant Two",
      email: "t2@adminex.dev",
      password: "StrongPassword123!",
    });

    const created = await ownerAgent.post(`/api/v1/workspaces/${workspaceId}/applications`).send({
      name: "Private Portal",
      type: "web",
    });
    const appId = created.body.data.application.id;
    const prodEnvId = created.body.data.environments[0].id;

    // Cross-tenant outsider is blocked
    const crossRead = await outsiderAgent.get(
      `/api/v1/workspaces/${workspaceId}/applications/${appId}`
    );
    expect(crossRead.status).toBe(403);

    // Invite outsider as viewer
    const inviteRes = await ownerAgent
      .post(`/api/v1/workspaces/${workspaceId}/invitations`)
      .send({ email: "t2@adminex.dev", role: "viewer" });
    const rawToken = generateRandomToken(16);
    await WorkspaceInvitation.updateOne(
      { _id: inviteRes.body.data.invitation.id },
      { $set: { tokenHash: hashToken(rawToken) } }
    );
    await outsiderAgent.post("/api/v1/workspaces/invitations/accept").send({ token: rawToken });

    // Viewer can read application overview, gets zero credential metadata, and cannot create keys or mutate
    const viewerRead = await outsiderAgent.get(
      `/api/v1/workspaces/${workspaceId}/applications/${appId}`
    );
    expect(viewerRead.status).toBe(200);
    expect(viewerRead.body.data.credentials).toHaveLength(0);

    const viewerCreateApp = await outsiderAgent
      .post(`/api/v1/workspaces/${workspaceId}/applications`)
      .send({ name: "Unauthorized App", type: "web" });
    expect(viewerCreateApp.status).toBe(403);

    const viewerCreateKey = await outsiderAgent
      .post(
        `/api/v1/workspaces/${workspaceId}/applications/${appId}/environments/${prodEnvId}/credentials`
      )
      .send({});
    expect(viewerCreateKey.status).toBe(403);
  });
});
