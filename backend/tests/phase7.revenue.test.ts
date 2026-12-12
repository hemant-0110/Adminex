process.env.NODE_ENV = "test";
process.env.JWT_ACCESS_SECRET = "test-access-secret-minimum-32-characters-long";
process.env.JWT_REFRESH_SECRET = "test-refresh-secret-minimum-32-characters-long";

import crypto from "node:crypto";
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

function signStripe(payloadStr: string, secret: string, ts = "1700000000"): string {
  const sig = crypto
    .createHmac("sha256", secret)
    .update(`${ts}.${payloadStr}`)
    .digest("hex");
  return `t=${ts},v1=${sig}`;
}

function signRazorpay(payloadStr: string, secret: string): string {
  return crypto.createHmac("sha256", secret).update(payloadStr).digest("hex");
}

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

describe("Phase 7: Revenue, Subscription Analytics & Verified Webhooks", () => {
  it("verifies Stripe & Razorpay webhooks, deduplicates replays, separates verification levels, and computes MRR/ARR/LTV", async () => {
    const agent = request.agent(app);
    const reg = await agent.post("/api/v1/auth/register").send({
      name: "Finance Lead",
      email: "finance@adminex.dev",
      password: "StrongPassword123!",
    });
    const workspaceId = reg.body.data.workspaces[0].id;

    const appRes = await agent.post(`/api/v1/workspaces/${workspaceId}/applications`).send({
      name: "FinSaaS",
      type: "saas",
    });
    const appData = appRes.body.data;
    const prodCred = appData.initialCredentials.find(
      (c: { environmentName: string }) => c.environmentName === "production"
    );

    const stripeSecret = "whsec_stripe_test_secret_12345";
    const rzpSecret = "rzp_webhook_secret_67890";

    const stripeIntg = await agent
      .post(`/api/v1/workspaces/${workspaceId}/revenue/integrations`)
      .send({
        applicationId: appData.application.id,
        provider: "stripe",
        label: "Stripe Prod",
        webhookSecret: stripeSecret,
      });
    expect(stripeIntg.status).toBe(201);
    const stripePath = stripeIntg.body.data.integration.webhookPath;

    const rzpIntg = await agent
      .post(`/api/v1/workspaces/${workspaceId}/revenue/integrations`)
      .send({
        applicationId: appData.application.id,
        provider: "razorpay",
        label: "Razorpay Prod",
        webhookSecret: rzpSecret,
      });
    expect(rzpIntg.status).toBe(201);
    const rzpPath = rzpIntg.body.data.integration.webhookPath;

    // 1) Invalid Stripe signature must be rejected (401)
    const badStripePayload = JSON.stringify({
      id: "evt_bad_1",
      type: "invoice.payment_succeeded",
      data: { object: { amount_paid: 4900, currency: "usd" } },
    });
    const badRes = await request(app)
      .post(stripePath)
      .set("Content-Type", "application/json")
      .set("Stripe-Signature", "t=1700000000,v1=deadbeef")
      .send(badStripePayload);
    expect(badRes.status).toBe(401);

    // 2) Valid Stripe subscription created ($49/mo) + payment succeeded ($49)
    const subCreateBody = JSON.stringify({
      id: "evt_sub_1",
      type: "customer.subscription.created",
      data: {
        object: {
          id: "sub_pro_1",
          customer: "cus_1",
          currency: "usd",
          plan: { amount: 4900, interval: "month", nickname: "Pro Monthly" },
        },
      },
    });
    const subCreateRes = await request(app)
      .post(stripePath)
      .set("Content-Type", "application/json")
      .set("Stripe-Signature", signStripe(subCreateBody, stripeSecret))
      .send(subCreateBody);
    expect(subCreateRes.status).toBe(200);
    expect(subCreateRes.body.data.recorded).toBe(true);

    const payOkBody = JSON.stringify({
      id: "evt_pay_1",
      type: "invoice.payment_succeeded",
      data: {
        object: {
          amount_paid: 4900,
          currency: "usd",
          customer: "cus_1",
          subscription: "sub_pro_1",
        },
      },
    });
    const payOkRes = await request(app)
      .post(stripePath)
      .set("Content-Type", "application/json")
      .set("Stripe-Signature", signStripe(payOkBody, stripeSecret))
      .send(payOkBody);
    expect(payOkRes.status).toBe(200);
    expect(payOkRes.body.data.duplicate).toBe(false);

    // 3) Replay identical evt_pay_1 -> must return duplicate: true without double-counting
    const replayRes = await request(app)
      .post(stripePath)
      .set("Content-Type", "application/json")
      .set("Stripe-Signature", signStripe(payOkBody, stripeSecret))
      .send(payOkBody);
    expect(replayRes.status).toBe(200);
    expect(replayRes.body.data.duplicate).toBe(true);

    // 4) Second subscription created & cancelled (for LTV churn calculation) + payment failure
    const sub2Create = JSON.stringify({
      id: "evt_sub_2",
      type: "customer.subscription.created",
      data: {
        object: {
          id: "sub_pro_2",
          customer: "cus_2",
          currency: "usd",
          plan: { amount: 4900, interval: "month", nickname: "Pro Monthly" },
        },
      },
    });
    await request(app)
      .post(stripePath)
      .set("Content-Type", "application/json")
      .set("Stripe-Signature", signStripe(sub2Create, stripeSecret))
      .send(sub2Create);

    const sub2Cancel = JSON.stringify({
      id: "evt_sub_2_cancel",
      type: "customer.subscription.deleted",
      data: {
        object: {
          id: "sub_pro_2",
          customer: "cus_2",
          currency: "usd",
          plan: { amount: 4900, interval: "month", nickname: "Pro Monthly" },
        },
      },
    });
    await request(app)
      .post(stripePath)
      .set("Content-Type", "application/json")
      .set("Stripe-Signature", signStripe(sub2Cancel, stripeSecret))
      .send(sub2Cancel);

    const payFailBody = JSON.stringify({
      id: "evt_fail_1",
      type: "invoice.payment_failed",
      data: { object: { amount_due: 4900, currency: "usd", customer: "cus_3" } },
    });
    await request(app)
      .post(stripePath)
      .set("Content-Type", "application/json")
      .set("Stripe-Signature", signStripe(payFailBody, stripeSecret))
      .send(payFailBody);

    // 5) Valid Razorpay webhook ($20.00)
    const rzpBody = JSON.stringify({
      event_id: "evt_rzp_1",
      event: "payment.captured",
      payload: { payment: { entity: { id: "pay_rzp_1", amount: 2000, currency: "USD" } } },
    });
    const rzpRes = await request(app)
      .post(rzpPath)
      .set("Content-Type", "application/json")
      .set("X-Razorpay-Signature", signRazorpay(rzpBody, rzpSecret))
      .send(rzpBody);
    expect(rzpRes.status).toBe(200);
    expect(rzpRes.body.data.recorded).toBe(true);

    // 6) App SDK reported revenue ($15.00) -> marked app_reported
    const sdk = new Adminex({
      appId: appData.application.publicAppId,
      apiKey: prodCred.secretKey,
      environment: "production",
      baseUrl: adminexBaseUrl,
      flushIntervalMs: 0,
    });
    const sdkRevOk = await sdk.trackRevenue({
      externalEventId: "app_ord_101",
      eventType: "payment_succeeded",
      amountCents: 1500,
      currency: "USD",
      verificationLevel: "app_reported",
    });
    expect(sdkRevOk).toBe(true);
    await sdk.shutdown();

    // Verify Analytics
    const analyticsRes = await agent.get(`/api/v1/workspaces/${workspaceId}/revenue?range=30d`);
    expect(analyticsRes.status).toBe(200);
    const summary = analyticsRes.body.data.summary;

    expect(summary.providerConfirmedUsd).toBe(69); // $49 Stripe + $20 Razorpay (no double count!)
    expect(summary.appReportedUsd).toBe(15);
    expect(summary.totalRevenueUsd).toBe(84);
    expect(summary.mrrUsd).toBe(49);
    expect(summary.arrUsd).toBe(588);
    expect(summary.activeSubscriptions).toBe(1);
    expect(summary.cancelledSubscriptions).toBe(1);
    expect(summary.paymentFailuresCount).toBe(1);
    // ARPU $49 / 50% churn = $98 LTV
    expect(summary.estimatedLtvUsd).toBe(98);
  });
});
