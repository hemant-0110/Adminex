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
}
