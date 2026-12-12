import { AlertCircle, CheckCircle2, Loader2 } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { AuthLayout } from "../../components/auth/AuthLayout";
import { Button } from "../../components/ui/Button";
import { useAuth } from "../../context/AuthContext";
import { ApiClientError } from "../../services/apiClient";
import { verifyEmail } from "../../services/authService";

export function VerifyEmailPage() {
  const [searchParams] = useSearchParams();
  const { isAuthenticated, refreshAuthContext } = useAuth();
  const token = searchParams.get("token") ?? "";

  const [status, setStatus] = useState<"idle" | "verifying" | "success" | "error">(
    token ? "verifying" : "idle"
  );
  const [error, setError] = useState<string | null>(null);
  const [manualToken, setManualToken] = useState(token);

  const runVerification = async (rawToken: string) => {
    setStatus("verifying");
    setError(null);
    try {
      await verifyEmail(rawToken);
      if (isAuthenticated) {
        await refreshAuthContext();
      }
      setStatus("success");
    } catch (err) {
      setStatus("error");
      setError(
        err instanceof ApiClientError ? err.message : "Email verification failed."
      );
    }
  };

  useEffect(() => {
    if (token) {
      void runVerification(token);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  return (
    <AuthLayout
      title="Email verification"
      subtitle="Confirm ownership of your Adminex account email address."
    >
      {status === "verifying" ? (
        <div className="flex items-center justify-center gap-2 py-6 text-sm text-slate-600 dark:text-slate-300">
          <Loader2 className="h-4 w-4 animate-spin text-blue-500" />
          <span>Verifying email token...</span>
        </div>
      ) : status === "success" ? (
        <div className="space-y-4">
          <div className="flex items-start gap-2.5 rounded-md border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            <span>Your email address has been verified and your account is active.</span>
          </div>
          <Link to={isAuthenticated ? "/" : "/login"}>
            <Button variant="primary" className="w-full">
              {isAuthenticated ? "Return to Dashboard" : "Sign In"}
            </Button>
          </Link>
        </div>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void runVerification(manualToken);
          }}
          className="space-y-4"
        >
          {error ? (
            <div className="flex items-start gap-2 rounded-md border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          ) : null}

          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Verification token
            </label>
            <input
              type="text"
              required
              value={manualToken}
              onChange={(e) => setManualToken(e.target.value)}
              placeholder="Paste verification token"
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-blue-500 focus:outline-none dark:border-[#233a63] dark:bg-[#071124] dark:text-white"
            />
          </div>

          <Button type="submit" variant="primary" className="w-full">
            Verify Email
          </Button>
        </form>
      )}
    </AuthLayout>
  );
}
