import { scrubRecord } from "./scrubber.js";
import type {
  AdminexConfig,
  AiUsageInput,
  ApiMetricInput,
  AppUserIdentifyInput,
  ErrorContextOptions,
  EventContextOptions,
  FlushResult,
  HealthReportInput,
  QueuedAiUsage,
  QueuedError,
  QueuedEvent,
  QueuedMetric,
  RevenueTrackInput,
} from "./types.js";

const DEFAULT_BASE_URL = "http://localhost:5000/api/v1";

export class Adminex {
  private readonly appId: string;
  private readonly apiKey: string;
  private readonly environment: AdminexConfig["environment"];
  private readonly baseUrl: string;
  private readonly enabled: boolean;
  private readonly sampleRate: number;
  private readonly maxBatchSize: number;
  private readonly maxRetries: number;
  private readonly timeoutMs: number;
  private readonly debug: boolean;
  private readonly fetchImpl: typeof fetch;
  private readonly onError?: (error: Error) => void;

  private eventQueue: QueuedEvent[] = [];
  private errorQueue: QueuedError[] = [];
  private metricQueue: QueuedMetric[] = [];
  private aiUsageQueue: QueuedAiUsage[] = [];
  private flushTimer: ReturnType<typeof setInterval> | null = null;
  private flushing = false;
  private latestHealth: HealthReportInput | undefined;

  constructor(config: AdminexConfig) {
    if (!config.appId?.trim()) {
      throw new Error("Adminex SDK: appId is required");
    }
    if (!config.apiKey?.trim()) {
      throw new Error("Adminex SDK: apiKey is required");
    }

    this.appId = config.appId.trim();
    this.apiKey = config.apiKey.trim();
    this.environment = config.environment;
    this.baseUrl = (config.baseUrl || DEFAULT_BASE_URL).replace(/\/$/, "");
    this.enabled = config.enabled ?? true;
    this.sampleRate = Math.min(1, Math.max(0, config.sampleRate ?? 1));
    this.maxBatchSize = Math.max(1, config.maxBatchSize ?? 25);
    this.maxRetries = Math.max(0, Math.min(5, config.maxRetries ?? 2));
    this.timeoutMs = Math.max(500, config.timeoutMs ?? 5000);
    this.debug = config.debug ?? false;
    this.fetchImpl = config.fetchImpl ?? globalThis.fetch;
    this.onError = config.onError;

    const flushIntervalMs = config.flushIntervalMs ?? 5000;
    if (this.enabled && flushIntervalMs > 0) {
      this.flushTimer = setInterval(() => {
        void this.flush();
      }, flushIntervalMs);

      if (
        typeof this.flushTimer === "object" &&
        this.flushTimer !== null &&
        "unref" in this.flushTimer &&
        typeof (this.flushTimer as { unref?: () => void }).unref === "function"
      ) {
        (this.flushTimer as { unref: () => void }).unref();
      }
    }
  }

  public reportHealth(input: HealthReportInput = {}): Promise<boolean> {
    if (!this.enabled) return Promise.resolve(false);

    const nodeProcess = (globalThis as { process?: { uptime?: () => number } }).process;
    const payload = {
      status: input.status ?? "healthy",
      latencyMs: input.latencyMs ?? null,
      uptimeSeconds:
        input.uptimeSeconds ??
        (typeof nodeProcess?.uptime === "function" ? Math.floor(nodeProcess.uptime()) : null),
      version: input.version ?? null,
      checks: scrubRecord(input.checks),
      timestamp: new Date().toISOString(),
    };

    return this.sendWithRetry("/ingest/health", "POST", payload)
      .then(() => true)
      .catch((err) => {
        this.handleInternalError(err);
        return false;
      });
  }

  public trackEvent(
    name: string,
    properties?: Record<string, unknown>,
    options?: EventContextOptions
  ): void {
    if (!this.enabled || !name?.trim()) return;
    if (!this.shouldSample()) return;

    this.eventQueue.push({
      name: name.trim(),
      ...(options?.userId ? { externalUserId: options.userId } : {}),
      properties: scrubRecord(properties),
      timestamp: options?.timestamp ?? new Date().toISOString(),
    });

    this.triggerFlushIfFull();
  }

