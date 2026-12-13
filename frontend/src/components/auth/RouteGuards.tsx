import { Loader2 } from "lucide-react";
import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";

function FullscreenLoading() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[var(--bg-canvas)] text-[var(--text-secondary)]">
      <div className="flex items-center gap-2.5 text-sm">
        <Loader2 className="h-4 w-4 animate-spin text-[var(--accent-primary)]" />
        <span>Verifying session...</span>
      </div>
    </div>
  );
}

export function RequireAuth() {
  const { isAuthenticated, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return <FullscreenLoading />;
  }

  if (!isAuthenticated) {
    const redirectTo = `${location.pathname}${location.search}`;
    return <Navigate to={`/login?redirect=${encodeURIComponent(redirectTo)}`} replace />;
  }

  return <Outlet />;
}

export function RedirectIfAuthenticated() {
  const { isAuthenticated, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return <FullscreenLoading />;
  }

  if (isAuthenticated) {
    const params = new URLSearchParams(location.search);
    const target = params.get("redirect");
    const safeTarget = target && target.startsWith("/") ? target : "/";
    return <Navigate to={safeTarget} replace />;
  }

  return <Outlet />;
}
