import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  KeyRound,
  Lock,
  MonitorSmartphone,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  X,
} from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { Badge } from "../components/ui/Badge";
import { Button } from "../components/ui/Button";
import { Card, CardBody, CardHeader } from "../components/ui/Card";
import { StatePanel } from "../components/ui/StatePanel";
import { useAuth } from "../context/AuthContext";
import {
  fetchAuditLogs,
  fetchSecurityOverview,
  revokeWorkspaceMemberSession,
} from "../services/securityService";
import type { AuditLogEntry, AuditOutcome, AuditSeverity, WorkspaceRole } from "../types/api";

type SecurityTab = "audit" | "sessions" | "posture";

const OUTCOME_BADGE: Record<AuditOutcome, "success" | "warning" | "danger"> = {
  success: "success",
  failure: "warning",
  blocked: "danger",
};

const SEVERITY_BADGE: Record<AuditSeverity, "accent" | "warning" | "danger"> = {
  info: "accent",
  warning: "warning",
  critical: "danger",
};

export function SecurityAuditPage() {
  const { activeWorkspace, hasPermission } = useAuth();
  const queryClient = useQueryClient();
  const workspaceId = activeWorkspace?.id;
  const canRead = hasPermission("security:read");
  const canManage = hasPermission("security:manage");

  const [activeTab, setActiveTab] = useState<SecurityTab>("audit");
  const [page, setPage] = useState(1);
  const [actionFilter, setActionFilter] = useState("");
  const [resourceFilter, setResourceFilter] = useState("");
  const [outcomeFilter, setOutcomeFilter] = useState<AuditOutcome | "">("");
  const [severityFilter, setSeverityFilter] = useState<AuditSeverity | "">("");
  const [applicationFilter, setApplicationFilter] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [inspectedLog, setInspectedLog] = useState<AuditLogEntry | null>(null);

  const overviewQuery = useQuery({
    queryKey: ["workspace", workspaceId, "security-overview"],
    queryFn: () => fetchSecurityOverview(workspaceId!),
    enabled: Boolean(workspaceId && canRead),
  });

  const auditQuery = useQuery({
    queryKey: [
      "workspace",
      workspaceId,
      "audit-logs",
      page,
      actionFilter,
      resourceFilter,
      outcomeFilter,
      severityFilter,
      applicationFilter,
      searchInput,
    ],
    queryFn: () =>
      fetchAuditLogs(workspaceId!, {
        page,
        limit: 20,
        action: actionFilter || undefined,
        resource: resourceFilter || undefined,
        outcome: outcomeFilter,
        severity: severityFilter,
        applicationId: applicationFilter || undefined,
        search: searchInput.trim() || undefined,
      }),
    enabled: Boolean(workspaceId && canRead),
  });

  const revokeSessionMutation = useMutation({
    mutationFn: (sessionId: string) => revokeWorkspaceMemberSession(workspaceId!, sessionId),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: ["workspace", workspaceId, "security-overview"],
      });
      void queryClient.invalidateQueries({
        queryKey: ["workspace", workspaceId, "audit-logs"],
      });
    },
  });

  if (!workspaceId) {
    return (
      <StatePanel
        icon={ShieldAlert}
        title="No Active Workspace"
        description="Select or create a workspace to inspect security posture and audit logs."
      />
    );
  }

  if (!canRead) {
    return (
      <Card>
        <StatePanel
          icon={Lock}
          title="Administrator Role Required"
          description="Workspace security posture, member login history, and immutable audit trails are restricted to Workspace Owners and Administrators."
          action={
            <Link to="/settings">
              <Button variant="secondary" size="sm">
                Manage Your Personal Sessions
              </Button>
            </Link>
          }
        />
      </Card>
    );
  }

  const overview = overviewQuery.data;
  const logs = auditQuery.data?.logs ?? [];
  const pagination = auditQuery.data?.pagination;
  const facets = auditQuery.data?.facets;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-white">
              Security &amp; Audit Management
            </h1>
            <Badge variant="success">Append-Only Protected</Badge>
          </div>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Immutable administrative audit trails, authentication &amp; suspicious activity
            monitoring, session governance, and credential rotation health.
          </p>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card>
          <CardBody>
            <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
              <span>Audit Events (24h)</span>
              <Activity className="h-4 w-4 text-blue-500" />
            </div>
            <div className="mt-2 flex items-baseline justify-between">
              <span className="text-2xl font-semibold text-slate-900 dark:text-white">
                {overviewQuery.isLoading ? "—" : (overview?.summary.auditEvents24h ?? 0)}
              </span>
              <Badge variant="neutral">
                {overview?.summary.auditEventsTotal ?? 0} total
              </Badge>
            </div>
          </CardBody>
        </Card>

        <Card>
          <CardBody>
            <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
              <span>Blocked / Suspicious (7d)</span>
              <AlertTriangle className="h-4 w-4 text-amber-500" />
            </div>
            <div className="mt-2 flex items-baseline justify-between">
              <span className="text-2xl font-semibold text-slate-900 dark:text-white">
                {overviewQuery.isLoading ? "—" : (overview?.summary.suspiciousEvents7d ?? 0)}
              </span>
              <Badge
                variant={(overview?.summary.blockedOrFailed7d ?? 0) > 0 ? "danger" : "success"}
              >
                {overview?.summary.blockedOrFailed7d ?? 0} denied/failed
              </Badge>
            </div>
          </CardBody>
        </Card>

        <Card>
          <CardBody>
            <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
              <span>Active Member Sessions</span>
              <MonitorSmartphone className="h-4 w-4 text-blue-500" />
            </div>
            <div className="mt-2 flex items-baseline justify-between">
              <span className="text-2xl font-semibold text-slate-900 dark:text-white">
                {overviewQuery.isLoading ? "—" : (overview?.summary.activeSessionsCount ?? 0)}
              </span>
              <Badge variant="accent">
                {overview?.summary.verifiedMembersCount ?? 0}/
                {overview?.summary.totalMembersCount ?? 0} verified
              </Badge>
            </div>
          </CardBody>
        </Card>

        <Card>
          <CardBody>
            <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
              <span>Active App Credentials</span>
              <KeyRound className="h-4 w-4 text-blue-500" />
            </div>
            <div className="mt-2 flex items-baseline justify-between">
              <span className="text-2xl font-semibold text-slate-900 dark:text-white">
                {overviewQuery.isLoading ? "—" : (overview?.summary.activeCredentialsCount ?? 0)}
              </span>
              <Badge
                variant={(overview?.summary.staleCredentialsCount ?? 0) > 0 ? "warning" : "success"}
              >
                {overview?.summary.staleCredentialsCount ?? 0} aged &gt;90d
              </Badge>
            </div>
          </CardBody>
        </Card>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-200 dark:border-[#182949]">
        <button
          type="button"
          onClick={() => setActiveTab("audit")}
          className={`cursor-pointer border-b-2 px-3 py-2 text-xs font-semibold transition-colors ${
            activeTab === "audit"
              ? "border-blue-600 text-blue-600 dark:border-blue-400 dark:text-blue-400"
              : "border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
          }`}
        >
          Immutable Audit Trail ({pagination?.total ?? 0})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("sessions")}
          className={`cursor-pointer border-b-2 px-3 py-2 text-xs font-semibold transition-colors ${
            activeTab === "sessions"
              ? "border-blue-600 text-blue-600 dark:border-blue-400 dark:text-blue-400"
              : "border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
          }`}
        >
          Sessions &amp; Login History ({overview?.activeSessions.length ?? 0} active)
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("posture")}
          className={`cursor-pointer border-b-2 px-3 py-2 text-xs font-semibold transition-colors ${
            activeTab === "posture"
              ? "border-blue-600 text-blue-600 dark:border-blue-400 dark:text-blue-400"
              : "border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
          }`}
        >
          Credentials &amp; Posture
        </button>
      </div>

      {activeTab === "audit" ? (
        <div className="space-y-4">
          {/* Filters */}
          <Card>
            <CardBody className="flex flex-wrap items-center gap-2.5">
              <div className="relative min-w-[200px] flex-1">
                <Search className="pointer-events-none absolute top-2.5 left-2.5 h-3.5 w-3.5 text-slate-400" />
                <input
                  type="text"
                  value={searchInput}
                  onChange={(e) => {
                    setSearchInput(e.target.value);
                    setPage(1);
                  }}
                  placeholder="Search actor, email, action, summary..."
                  className="h-8 w-full rounded-md border border-slate-200 bg-white pr-3 pl-8 text-xs text-slate-800 dark:border-[#233a63] dark:bg-[#071124] dark:text-slate-200"
                />
              </div>

              <select
                value={actionFilter}
                onChange={(e) => {
                  setActionFilter(e.target.value);
                  setPage(1);
                }}
                aria-label="Filter by action"
                className="h-8 rounded-md border border-slate-200 bg-white px-2 text-xs text-slate-700 dark:border-[#233a63] dark:bg-[#071124] dark:text-slate-200"
              >
                <option value="">All Actions</option>
                {(facets?.actions ?? []).map((act) => (
                  <option key={act} value={act}>
                    {act}
                  </option>
                ))}
              </select>

              <select
                value={resourceFilter}
                onChange={(e) => {
                  setResourceFilter(e.target.value);
                  setPage(1);
                }}
                aria-label="Filter by resource"
                className="h-8 rounded-md border border-slate-200 bg-white px-2 text-xs text-slate-700 dark:border-[#233a63] dark:bg-[#071124] dark:text-slate-200"
              >
                <option value="">All Resources</option>
                {(facets?.resources ?? []).map((res) => (
                  <option key={res} value={res}>
                    {res}
                  </option>
                ))}
              </select>

              <select
                value={outcomeFilter}
                onChange={(e) => {
                  setOutcomeFilter(e.target.value as AuditOutcome | "");
                  setPage(1);
                }}
                aria-label="Filter by outcome"
                className="h-8 rounded-md border border-slate-200 bg-white px-2 text-xs text-slate-700 dark:border-[#233a63] dark:bg-[#071124] dark:text-slate-200"
              >
                <option value="">All Outcomes</option>
                <option value="success">Success</option>
                <option value="failure">Failure</option>
                <option value="blocked">Blocked</option>
              </select>

              <select
                value={severityFilter}
                onChange={(e) => {
                  setSeverityFilter(e.target.value as AuditSeverity | "");
                  setPage(1);
                }}
                aria-label="Filter by severity"
                className="h-8 rounded-md border border-slate-200 bg-white px-2 text-xs text-slate-700 dark:border-[#233a63] dark:bg-[#071124] dark:text-slate-200"
              >
                <option value="">All Severities</option>
                <option value="info">Info</option>
                <option value="warning">Warning</option>
                <option value="critical">Critical</option>
              </select>

              <select
                value={applicationFilter}
                onChange={(e) => {
                  setApplicationFilter(e.target.value);
                  setPage(1);
                }}
                aria-label="Filter by application"
                className="h-8 rounded-md border border-slate-200 bg-white px-2 text-xs text-slate-700 dark:border-[#233a63] dark:bg-[#071124] dark:text-slate-200"
              >
                <option value="">All Applications</option>
                {(facets?.applications ?? []).map((app) => (
                  <option key={app.id} value={app.id}>
                    {app.name}
                  </option>
                ))}
              </select>
            </CardBody>
          </Card>

          <Card>
            <CardHeader
              title="Workspace Audit Ledger"
              description="Tamper-protected log of logins, RBAC changes, credential rotations, access denials, and administrative actions"
            />
            {auditQuery.isLoading ? (
              <CardBody className="space-y-2.5">
                <div className="h-10 animate-pulse rounded bg-slate-100 dark:bg-[#10203d]" />
                <div className="h-10 animate-pulse rounded bg-slate-100 dark:bg-[#10203d]" />
              </CardBody>
            ) : logs.length === 0 ? (
              <StatePanel
                icon={ShieldCheck}
                title="No Audit Records Found"
                description="Administrative actions, logins, and RBAC events matching your filters will appear here."
              />
            ) : (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500 uppercase dark:border-[#182949] dark:bg-[#071124] dark:text-slate-400">
                      <tr>
                        <th className="px-4 py-2.5">Timestamp</th>
                        <th className="px-4 py-2.5">Actor</th>
                        <th className="px-4 py-2.5">Action &amp; Summary</th>
                        <th className="px-4 py-2.5">Resource</th>
                        <th className="px-4 py-2.5">Outcome</th>
                        <th className="px-4 py-2.5">Origin IP</th>
                        <th className="px-4 py-2.5 text-right">Inspect</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-[#182949]">
                      {logs.map((entry) => (
                        <tr
                          key={entry.id}
                          className="hover:bg-slate-50/80 dark:hover:bg-[#0f1d38]/60"
                        >
                          <td className="px-4 py-3 whitespace-nowrap text-slate-500 dark:text-slate-400">
                            {new Date(entry.createdAt).toLocaleString()}
                          </td>
                          <td className="px-4 py-3">
                            <div className="font-medium text-slate-900 dark:text-slate-100">
                              {entry.actorName}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400">
                              {entry.actorEmail}
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <code className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-800 dark:bg-[#10203d] dark:text-blue-300">
                                {entry.action}
                              </code>
                              <Badge variant={SEVERITY_BADGE[entry.severity]}>
                                {entry.severity}
                              </Badge>
                            </div>
                            <div className="mt-1 text-slate-700 dark:text-slate-300">
                              {entry.summary}
                            </div>
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <div className="text-slate-700 dark:text-slate-200">
                              {entry.resource}
                            </div>
                            {entry.applicationName ? (
                              <div className="text-[11px] text-blue-600 dark:text-blue-400">
                                {entry.applicationName}
                              </div>
                            ) : null}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <Badge variant={OUTCOME_BADGE[entry.outcome]}>{entry.outcome}</Badge>
                          </td>
                          <td className="px-4 py-3 font-mono text-[11px] whitespace-nowrap text-slate-500 dark:text-slate-400">
                            {entry.requestContext.ipAddress}
                          </td>
                          <td className="px-4 py-3 text-right whitespace-nowrap">
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => setInspectedLog(entry)}
                            >
                              Details
                            </Button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {pagination && pagination.totalPages > 1 ? (
                  <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3 text-xs text-slate-500 dark:border-[#182949] dark:text-slate-400">
                    <span>
                      Page {pagination.page} of {pagination.totalPages} ({pagination.total} records)
                    </span>
                    <div className="flex items-center gap-2">
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={pagination.page <= 1}
                        onClick={() => setPage((p) => Math.max(1, p - 1))}
                      >
                        Previous
                      </Button>
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={pagination.page >= pagination.totalPages}
                        onClick={() => setPage((p) => p + 1)}
                      >
                        Next
                      </Button>
                    </div>
                  </div>
                ) : null}
              </>
            )}
          </Card>
        </div>
      ) : activeTab === "sessions" ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* Active Sessions */}
          <Card>
            <CardHeader
              title="Active Member Sessions"
              description="Revoke active refresh sessions immediately for compromised or stale devices"
            />
            <div className="divide-y divide-slate-100 dark:divide-[#182949]">
              {overview && overview.activeSessions.length > 0 ? (
                overview.activeSessions.map((sess) => (
                  <div
                    key={sess.id}
                    className="flex items-start justify-between gap-3 px-5 py-3.5 text-xs"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-slate-900 dark:text-slate-100">
                          {sess.userName}
                        </span>
                        <Badge variant="neutral" className="capitalize">
                          {sess.role}
                        </Badge>
                        {sess.isCurrentSession ? (
                          <Badge variant="success">Current Session</Badge>
                        ) : null}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {sess.userEmail} · IP: <code>{sess.ipAddress}</code>
                      </div>
                      <div className="truncate text-[11px] text-slate-400">{sess.userAgent}</div>
                      <div className="text-[10px] text-slate-400">
                        Last active: {new Date(sess.lastUsedAt).toLocaleString()}
                      </div>
                    </div>

                    {canManage && !sess.isCurrentSession ? (
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={revokeSessionMutation.isPending}
                        onClick={() => revokeSessionMutation.mutate(sess.id)}
                      >
                        <Trash2 className="h-3.5 w-3.5 text-rose-500" />
                        Revoke
                      </Button>
                    ) : null}
                  </div>
                ))
              ) : (
                <StatePanel
                  icon={MonitorSmartphone}
                  title="No Active Sessions"
                  description="Active workspace member sessions will appear here."
                />
              )}
            </div>
          </Card>

          {/* Login & Suspicious Activity History */}
          <Card>
            <CardHeader
              title="Authentication &amp; Suspicious Activity"
              description="Recent sign-ins, failed password attempts, and anomaly flags across workspace members"
            />
            <div className="divide-y divide-slate-100 dark:divide-[#182949]">
              {overview && overview.loginHistory.length > 0 ? (
                overview.loginHistory.map((ev) => (
                  <div key={ev.id} className="space-y-1 px-5 py-3 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-slate-900 dark:text-slate-100">
                        {ev.email}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <Badge
                          variant={
                            ev.outcome === "success"
                              ? "success"
                              : ev.outcome === "failed"
                                ? "warning"
                                : "danger"
                          }
                        >
                          {ev.outcome}
                        </Badge>
                        {ev.isSuspicious ? <Badge variant="danger">Suspicious</Badge> : null}
                      </div>
                    </div>
                    {ev.suspiciousReason ? (
                      <div className="text-[11px] font-medium text-rose-600 dark:text-rose-400">
                        {ev.suspiciousReason}
                      </div>
                    ) : null}
                    {ev.failureReason ? (
                      <div className="text-[11px] text-amber-600 dark:text-amber-400">
                        Reason: {ev.failureReason}
                      </div>
                    ) : null}
                    <div className="flex items-center justify-between text-[11px] text-slate-400">
                      <span>IP: {ev.ipAddress}</span>
                      <span>{new Date(ev.createdAt).toLocaleString()}</span>
                    </div>
                  </div>
                ))
              ) : (
                <StatePanel
                  icon={ShieldCheck}
                  title="No Login Events Recorded"
                  description="Sign-in attempts for workspace members will appear here."
                />
              )}
            </div>
          </Card>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          {/* Application Credential Inventory */}
          <Card className="lg:col-span-2">
            <CardHeader
              title="Application API Key Inventory"
              description="Rotate or revoke environment credentials from each application detail view (secrets remain hashed)"
            />
            {overview && overview.credentials.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500 uppercase dark:border-[#182949] dark:bg-[#071124] dark:text-slate-400">
                    <tr>
                      <th className="px-4 py-2.5">Application</th>
                      <th className="px-4 py-2.5">Env</th>
                      <th className="px-4 py-2.5">Masked Key</th>
                      <th className="px-4 py-2.5">Age</th>
                      <th className="px-4 py-2.5">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-[#182949]">
                    {overview.credentials.map((cred) => (
                      <tr key={cred.id}>
                        <td className="px-4 py-2.5 font-medium text-slate-900 dark:text-slate-100">
                          <Link
                            to={`/applications/${cred.applicationId}`}
                            className="text-blue-600 hover:underline dark:text-blue-400"
                          >
                            {cred.applicationName}
                          </Link>
                          <div className="text-[11px] font-normal text-slate-500">
                            {cred.label}
                          </div>
                        </td>
                        <td className="px-4 py-2.5 capitalize">{cred.environment}</td>
                        <td className="px-4 py-2.5 font-mono text-[11px]">{cred.maskedSecret}</td>
                        <td className="px-4 py-2.5">
                          {cred.ageDays}d{" "}
                          {cred.status === "active" && cred.ageDays >= 90 ? (
                            <Badge variant="warning">Rotate</Badge>
                          ) : null}
                        </td>
                        <td className="px-4 py-2.5">
                          <Badge variant={cred.status === "active" ? "success" : "neutral"}>
                            {cred.status}
                          </Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <StatePanel
                icon={KeyRound}
                title="No Application Credentials"
                description="Register an application to generate scoped API keys."
              />
            )}
          </Card>

          {/* Security Posture & RBAC */}
          <div className="space-y-6">
            <Card>
              <CardHeader
                title="Platform Security Posture"
                description="Runtime safeguards verified on API server"
              />
              <CardBody className="space-y-2.5 text-xs">
                {overview
                  ? (
                      [
                        ["HTTP-Only Auth Cookies", overview.posture.httpOnlyCookies],
                        ["API & Auth Rate Limiting", overview.posture.rateLimitingEnabled],
                        ["Helmet Security Headers", overview.posture.helmetHeadersEnabled],
                        ["Server-Enforced RBAC", overview.posture.rbacEnforced],
                        ["Append-Only Audit Trail", overview.posture.immutableAuditLogs],
                        ["Production TLS Cookie Flag", overview.posture.tlsCookieSecure],
                      ] as const
                    ).map(([label, enabled]) => (
                      <div
                        key={label}
                        className="flex items-center justify-between rounded-md border border-slate-100 px-3 py-2 dark:border-[#182949]"
                      >
                        <span className="text-slate-700 dark:text-slate-200">{label}</span>
                        <Badge variant={enabled ? "success" : "warning"}>
                          {enabled ? "Active" : "Dev Mode"}
                        </Badge>
                      </div>
                    ))
                  : null}
              </CardBody>
            </Card>

            <Card>
              <CardHeader
                title="RBAC Role Capabilities"
                description="Permission counts enforced per workspace role"
              />
              <CardBody className="space-y-2 text-xs">
                {overview
                  ? (["owner", "admin", "member", "viewer"] as WorkspaceRole[]).map((role) => (
                      <div
                        key={role}
                        className="flex items-center justify-between rounded-md border border-slate-100 px-3 py-2 dark:border-[#182949]"
                      >
                        <span className="font-semibold capitalize text-slate-800 dark:text-slate-200">
                          {role}
                        </span>
                        <Badge variant="neutral">
                          {overview.rbacMatrix[role]?.length ?? 0} permissions
                        </Badge>
                      </div>
                    ))
                  : null}
              </CardBody>
            </Card>
          </div>
        </div>
      )}

      {/* Audit Metadata Inspection Modal */}
      {inspectedLog ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-lg border border-slate-200 bg-white p-5 shadow-xl dark:border-[#233a63] dark:bg-[#0b162c]">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-[#182949]">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-blue-500" />
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Audit Event Context
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setInspectedLog(null)}
                className="cursor-pointer rounded p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-[#10203d]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3 text-xs">
              <div>
                <span className="font-semibold text-slate-500">Action:</span>{" "}
                <code>{inspectedLog.action}</code>
              </div>
              <div>
                <span className="font-semibold text-slate-500">Actor:</span>{" "}
                {inspectedLog.actorName} ({inspectedLog.actorEmail})
              </div>
              <div>
                <span className="font-semibold text-slate-500">Resource:</span>{" "}
                {inspectedLog.resource}
                {inspectedLog.resourceId ? ` (${inspectedLog.resourceId})` : ""}
              </div>
              <div>
                <span className="font-semibold text-slate-500">Request Context:</span>
                <div className="mt-1 rounded border border-slate-100 bg-slate-50 p-2 font-mono text-[11px] dark:border-[#182949] dark:bg-[#071124]">
                  <div>IP: {inspectedLog.requestContext.ipAddress}</div>
                  <div>Request ID: {inspectedLog.requestContext.requestId ?? "n/a"}</div>
                  <div className="truncate">UA: {inspectedLog.requestContext.userAgent}</div>
                </div>
              </div>
              <div>
                <span className="font-semibold text-slate-500">Scrubbed Metadata:</span>
                <pre className="mt-1 max-h-48 overflow-auto rounded border border-slate-100 bg-slate-50 p-2 font-mono text-[11px] dark:border-[#182949] dark:bg-[#071124]">
                  {JSON.stringify(inspectedLog.metadata, null, 2)}
                </pre>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
