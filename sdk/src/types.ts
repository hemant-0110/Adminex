export type AdminexEnvironment = "development" | "staging" | "production";

export interface AdminexConfig {
  appId: string;
  apiKey: string;
  environment: AdminexEnvironment;
  baseUrl?: string;
  enabled?: boolean;
  sampleRate?: number;
  flushIntervalMs?: number;
  maxBatchSize?: number;
  maxRetries?: number;
  timeoutMs?: number;
  debug?: boolean;
  fetchImpl?: typeof fetch;
  onError?: (error: Error) => void;
}

export interface HealthReportInput {
  status?: "healthy" | "degraded" | "unhealthy";
  latencyMs?: number;
  uptimeSeconds?: number;
  version?: string;
  checks?: Record<string, unknown>;
}

export interface EventContextOptions {
  userId?: string;
  timestamp?: string;
}

export interface ErrorContextOptions {
  category?: string;
  severity?: "low" | "medium" | "high" | "critical";
  context?: Record<string, unknown>;
}

export interface ApiMetricInput {
  endpoint: string;
  method: string;
  statusCode: number;
  durationMs: number;
  timestamp?: string;
}

export type AiProviderName = "openai" | "google" | "anthropic" | "groq" | "other";

export interface AiUsageInput {
  provider: AiProviderName;
  model: string;
  requestCount?: number;
  inputTokens: number;
  outputTokens: number;
  reportedCostUsd?: number;
  costSource?: "estimated" | "provider_verified" | "app_reported";
  status?: "success" | "error" | "rate_limited";
  latencyMs?: number;
  timestamp?: string;
}

export interface QueuedAiUsage {
  provider: AiProviderName;
  model: string;
  requestCount: number;
  inputTokens: number;
  outputTokens: number;
  reportedCostUsd?: number;
  costSource?: "estimated" | "provider_verified" | "app_reported";
  status: "success" | "error" | "rate_limited";
  latencyMs?: number;
  timestamp: string;
}

export interface AppUserIdentifyInput {
  externalUserId: string;
  displayName: string;
  email?: string | null;
  status?: "active" | "suspended" | "pending" | "disabled";
  metadata?: Record<string, unknown>;
  registeredAt?: string;
  lastActivityAt?: string;
}

export interface RevenueTrackInput {
  externalEventId: string;
  eventType:
    | "payment_succeeded"
    | "payment_failed"
    | "subscription_created"
    | "subscription_updated"
    | "subscription_cancelled"
    | "refund";
  amountCents: number;
  currency?: string;
  verificationLevel?: "app_reported" | "estimated";
  externalCustomerId?: string;
  externalSubscriptionId?: string;
  planName?: string;
  billingInterval?: "monthly" | "yearly" | "one_time";
  timestamp?: string;
}

export interface QueuedEvent {
  name: string;
  externalUserId?: string;
  properties?: Record<string, unknown>;
  timestamp: string;
}

export interface QueuedError {
  name: string;
  message: string;
  category: string;
  severity: "low" | "medium" | "high" | "critical";
  stack: string | null;
  context?: Record<string, unknown>;
  timestamp: string;
}

export interface QueuedMetric {
  endpoint: string;
  method: string;
  statusCode: number;
  durationMs: number;
  timestamp: string;
}

export interface FlushResult {
  flushed: boolean;
  eventsCount: number;
  errorsCount: number;
  metricsCount: number;
  aiUsageCount?: number;
}
