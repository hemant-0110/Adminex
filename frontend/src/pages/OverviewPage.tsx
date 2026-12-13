import { useQuery } from "@tanstack/react-query";
import {
  Activity,
  AlertCircle,
  AppWindow,
  Bell,
  CheckCircle2,
  Clock,
  MailWarning,
  RefreshCw,
  ShieldAlert,
  Users,
} from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { Badge } from "../components/ui/Badge";
import { Button } from "../components/ui/Button";
import { Card, CardBody, CardHeader } from "../components/ui/Card";
import { StatePanel } from "../components/ui/StatePanel";
import { useAuth } from "../context/AuthContext";
import { useSystemHealth } from "../hooks/useSystemStatus";
import { resendVerification } from "../services/authService";
import { fetchNotifications } from "../services/incidentService";
import { fetchWorkspaceOverview } from "../services/workspaceService";

export function OverviewPage() {
  const { user, activeWorkspace } = useAuth();
  const healthQuery = useSystemHealth();
  const [resendNotice, setResendNotice] = useState<string | null>(null);
  const [resending, setResending] = useState(false);

  const overviewQuery = useQuery({
    queryKey: ["workspace", activeWorkspace?.id, "overview"],
    queryFn: () => fetchWorkspaceOverview(activeWorkspace!.id),
    enabled: Boolean(activeWorkspace?.id),
  });

  const notificationsQuery = useQuery({
    queryKey: ["workspace", activeWorkspace?.id, "notifications"],
    queryFn: () => fetchNotifications(activeWorkspace!.id),
    enabled: Boolean(activeWorkspace?.id),
  });

  const handleResendVerification = async () => {
    setResending(true);
    setResendNotice(null);
    try {
      const delivery = await resendVerification();
      setResendNotice(
        delivery.mode === "resend"
          ? "Verification email sent. Please check your inbox."
          : "Verification token generated. Check backend console logs for the link (Resend API key is not configured)."
      );
    } catch {
      setResendNotice("Unable to resend verification email right now.");
    } finally {
      setResending(false);
    }
  };

  const overview = overviewQuery.data;
  const health = healthQuery.data?.payload.data;

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-xl font-semibold tracking-tight text-[var(--text-primary)]">
              {activeWorkspace?.name ?? "Workspace"} Overview
            </h1>
            {activeWorkspace ? (
              <Badge variant="accent" className="capitalize">
                {activeWorkspace.type} · {activeWorkspace.role}
              </Badge>
            ) : null}
          </div>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Genuine operational summary for your active Adminex workspace.
          </p>
        </div>

        <Button
          variant="secondary"
          size="sm"
          onClick={() => {
            void overviewQuery.refetch();
            void healthQuery.refetch();
          }}
          disabled={overviewQuery.isFetching}
        >
          <RefreshCw className={`h-3.5 w-3.5 ${overviewQuery.isFetching ? "animate-spin" : ""}`} />
          <span>Refresh</span>
        </Button>
      </div>

      {/* Email Verification Notice */}
      {user && !user.emailVerifiedAt ? (
        <div className="flex flex-col justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 sm:flex-row sm:items-center dark:border-amber-500/30 dark:bg-amber-500/10">
          <div className="flex items-start gap-2.5 text-xs text-amber-800 dark:text-amber-200">
            <MailWarning className="mt-0.5 h-4 w-4 shrink-0" />
            <div>
              <div className="font-semibold">Email verification pending ({user.email})</div>
              <div className="mt-0.5 opacity-90">
                {resendNotice ??
                  "Verify your email address to activate full account recovery and team notifications."}
              </div>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <Link to="/verify-email">
              <Button variant="secondary" size="sm">
                Enter Token
              </Button>
            </Link>
            <Button
              variant="primary"
              size="sm"
              onClick={handleResendVerification}
              disabled={resending}
            >
              {resending ? "Sending..." : "Resend Link"}
            </Button>
          </div>
        </div>
      ) : null}

      {overviewQuery.isError ? (
        <Card>
          <StatePanel
            tone="error"
            icon={AlertCircle}
            title="Unable to Load Workspace Overview"
            description="Could not fetch workspace metrics from the backend API."
            action={
              <Button variant="primary" size="sm" onClick={() => void overviewQuery.refetch()}>
                Retry
              </Button>
            }
          />
        </Card>
      ) : null}

      {/* Core Metric Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card>
          <CardBody>
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[var(--text-secondary)]">
                Registered Applications
              </span>
              <AppWindow className="h-4 w-4 text-[var(--accent-primary)] dark:text-[var(--accent-highlight)]" />
            </div>
            <div className="mt-3 flex items-baseline justify-between">
              <span className="text-2xl font-semibold text-[var(--text-primary)]">
                {overviewQuery.isLoading ? "—" : (overview?.stats.connectedApplicationsCount ?? 0)}
              </span>
              <Badge variant="accent">
                {overview?.stats.archivedApplicationsCount ?? 0} archived
              </Badge>
            </div>
            <p className="mt-2 text-xs text-[var(--text-secondary)]">
              <Link
                to="/applications"
                className="text-[var(--accent-primary)] hover:underline dark:text-[var(--accent-highlight)]"
              >
                Manage applications &amp; credentials
              </Link>
            </p>
          </CardBody>
        </Card>

        <Card>
          <CardBody>
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[var(--text-secondary)]">
                SDK Connectivity
              </span>
              <Activity className="h-4 w-4 text-[var(--accent-primary)] dark:text-[var(--accent-highlight)]" />
            </div>
            <div className="mt-3 flex items-baseline justify-between">
              <span className="text-2xl font-semibold text-[var(--text-primary)]">
                {overviewQuery.isLoading
                  ? "—"
                  : (overview?.stats.sdkConnectedApplicationsCount ?? 0)}
              </span>
              <Badge variant={health?.status === "ok" ? "success" : "warning"}>
                API {health?.status === "ok" ? "Online" : "Checking"}
              </Badge>
            </div>
            <p className="mt-2 text-xs text-[var(--text-secondary)]">
              <Link
                to="/monitoring"
                className="text-[var(--accent-primary)] hover:underline dark:text-[var(--accent-highlight)]"
              >
                View health probes &amp; API metrics
              </Link>
            </p>
          </CardBody>
        </Card>

        <Card>
          <CardBody>
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[var(--text-secondary)]">
                Workspace Members
              </span>
              <Users className="h-4 w-4 text-[var(--accent-primary)] dark:text-[var(--accent-highlight)]" />
            </div>
            <div className="mt-3 flex items-baseline justify-between">
              <span className="text-2xl font-semibold text-[var(--text-primary)]">
                {overviewQuery.isLoading ? "—" : (overview?.stats.memberCount ?? 0)}
              </span>
              <Badge variant="accent">
                {overview?.stats.pendingInvitationsCount ?? 0} pending
              </Badge>
            </div>
            <p className="mt-2 text-xs text-[var(--text-secondary)]">
              <Link
                to="/users"
                className="text-[var(--accent-primary)] hover:underline dark:text-[var(--accent-highlight)]"
              >
                Manage members & invitations
              </Link>
            </p>
          </CardBody>
        </Card>

        <Card>
          <CardBody>
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[var(--text-secondary)]">
                Active Incidents
              </span>
              <ShieldAlert className="h-4 w-4 text-[var(--accent-primary)] dark:text-[var(--accent-highlight)]" />
            </div>
            <div className="mt-3 flex items-baseline justify-between">
              <span className="text-2xl font-semibold text-[var(--text-primary)]">
                {overviewQuery.isLoading ? "—" : (overview?.stats.activeIncidentsCount ?? 0)}
              </span>
              <Badge
                variant={(overview?.stats.activeIncidentsCount ?? 0) > 0 ? "danger" : "success"}
              >
                {(overview?.stats.activeIncidentsCount ?? 0) > 0 ? "Action Needed" : "All Clear"}
              </Badge>
            </div>
            <p className="mt-2 text-xs text-[var(--text-secondary)]">
              <Link
                to="/incidents"
                className="text-[var(--accent-primary)] hover:underline dark:text-[var(--accent-highlight)]"
              >
                Manage incidents &amp; alerts
              </Link>
            </p>
          </CardBody>
        </Card>
      </div>

      {/* Main Two-Column Section: Recent Activity + Role Breakdown & Notifications Empty State */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader
            title="Recent Workspace Activity"
            description="Authentic audit events recorded for workspace membership and configuration."
          />
          {overviewQuery.isLoading ? (
            <CardBody className="space-y-3">
              <div className="h-10 animate-pulse rounded bg-[var(--bg-surface-elevated)]" />
              <div className="h-10 animate-pulse rounded bg-[var(--bg-surface-elevated)]" />
            </CardBody>
          ) : overview && overview.recentActivity.length > 0 ? (
            <div className="divide-y divide-[var(--border-divider)]">
              {overview.recentActivity.map((item) => (
                <div key={item.id} className="flex items-start justify-between gap-4 px-5 py-3.5">
                  <div className="flex min-w-0 items-start gap-3">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-primary)] dark:text-[var(--accent-highlight)]" />
                    <div className="min-w-0">
                      <div className="text-sm text-[var(--text-primary)]">
                        {item.summary}
                      </div>
                      <div className="mt-0.5 text-xs text-[var(--text-secondary)]">
                        Actor: {item.actorName} · <code>{item.action}</code>
                      </div>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1 text-xs text-[var(--text-muted)]">
                    <Clock className="h-3 w-3" />
                    <span>{new Date(item.createdAt).toLocaleString()}</span>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <StatePanel
              icon={Clock}
              title="No Activity Recorded Yet"
              description="Actions like workspace updates and member invitations will appear here."
            />
          )}
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader title="Member Role Breakdown" description="Active server-enforced RBAC roles" />
            <CardBody className="space-y-2.5">
              {(["owner", "admin", "member", "viewer"] as const).map((role) => (
                <div
                  key={role}
                  className="flex items-center justify-between rounded-md border border-[var(--border-divider)] px-3 py-2 text-xs"
                >
                  <span className="font-medium capitalize text-[var(--text-secondary)]">
                    {role}
                  </span>
                  <Badge variant="neutral">
                    {overview?.stats.roleBreakdown[role] ?? 0}
                  </Badge>
                </div>
              ))}
            </CardBody>
          </Card>

          <Card>
            <CardHeader
              title="Recent Notifications"
              description="Workspace alert feed"
              action={
                <Badge
                  variant={
                    (notificationsQuery.data?.unreadCount ??
                      overview?.stats.unreadNotificationsCount ??
                      0) > 0
                      ? "danger"
                      : "neutral"
                  }
                >
                  {notificationsQuery.data?.unreadCount ??
                    overview?.stats.unreadNotificationsCount ??
                    0}{" "}
                  unread
                </Badge>
              }
            />
            {notificationsQuery.isLoading ? (
              <CardBody className="space-y-2.5">
                <div className="h-10 animate-pulse rounded bg-[var(--bg-surface-elevated)]" />
                <div className="h-10 animate-pulse rounded bg-[var(--bg-surface-elevated)]" />
              </CardBody>
            ) : notificationsQuery.data && notificationsQuery.data.notifications.length > 0 ? (
              <div className="divide-y divide-[var(--border-divider)]">
                {notificationsQuery.data.notifications.slice(0, 4).map((note) => (
                  <Link
                    key={note.id}
                    to="/incidents?tab=notifications"
                    className="block px-5 py-3 transition-colors hover:bg-[var(--bg-surface-hover)]"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-xs font-semibold text-[var(--text-primary)]">
                        {note.title}
                      </span>
                      <Badge
                        variant={
                          note.severity === "critical"
                            ? "danger"
                            : note.severity === "warning"
                              ? "warning"
                              : "accent"
                        }
                      >
                        {note.severity}
                      </Badge>
                    </div>
                    <p className="mt-1 line-clamp-2 text-xs text-[var(--text-secondary)]">
                      {note.message}
                    </p>
                  </Link>
                ))}
              </div>
            ) : (
              <StatePanel
                icon={Bell}
                title="No Recent Notifications"
                description="Health alerts, threshold breaches, and incident updates will appear here."
                badge={<Badge variant="neutral">0 unread</Badge>}
              />
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
