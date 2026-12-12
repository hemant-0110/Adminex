import { useQuery } from "@tanstack/react-query";
import { fetchPlatformMeta, fetchSystemHealth } from "../services/systemService";

export function useSystemHealth() {
  return useQuery({
    queryKey: ["system", "health"],
    queryFn: fetchSystemHealth,
    refetchInterval: 30_000,
    retry: 1,
  });
}

export function usePlatformMeta() {
  return useQuery({
    queryKey: ["system", "meta"],
    queryFn: fetchPlatformMeta,
    staleTime: 60_000,
    retry: 1,
  });
}
