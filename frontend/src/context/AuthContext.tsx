import { useQueryClient } from "@tanstack/react-query";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import * as authService from "../services/authService";
import type { AuthContextData, UserProfile, WorkspaceSummary } from "../types/api";

const ACTIVE_WORKSPACE_KEY = "adminex.activeWorkspaceId";

interface AuthContextValue {
  user: UserProfile | null;
  workspaces: WorkspaceSummary[];
  activeWorkspace: WorkspaceSummary | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  setActiveWorkspaceId: (workspaceId: string) => void;
  applyAuthData: (data: AuthContextData) => void;
  refreshAuthContext: () => Promise<void>;
  logout: () => Promise<void>;
  logoutAll: () => Promise<void>;
  hasPermission: (permission: string) => boolean;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

function resolveActiveWorkspaceId(
  workspaces: WorkspaceSummary[],
  preferredId: string | null
): string | null {
  if (workspaces.length === 0) return null;
  if (preferredId && workspaces.some((ws) => ws.id === preferredId)) {
    return preferredId;
  }
  return workspaces[0]?.id ?? null;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [user, setUser] = useState<UserProfile | null>(null);
  const [workspaces, setWorkspaces] = useState<WorkspaceSummary[]>([]);
  const [activeWorkspaceId, setActiveWorkspaceIdState] = useState<string | null>(() => {
    if (typeof window === "undefined") return null;
    return window.localStorage.getItem(ACTIVE_WORKSPACE_KEY);
  });
  const [isLoading, setIsLoading] = useState(true);

  const applyAuthData = useCallback((data: AuthContextData) => {
    setUser(data.user);
    setWorkspaces(data.workspaces);
    setActiveWorkspaceIdState((prev) => {
      const nextId = resolveActiveWorkspaceId(data.workspaces, prev);
      if (nextId) {
        window.localStorage.setItem(ACTIVE_WORKSPACE_KEY, nextId);
      } else {
        window.localStorage.removeItem(ACTIVE_WORKSPACE_KEY);
      }
      return nextId;
    });
  }, []);

  const refreshAuthContext = useCallback(async () => {
    try {
      const data = await authService.fetchCurrentSession();
      applyAuthData(data);
    } catch {
      setUser(null);
      setWorkspaces([]);
    }
  }, [applyAuthData]);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const data = await authService.fetchCurrentSession();
        if (active) {
          applyAuthData(data);
        }
      } catch {
        if (active) {
          setUser(null);
          setWorkspaces([]);
        }
      } finally {
        if (active) {
          setIsLoading(false);
        }
      }
    })();

    return () => {
      active = false;
    };
  }, [applyAuthData]);

  const setActiveWorkspaceId = useCallback(
    (workspaceId: string) => {
      if (workspaces.some((ws) => ws.id === workspaceId)) {
        setActiveWorkspaceIdState(workspaceId);
        window.localStorage.setItem(ACTIVE_WORKSPACE_KEY, workspaceId);
      }
    },
    [workspaces]
  );

  const logout = useCallback(async () => {
    try {
      await authService.logoutAccount();
    } finally {
      setUser(null);
      setWorkspaces([]);
      setActiveWorkspaceIdState(null);
      window.localStorage.removeItem(ACTIVE_WORKSPACE_KEY);
      queryClient.clear();
    }
  }, [queryClient]);

  const logoutAll = useCallback(async () => {
    try {
      await authService.logoutAllSessions();
    } finally {
      setUser(null);
      setWorkspaces([]);
      setActiveWorkspaceIdState(null);
      window.localStorage.removeItem(ACTIVE_WORKSPACE_KEY);
      queryClient.clear();
    }
  }, [queryClient]);

  const activeWorkspace = useMemo(
    () => workspaces.find((ws) => ws.id === activeWorkspaceId) ?? workspaces[0] ?? null,
    [workspaces, activeWorkspaceId]
  );

  const hasPermission = useCallback(
    (permission: string) => {
      if (!activeWorkspace) return false;
      return activeWorkspace.permissions.includes(permission);
    },
    [activeWorkspace]
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        workspaces,
        activeWorkspace,
        isLoading,
        isAuthenticated: Boolean(user),
        setActiveWorkspaceId,
        applyAuthData,
        refreshAuthContext,
        logout,
        logoutAll,
        hasPermission,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return ctx;
}
