import { AlertCircle, CheckCircle2, Loader2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { AuthLayout } from "../../components/auth/AuthLayout";
import { Button } from "../../components/ui/Button";
import { useAuth } from "../../context/AuthContext";
import { ApiClientError } from "../../services/apiClient";
import { acceptWorkspaceInvitation } from "../../services/workspaceService";

export function AcceptInvitePage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { refreshAuthContext, setActiveWorkspaceId, user } = useAuth();

  const [token, setToken] = useState(searchParams.get("token") ?? "");
  const [error, setError] = useState<string | null>(null);
  const [accepted, setAccepted] = useState<{ workspaceName: string; role: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleAccept = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const result = await acceptWorkspaceInvitation(token);
      await refreshAuthContext();
      setActiveWorkspaceId(result.workspaceId);
      setAccepted({ workspaceName: result.workspaceName, role: result.role });
    } catch (err) {
      setError(
        err instanceof ApiClientError ? err.message : "Could not accept invitation."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout
      title="Workspace invitation"
      subtitle={`Signed in as ${user?.email ?? "your account"}.`}
    >
      {accepted ? (
        <div className="space-y-4">
          <div className="flex items-start gap-2.5 rounded-md border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              You joined <strong>{accepted.workspaceName}</strong> as{" "}
              <strong className="capitalize">{accepted.role}</strong>.
            </span>
          </div>
          <Button variant="primary" className="w-full" onClick={() => navigate("/", { replace: true })}>
            Open Workspace
          </Button>
        </div>
      ) : (
        <form onSubmit={handleAccept} className="space-y-4">
          {error ? (
            <div className="flex items-start gap-2 rounded-md border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          ) : null}

          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Invitation token
            </label>
            <input
              type="text"
              required
              value={token}
              onChange={(e) => setToken(e.target.value)}
              placeholder="Paste invitation token"
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-blue-500 focus:outline-none dark:border-[#233a63] dark:bg-[#071124] dark:text-white"
            />
          </div>

          <div className="flex items-center gap-2">
            <Button type="submit" variant="primary" className="flex-1" disabled={submitting}>
              {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              <span>{submitting ? "Joining..." : "Accept Invitation"}</span>
            </Button>
            <Link to="/">
              <Button type="button" variant="secondary">
                Cancel
              </Button>
            </Link>
          </div>
        </form>
      )}
    </AuthLayout>
  );
}