  public captureError(error: unknown, options?: ErrorContextOptions): void {
    if (!this.enabled) return;

    const normalized = this.normalizeError(error);
    this.errorQueue.push({
      name: normalized.name,
      message: normalized.message,
      category: options?.category ?? "application",
      severity: options?.severity ?? "medium",
      stack: normalized.stack,
      context: scrubRecord(options?.context),
      timestamp: new Date().toISOString(),
    });

    this.triggerFlushIfFull();
  }

  public recordMetric(metric: ApiMetricInput): void {
    if (!this.enabled) return;
    if (!this.shouldSample()) return;

    this.metricQueue.push({
      endpoint: metric.endpoint,
      method: metric.method.toUpperCase(),
      statusCode: metric.statusCode,
      durationMs: Math.max(0, Number(metric.durationMs.toFixed(2))),
      timestamp: metric.timestamp ?? new Date().toISOString(),
    });

    this.triggerFlushIfFull();
  }

  public trackAiUsage(usage: AiUsageInput): void {
    if (!this.enabled || !usage.model?.trim()) return;
    if (!this.shouldSample()) return;

    this.aiUsageQueue.push({
      provider: usage.provider,
      model: usage.model.trim(),
      requestCount: Math.max(1, usage.requestCount ?? 1),
      inputTokens: Math.max(0, Math.floor(usage.inputTokens)),
      outputTokens: Math.max(0, Math.floor(usage.outputTokens)),
      ...(usage.reportedCostUsd !== undefined ? { reportedCostUsd: usage.reportedCostUsd } : {}),
      ...(usage.costSource ? { costSource: usage.costSource } : {}),
      status: usage.status ?? "success",
      ...(usage.latencyMs !== undefined ? { latencyMs: usage.latencyMs } : {}),
      timestamp: usage.timestamp ?? new Date().toISOString(),
    });

    this.triggerFlushIfFull();
  }

  public identifyUser(user: AppUserIdentifyInput): Promise<boolean> {
    if (!this.enabled || !user.externalUserId?.trim()) return Promise.resolve(false);

    const payload = {
      externalUserId: user.externalUserId.trim(),
      displayName: user.displayName.trim(),
      ...(user.email !== undefined ? { email: user.email } : {}),
      ...(user.status ? { status: user.status } : {}),
      metadata: scrubRecord(user.metadata),
      ...(user.registeredAt ? { registeredAt: user.registeredAt } : {}),
      lastActivityAt: user.lastActivityAt ?? new Date().toISOString(),
    };

    return this.sendWithRetry("/ingest/users", "POST", payload)
      .then(() => true)
      .catch((err) => {
        this.handleInternalError(err);
        return false;
      });
  }

  public trackRevenue(input: RevenueTrackInput): Promise<boolean> {
    if (!this.enabled || !input.externalEventId?.trim()) return Promise.resolve(false);

    return this.sendWithRetry("/ingest/revenue", "POST", {
      externalEventId: input.externalEventId.trim(),
      eventType: input.eventType,
      amountCents: Math.max(0, Math.round(input.amountCents)),
      currency: input.currency ?? "USD",
      verificationLevel: input.verificationLevel ?? "app_reported",
      ...(input.externalCustomerId ? { externalCustomerId: input.externalCustomerId } : {}),
      ...(input.externalSubscriptionId
        ? { externalSubscriptionId: input.externalSubscriptionId }
        : {}),
      ...(input.planName ? { planName: input.planName } : {}),
      billingInterval: input.billingInterval ?? "one_time",
      timestamp: input.timestamp ?? new Date().toISOString(),
    })
      .then(() => true)
      .catch((err) => {
        this.handleInternalError(err);
        return false;
      });
  }

  public expressMiddleware() {
    return (
      req: { method: string; path?: string; originalUrl?: string },
      res: { statusCode: number; on: (event: string, listener: () => void) => void },
      next: (err?: unknown) => void
    ) => {
      const start = performance.now();
      res.on("finish", () => {
        const durationMs = Number((performance.now() - start).toFixed(2));
        const rawPath = req.path || req.originalUrl || "/";
        const endpoint = rawPath.split("?")[0] || "/";
        this.recordMetric({
          endpoint,
          method: req.method,
          statusCode: res.statusCode,
          durationMs,
        });
      });
      next();
    };
  }

  public async getMetadata(): Promise<Record<string, unknown> | null> {
    if (!this.enabled) return null;
    try {
      const res = await this.sendWithRetry("/ingest/metadata", "GET");
      return res;
    } catch (err) {
      this.handleInternalError(err);
      return null;
    }
  }

