import { describe, expect, it, vi } from "vitest";
import Adminex from "../src/index.js";

describe("@adminex/sdk", () => {
  it("batches events/errors/metrics and scrubs sensitive fields automatically", async () => {
    const calls: Array<{ url: string; body: Record<string, unknown> }> = [];
    const mockFetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      calls.push({
        url: String(input),
        body: init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : {},
      });
      return new Response(JSON.stringify({ success: true }), { status: 202 });
    }) as unknown as typeof fetch;

    const sdk = new Adminex({
      appId: "adx_app_test123",
      apiKey: "sk_prd_secret",
      environment: "production",
      baseUrl: "http://localhost:5000/api/v1",
      flushIntervalMs: 0,
      fetchImpl: mockFetch,
    });

    sdk.trackEvent(
      "user_registered",
      { plan: "pro", password: "my-secret-password", nested: { apiKey: "abc" } },
      { userId: "ext_1" }
    );
    sdk.captureError(new Error("Database timeout"), {
      severity: "high",
      context: { authorization: "Bearer raw-token", endpoint: "/checkout" },
    });
    sdk.recordMetric({
      endpoint: "/api/orders",
      method: "post",
      statusCode: 201,
      durationMs: 42.5,
    });

    const result = await sdk.flush();
    expect(result.flushed).toBe(true);
    expect(result.eventsCount).toBe(1);
    expect(result.errorsCount).toBe(1);
    expect(result.metricsCount).toBe(1);

    expect(calls).toHaveLength(1);
    const sentEvents = calls[0]!.body.events as Array<Record<string, unknown>>;
    expect((sentEvents[0]!.properties as Record<string, unknown>).password).toBe("[Redacted]");
    expect(
      ((sentEvents[0]!.properties as Record<string, unknown>).nested as Record<string, unknown>)
        .apiKey
    ).toBe("[Redacted]");

    const sentErrors = calls[0]!.body.errors as Array<Record<string, unknown>>;
    expect((sentErrors[0]!.context as Record<string, unknown>).authorization).toBe("[Redacted]");
  });

  it("retries transient 5xx responses up to maxRetries and never throws when offline", async () => {
    let attempts = 0;
    const failingFetch = vi.fn(async () => {
      attempts += 1;
      throw new Error("ECONNREFUSED");
    }) as unknown as typeof fetch;

    const capturedErrors: string[] = [];
    const sdk = new Adminex({
      appId: "adx_app_test123",
      apiKey: "sk_dev_secret",
      environment: "development",
      flushIntervalMs: 0,
      maxRetries: 2,
      fetchImpl: failingFetch,
      onError: (err) => capturedErrors.push(err.message),
    });

    sdk.trackEvent("page_viewed");
    const res = await sdk.flush();

    expect(res.flushed).toBe(false);
    expect(attempts).toBe(3); // initial attempt + 2 retries
    expect(capturedErrors).toHaveLength(1);
    expect(capturedErrors[0]).toContain("ECONNREFUSED");
  });

  it("respects sampleRate = 0 for events/metrics while still capturing errors", async () => {
    const mockFetch = vi.fn(
      async () => new Response(JSON.stringify({ success: true }), { status: 202 })
    ) as unknown as typeof fetch;

    const sdk = new Adminex({
      appId: "adx_app_test123",
      apiKey: "sk_stg_secret",
      environment: "staging",
      sampleRate: 0,
      flushIntervalMs: 0,
      fetchImpl: mockFetch,
    });

    sdk.trackEvent("dropped_event");
    sdk.recordMetric({ endpoint: "/health", method: "GET", statusCode: 200, durationMs: 5 });
    sdk.captureError(new Error("Always captured"));

    const res = await sdk.flush();
    expect(res.eventsCount).toBe(0);
    expect(res.metricsCount).toBe(0);
    expect(res.errorsCount).toBe(1);
  });

  it("batches AI usage telemetry via trackAiUsage", async () => {
    const sentBodies: Array<Record<string, unknown>> = [];
    const mockFetch = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      sentBodies.push(JSON.parse(String(init?.body)) as Record<string, unknown>);
      return new Response(JSON.stringify({ success: true }), { status: 202 });
    }) as unknown as typeof fetch;

    const sdk = new Adminex({
      appId: "adx_app_ai",
      apiKey: "sk_prd_ai",
      environment: "production",
      flushIntervalMs: 0,
      fetchImpl: mockFetch,
    });

    sdk.trackAiUsage({
      provider: "openai",
      model: "gpt-4o",
      inputTokens: 1000,
      outputTokens: 500,
      latencyMs: 320,
    });

    const res = await sdk.flush();
    expect(res.flushed).toBe(true);
    expect(res.aiUsageCount).toBe(1);
    expect(sentBodies[0]!.aiUsage).toHaveLength(1);
  });
});
