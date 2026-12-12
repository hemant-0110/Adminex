import type { PlatformMetaData, SystemHealthData } from "../types/api";
import { apiGet, type ApiTimedResult } from "./apiClient";

export function fetchSystemHealth(): Promise<ApiTimedResult<SystemHealthData>> {
  return apiGet<SystemHealthData>("/health");
}

export function fetchPlatformMeta(): Promise<ApiTimedResult<PlatformMetaData>> {
  return apiGet<PlatformMetaData>("/meta");
}