  public async flush(): Promise<FlushResult> {
    if (
      !this.enabled ||
      this.flushing ||
      (this.eventQueue.length === 0 &&
        this.errorQueue.length === 0 &&
        this.metricQueue.length === 0 &&
        this.aiUsageQueue.length === 0 &&
        !this.latestHealth)
    ) {
      return { flushed: false, eventsCount: 0, errorsCount: 0, metricsCount: 0, aiUsageCount: 0 };
    }

    this.flushing = true;
    const events = this.eventQueue.splice(0, 100);
    const errors = this.errorQueue.splice(0, 50);
    const metrics = this.metricQueue.splice(0, 100);
    const aiUsage = this.aiUsageQueue.splice(0, 100);
    const health = this.latestHealth;
    this.latestHealth = undefined;

    try {
      await this.sendWithRetry("/ingest/batch", "POST", {
        ...(health ? { health } : {}),
        ...(events.length > 0 ? { events } : {}),
        ...(errors.length > 0 ? { errors } : {}),
        ...(metrics.length > 0 ? { metrics } : {}),
        ...(aiUsage.length > 0 ? { aiUsage } : {}),
      });
      return {
        flushed: true,
        eventsCount: events.length,
        errorsCount: errors.length,
        metricsCount: metrics.length,
        aiUsageCount: aiUsage.length,
      };
    } catch (err) {
      this.handleInternalError(err);
      return { flushed: false, eventsCount: 0, errorsCount: 0, metricsCount: 0, aiUsageCount: 0 };
    } finally {
      this.flushing = false;
    }
  }

  public async shutdown(): Promise<void> {
    if (this.flushTimer) {
      clearInterval(this.flushTimer);
      this.flushTimer = null;
    }
    await this.flush();
  }

  private triggerFlushIfFull(): void {
    const total =
      this.eventQueue.length +
      this.errorQueue.length +
      this.metricQueue.length +
      this.aiUsageQueue.length;
    if (total >= this.maxBatchSize) {
      void this.flush();
    }
  }

  private shouldSample(): boolean {
    if (this.sampleRate >= 1) return true;
    if (this.sampleRate <= 0) return false;
    return Math.random() <= this.sampleRate;
  }

  private normalizeError(error: unknown): {
    name: string;
    message: string;
    stack: string | null;
  } {
    if (error instanceof Error) {
      return {
        name: error.name || "Error",
        message: error.message || "Unknown error",
        stack: error.stack ?? null,
      };
    }
    if (typeof error === "string") {
      return { name: "Error", message: error, stack: null };
    }
    return { name: "Error", message: String(error), stack: null };
  }

  private async sendWithRetry(
    path: string,
    method: "GET" | "POST",
    body?: unknown
  ): Promise<Record<string, unknown>> {
    let attempt = 0;
    let lastError: Error = new Error("Request failed");

    while (attempt <= this.maxRetries) {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), this.timeoutMs);

      try {
        const response = await this.fetchImpl(`${this.baseUrl}${path}`, {
          method,
          signal: controller.signal,
          headers: {
            Accept: "application/json",
            "Content-Type": "application/json",
            "X-Adminex-App-Id": this.appId,
            "X-Adminex-Api-Key": this.apiKey,
            "X-Adminex-Environment": this.environment,
          },
          ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
        });

        clearTimeout(timeout);

        if (response.ok) {
          return (await response.json()) as Record<string, unknown>;
        }

        // Never retry client errors (4xx) except 429 rate limit
        if (response.status >= 400 && response.status < 500 && response.status !== 429) {
          throw new Error(`Adminex API rejected request (${response.status})`);
        }

        lastError = new Error(`Adminex API returned ${response.status}`);
      } catch (err) {
        clearTimeout(timeout);
        lastError = err instanceof Error ? err : new Error(String(err));
        if (lastError.message.includes("rejected request")) {
          throw lastError;
        }
      }

      attempt += 1;
      if (attempt <= this.maxRetries) {
        const backoffMs = Math.min(2000, 150 * Math.pow(2, attempt - 1));
        await new Promise((resolve) => setTimeout(resolve, backoffMs));
      }
    }

    throw lastError;
  }

  private handleInternalError(err: unknown): void {
    const error = err instanceof Error ? err : new Error(String(err));
    if (this.onError) {
      try {
        this.onError(error);
      } catch {
        // Ignore user callback failure
      }
    } else if (this.debug) {
      console.warn("[Adminex SDK]", error.message);
    }
  }
}
