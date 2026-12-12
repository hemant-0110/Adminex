import type { ApiErrorResponse, ApiSuccessResponse } from "../types/api";

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || "/api/v1").replace(/\/$/, "");

export class ApiClientError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly details?: unknown;

  constructor(message: string, statusCode: number, code = "API_ERROR", details?: unknown) {
    super(message);
    this.name = "ApiClientError";
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

export interface ApiTimedResult<T> {
  payload: ApiSuccessResponse<T>;
  latencyMs: number;
}

let refreshPromise: Promise<boolean> | null = null;

async function tryRefreshSession(): Promise<boolean> {
  if (!refreshPromise) {
    refreshPromise = (async () => {
      try {
        const res = await fetch(`${API_BASE_URL}/auth/refresh`, {
          method: "POST",
          credentials: "include",
          headers: { Accept: "application/json" },
        });
        return res.ok;
      } catch {
        return false;
      } finally {
        refreshPromise = null;
      }
    })();
  }
  return refreshPromise;
}

const AUTH_NO_REFRESH_PATHS = new Set([
  "/auth/login",
  "/auth/register",
  "/auth/refresh",
  "/auth/logout",
  "/auth/verify-email",
  "/auth/forgot-password",
  "/auth/reset-password",
]);

async function executeRequest<T>(
  method: "GET" | "POST" | "PATCH" | "DELETE",
  path: string,
  body?: unknown,
  options?: { workspaceId?: string; retryOnUnauthorized?: boolean }
): Promise<ApiTimedResult<T>> {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  const url = `${API_BASE_URL}${normalizedPath}`;
  const start = performance.now();

  const headers: Record<string, string> = {
    Accept: "application/json",
  };
  if (body !== undefined) {
    headers["Content-Type"] = "application/json";
  }
  if (options?.workspaceId) {
    headers["X-Workspace-Id"] = options.workspaceId;
  }

  const response = await fetch(url, {
    method,
    credentials: "include",
    headers,
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });

  if (
    response.status === 401 &&
    options?.retryOnUnauthorized !== false &&
    !AUTH_NO_REFRESH_PATHS.has(normalizedPath)
  ) {
    const refreshed = await tryRefreshSession();
    if (refreshed) {
      return executeRequest<T>(method, path, body, {
        ...options,
        retryOnUnauthorized: false,
      });
    }
  }

  const latencyMs = Math.round(performance.now() - start);
  const parsedBody = (await response.json()) as ApiSuccessResponse<T> | ApiErrorResponse;

  if (!response.ok || !parsedBody.success) {
    const errorBody = parsedBody as ApiErrorResponse;
    throw new ApiClientError(
      errorBody?.error?.message || `Request failed with status ${response.status}`,
      response.status,
      errorBody?.error?.code || "HTTP_ERROR",
      errorBody?.error?.details
    );
  }

  return {
    payload: parsedBody,
    latencyMs,
  };
}

export function apiGet<T>(path: string, workspaceId?: string): Promise<ApiTimedResult<T>> {
  return executeRequest<T>("GET", path, undefined, { workspaceId });
}

export function apiPost<T>(
  path: string,
  body?: unknown,
  workspaceId?: string
): Promise<ApiTimedResult<T>> {
  return executeRequest<T>("POST", path, body, { workspaceId });
}

export function apiPatch<T>(
  path: string,
  body?: unknown,
  workspaceId?: string
): Promise<ApiTimedResult<T>> {
  return executeRequest<T>("PATCH", path, body, { workspaceId });
}

export function apiDelete<T>(path: string, workspaceId?: string): Promise<ApiTimedResult<T>> {
  return executeRequest<T>("DELETE", path, undefined, { workspaceId });
}

export function getConfiguredApiBaseUrl(): string {
  return API_BASE_URL;
}
