import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Activity,
  AlertTriangle,
  Bell,
  Clock,
  Play,
  Plus,
  RefreshCw,
  ShieldAlert,
  Trash2,
  X,
} from "lucide-react";
import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Badge } from "../components/ui/Badge";
import { Button } from "../components/ui/Button";
import { Card, CardBody, CardHeader } from "../components/ui/Card";
import { StatePanel } from "../components/ui/StatePanel";
import { useAuth } from "../context/AuthContext";
import { ApiClientError } from "../services/apiClient";
import {
  createAlertRule,
  deleteAlertRule,
  fetchMonitoringOverview,
  runHealthProbeNow,
  toggleAlertRule,
  updateErrorResolutionStatus,
} from "../services/monitoringService";
import type {
  AlertRuleMetric,
  EnvironmentName,
  ErrorResolutionStatus,
  MonitoringTimeRange,
} from "../types/api";

const METRIC_LABELS: Record<AlertRuleMetric, string> = {
  downtime: "Consecutive Failures (count)",
  error_rate: "5xx Error Rate (%)",
  high_latency: "Latency Threshold (ms)",
  traffic_spike: "Requests per Window",
};

export function MonitoringPage() {
  const { activeWorkspace, hasPermission } = useAuth();
  const queryClient = useQueryClient();
  const workspaceId = activeWorkspace?.id;
  const canManage = hasPermission("monitoring:manage");

  const [selectedAppId, setSelectedAppId] = useState<string>("");
  const [selectedEnv, setSelectedEnv] = useState<EnvironmentName | "">("");
  const [range, setRange] = useState<MonitoringTimeRange>("24h");
  const [expandedErrorId, setExpandedErrorId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(
    null
  );

  // Alert creation modal state
  const [alertModalOpen, setAlertModalOpen] = useState(false);
  const [ruleName, setRuleName] = useState("");
  const [ruleMetric, setRuleMetric] = useState<AlertRuleMetric>("downtime");
  const [ruleThreshold, setRuleThreshold] = useState(2);
  const [ruleEnv, setRuleEnv] = useState<EnvironmentName | "all">("all");
  const [ruleAppId, setRuleAppId] = useState("");

  const monitoringQuery = useQuery({
    queryKey: ["workspace", workspaceId, "monitoring", selectedAppId, selectedEnv, range],
    queryFn: () =>
      fetchMonitoringOverview(workspaceId!, {
        applicationId: selectedAppId || undefined,
        environment: selectedEnv || undefined,
        range,
      }),
    enabled: Boolean(workspaceId),
    refetchInterval: 20_000,
  });

  const invalidateMonitoring = async () => {
    await queryClient.invalidateQueries({ queryKey: ["workspace", workspaceId, "monitoring"] });
  };

  const probeMutation = useMutation({
    mutationFn: (environmentId: string) => runHealthProbeNow(workspaceId!, environmentId),
    onSuccess: async () => {
      setFeedback({ type: "success", text: "Health probe completed." });
      await invalidateMonitoring();
    },
    onError: (err) => {
      setFeedback({
        type: "error",
        text: err instanceof ApiClientError ? err.message : "Health probe failed.",
      });
    },
  });

  const errorStatusMutation = useMutation({
    mutationFn: ({
      errorId,
      status,
    }: {
      errorId: string;
      status: ErrorResolutionStatus;
    }) => updateErrorResolutionStatus(workspaceId!, errorId, status),
    onSuccess: async () => {
      await invalidateMonitoring();
    },
  });

  const createAlertMutation = useMutation({
    mutationFn: () =>
      createAlertRule(workspaceId!, {
        name: ruleName,
        metric: ruleMetric,
        threshold: ruleThreshold,
        environment: ruleEnv,
        applicationId: ruleAppId || null,
      }),
    onSuccess: async () => {
      setAlertModalOpen(false);
      setRuleName("");
      setFeedback({ type: "success", text: "Alert rule created." });
      await invalidateMonitoring();
    },
    onError: (err) => {
      setFeedback({
        type: "error",
        text: err instanceof ApiClientError ? err.message : "Could not create alert rule.",
      });
    },
  });

  const toggleAlertMutation = useMutation({
    mutationFn: ({ ruleId, enabled }: { ruleId: string; enabled: boolean }) =>
      toggleAlertRule(workspaceId!, ruleId, enabled),
    onSuccess: async () => {
      await invalidateMonitoring();
    },
  });

  const deleteAlertMutation = useMutation({
    mutationFn: (ruleId: string) => deleteAlertRule(workspaceId!, ruleId),
    onSuccess: async () => {
      await invalidateMonitoring();
    },
  });

  const data = monitoringQuery.data;

  const handleCreateAlert = (e: FormEvent) => {
    e.preventDefault();
    createAlertMutation.mutate();
  };

  return (
    <div className="space-y-6">
      {/* Header + Filters */}
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-white">
              Monitoring &amp; Observability
            </h1>
            <Badge variant="accent">Phase 4 · Live Telemetry</Badge>
          </div>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Real-time health probes, API latency percentiles, grouped errors, and threshold alerts.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter by application"
            value={selectedAppId}
            onChange={(e) => setSelectedAppId(e.target.value)}
            className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 dark:border-[#233a63] dark:bg-[#0b162c] dark:text-slate-200"
          >
            <option value="">All Applications</option>
            {(data?.applications ?? []).map((app) => (
              <option key={app.id} value={app.id}>
                {app.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by environment"
            value={selectedEnv}
            onChange={(e) => setSelectedEnv(e.target.value as EnvironmentName | "")}
            className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 dark:border-[#233a63] dark:bg-[#0b162c] dark:text-slate-200"
          >
            <option value="">All Environments</option>
            <option value="production">Production</option>
            <option value="staging">Staging</option>
            <option value="development">Development</option>
          </select>

          <div className="flex items-center rounded-md border border-slate-200 bg-white p-0.5 dark:border-[#233a63] dark:bg-[#0b162c]">
            {(["1h", "24h", "7d"] as const).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRange(r)}
                className={`cursor-pointer rounded px-2.5 py-1 text-xs font-medium ${
                  range === r
                    ? "bg-[#2563eb] text-white"
                    : "text-slate-600 dark:text-slate-400"
                }`}
              >
                {r}
              </button>
            ))}
          </div>

          <Button
            variant="secondary"
            size="sm"
            onClick={() => void monitoringQuery.refetch()}
            disabled={monitoringQuery.isFetching}
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${monitoringQuery.isFetching ? "animate-spin" : ""}`}
            />
            <span>Refresh</span>
          </Button>
        </div>
      </div>

      {feedback ? (
        <div
          className={`flex items-center justify-between rounded-md border px-3.5 py-2.5 text-xs ${
            feedback.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300"
              : "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300"
          }`}
        >
          <span>{feedback.text}</span>
          <button type="button" onClick={() => setFeedback(null)} className="cursor-pointer">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ) : null}

      {/* Top KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card>
          <CardBody>
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Uptime ({range})
              </span>
              <Activity className="h-4 w-4 text-blue-500" />
            </div>
            <div className="mt-2.5 flex items-baseline justify-between">
              <span className="text-2xl font-semibold text-slate-900 dark:text-white">
                {data?.summary.uptimePct !== null && data?.summary.uptimePct !== undefined
                  ? `${data.summary.uptimePct}%`
                  : "—"}
              </span>
              <Badge variant="neutral">{data?.summary.totalHealthChecks ?? 0} checks</Badge>
            </div>
            <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
              {data?.summary.totalHealthChecks
                ? "Derived from active probes & SDK heartbeats."
                : "No health checks recorded in this window."}
            </p>
          </CardBody>
        </Card>

        <Card>
          <CardBody>
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                API Volume &amp; 5xx Rate
              </span>
              <Clock className="h-4 w-4 text-blue-500" />
            </div>
            <div className="mt-2.5 flex items-baseline justify-between">
              <span className="text-2xl font-semibold text-slate-900 dark:text-white">
                {data?.summary.totalRequests ?? 0}
              </span>
              <Badge
                variant={(data?.summary.errorRatePct ?? 0) > 5 ? "danger" : "neutral"}
              >
                {data?.summary.errorRatePct ?? 0}% 5xx
              </Badge>
            </div>
            <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
              {data?.summary.errorRequests5xx ?? 0} server errors ·{" "}
              {data?.summary.clientErrorRequests4xx ?? 0} 4xx responses
            </p>
          </CardBody>
        </Card>

        <Card>
          <CardBody>
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Latency (Avg / P95)
              </span>
              <Activity className="h-4 w-4 text-blue-500" />
            </div>
            <div className="mt-2.5 flex items-baseline justify-between">
              <span className="text-2xl font-semibold text-slate-900 dark:text-white">
                {data?.summary.avgLatencyMs !== null && data?.summary.avgLatencyMs !== undefined
                  ? `${data.summary.avgLatencyMs} ms`
                  : "—"}
              </span>
              <Badge variant="accent">
                P95:{" "}
                {data?.summary.p95LatencyMs !== null && data?.summary.p95LatencyMs !== undefined
                  ? `${data.summary.p95LatencyMs}ms`
                  : "—"}
              </Badge>
            </div>
            <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
              {data?.summary.p99LatencyMs !== null && data?.summary.p99LatencyMs !== undefined
                ? `P99: ${data.summary.p99LatencyMs}ms · `
                : ""}
              Slow (&gt;500ms): {data?.summary.slowRequestsCount ?? 0}
            </p>
          </CardBody>
        </Card>

        <Card>
          <CardBody>
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Open Errors &amp; Alerts
              </span>
              <ShieldAlert className="h-4 w-4 text-blue-500" />
            </div>
            <div className="mt-2.5 flex items-baseline justify-between">
              <span className="text-2xl font-semibold text-slate-900 dark:text-white">
                {data?.summary.openErrorGroupsCount ?? 0}
              </span>
              <Badge
                variant={(data?.summary.recentAlertTriggersCount ?? 0) > 0 ? "warning" : "neutral"}
              >
                {data?.summary.activeAlertRulesCount ?? 0} rules
              </Badge>
            </div>
            <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
              {data?.summary.recentAlertTriggersCount ?? 0} alert trigger event(s) logged
            </p>
          </CardBody>
        </Card>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader
            title="Request Volume & Server Errors"
            description={`Real collected API metrics over the last ${range}`}
          />
          <CardBody>
            {!data || data.summary.totalRequests === 0 ? (
              <StatePanel
                icon={Activity}
                title="No Request Traffic Yet"
                description="Send API metrics via @adminex/sdk to render real request throughput and error rate trends."
              />
            ) : (
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={data.timeSeries}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" opacity={0.35} />
                    <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#94a3b8" }} />
                    <YAxis tick={{ fontSize: 11, fill: "#94a3b8" }} allowDecimals={false} />
                    <Tooltip />
                    <Area
                      type="monotone"
                      dataKey="requests"
                      name="Requests"
                      stroke="#3b82f6"
                      fill="#3b82f6"
                      fillOpacity={0.2}
                    />
                    <Area
                      type="monotone"
                      dataKey="errors"
                      name="5xx Errors"
                      stroke="#ef4444"
                      fill="#ef4444"
                      fillOpacity={0.25}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            title="Response Time Trend (ms)"
            description="Average and P95 latency computed from recorded requests"
          />
          <CardBody>
            {!data || data.summary.totalRequests === 0 ? (
              <StatePanel
                icon={Clock}
                title="No Latency Data Yet"
                description="Latency trends appear automatically once your connected applications emit request metrics."
              />
            ) : (
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={data.timeSeries}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" opacity={0.35} />
                    <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#94a3b8" }} />
                    <YAxis tick={{ fontSize: 11, fill: "#94a3b8" }} unit="ms" />
                    <Tooltip />
                    <Line
                      type="monotone"
                      dataKey="avgLatencyMs"
                      name="Avg (ms)"
                      stroke="#3b82f6"
                      strokeWidth={2}
                      dot={false}
                    />
                    <Line
                      type="monotone"
                      dataKey="p95LatencyMs"
                      name="P95 (ms)"
                      stroke="#f59e0b"
                      strokeWidth={2}
                      dot={false}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardBody>
        </Card>
      </div>

      {/* Health Probes Table */}
      <Card>
        <CardHeader
          title="Environment Health & Active Probes"
          description="Configure Health Check URLs inside each application's environment settings."
        />
        {(data?.environmentsHealth ?? []).length === 0 ? (
          <StatePanel
            icon={Activity}
            title="No Application Environments Found"
            description="Register an application to monitor its development, staging, and production environments."
            action={
              <Link to="/applications">
                <Button variant="primary" size="sm">
                  Go to Applications
                </Button>
              </Link>
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-100 bg-slate-50 text-[11px] font-semibold tracking-wider text-slate-500 uppercase dark:border-[#182949] dark:bg-[#081226] dark:text-slate-400">
                <tr>
                  <th className="px-5 py-3">Application</th>
                  <th className="px-5 py-3">Environment</th>
                  <th className="px-5 py-3">Probe URL</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3">Failures</th>
                  <th className="px-5 py-3">Last Check</th>
                  <th className="px-5 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-[#182949]">
                {data!.environmentsHealth.map((env) => (
                  <tr key={env.environmentId}>
                    <td className="px-5 py-3 font-medium text-slate-900 dark:text-white">
                      <Link
                        to={`/applications/${env.applicationId}`}
                        className="hover:text-blue-600 dark:hover:text-blue-400"
                      >
                        {env.applicationName}
                      </Link>
                    </td>
                    <td className="px-5 py-3 capitalize">{env.environment}</td>
                    <td className="px-5 py-3 text-slate-500 dark:text-slate-400">
                      {env.healthCheckUrl ? (
                        <code>{env.healthCheckUrl}</code>
                      ) : (
                        <span className="italic">Not configured</span>
                      )}
                    </td>
                    <td className="px-5 py-3">
                      <Badge
                        variant={
                          env.healthStatus === "healthy"
                            ? "success"
                            : env.healthStatus === "unhealthy"
                              ? "danger"
                              : env.healthStatus === "degraded"
                                ? "warning"
                                : "neutral"
                        }
                      >
                        {env.healthStatus}
                      </Badge>
                    </td>
                    <td className="px-5 py-3">{env.consecutiveFailures}</td>
                    <td className="px-5 py-3 text-slate-500 dark:text-slate-400">
                      {env.lastCheckedAt
                        ? `${new Date(env.lastCheckedAt).toLocaleTimeString()} (${env.lastLatencyMs ?? 0}ms)`
                        : "Never"}
                    </td>
                    <td className="px-5 py-3 text-right">
                      {canManage && env.healthCheckUrl ? (
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => probeMutation.mutate(env.environmentId)}
                          disabled={probeMutation.isPending}
                        >
                          <Play className="h-3 w-3" />
                          <span>Probe Now</span>
                        </Button>
                      ) : (
                        <span className="text-[11px] text-slate-400">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Endpoint Performance + Error Triage */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="Endpoint Activity" description="Top endpoints by request count" />
          {(data?.endpoints ?? []).length === 0 ? (
            <StatePanel
              icon={Clock}
              title="No Endpoint Metrics"
              description="Endpoint throughput and latency breakdowns populate when API metrics arrive."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-100 text-[11px] text-slate-500 uppercase dark:border-[#182949]">
                  <tr>
                    <th className="px-4 py-2.5">Endpoint</th>
                    <th className="px-4 py-2.5">Reqs</th>
                    <th className="px-4 py-2.5">5xx %</th>
                    <th className="px-4 py-2.5">Avg / P95</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-[#182949]">
                  {data!.endpoints.map((ep) => (
                    <tr key={`${ep.method}-${ep.endpoint}`}>
                      <td className="px-4 py-2.5">
                        <span className="mr-1.5 font-semibold text-blue-500">{ep.method}</span>
                        <code>{ep.endpoint}</code>
                      </td>
                      <td className="px-4 py-2.5">{ep.requests}</td>
                      <td className="px-4 py-2.5">{ep.errorRatePct}%</td>
                      <td className="px-4 py-2.5">
                        {ep.avgLatencyMs}ms / {ep.p95LatencyMs}ms
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <Card>
          <CardHeader title="Grouped Error Tracking" description="Deduplicated error groups" />
          {(data?.errors ?? []).length === 0 ? (
            <StatePanel
              icon={AlertTriangle}
              title="No Errors Captured"
              description="Grouped exceptions and occurrence counts appear here when captured via SDK."
            />
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-[#182949]">
              {data!.errors.map((err) => {
                const expanded = expandedErrorId === err.id;
                return (
                  <div key={err.id} className="px-5 py-3 text-xs">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge
                            variant={
                              err.severity === "critical" || err.severity === "high"
                                ? "danger"
                                : "warning"
                            }
                          >
                            {err.severity}
                          </Badge>
                          <Badge variant={err.resolutionStatus === "resolved" ? "success" : "neutral"}>
                            {err.resolutionStatus}
                          </Badge>
                          <span className="font-semibold text-slate-900 dark:text-white">
                            {err.message}
                          </span>
                        </div>
                        <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                          {err.applicationName} ({err.environment}) · {err.occurrenceCount}x · Last
                          seen {new Date(err.lastSeenAt).toLocaleString()}
                        </div>
                      </div>

                      {canManage ? (
                        <select
                          aria-label={`Resolution status for ${err.message}`}
                          value={err.resolutionStatus}
                          onChange={(e) =>
                            errorStatusMutation.mutate({
                              errorId: err.id,
                              status: e.target.value as ErrorResolutionStatus,
                            })
                          }
                          className="rounded border border-slate-200 bg-white px-2 py-1 text-[11px] dark:border-[#233a63] dark:bg-[#071124] dark:text-slate-200"
                        >
                          <option value="open">Open</option>
                          <option value="acknowledged">Acknowledged</option>
                          <option value="resolved">Resolved</option>
                        </select>
                      ) : null}
                    </div>

                    {err.stack ? (
                      <div className="mt-2">
                        <button
                          type="button"
                          onClick={() => setExpandedErrorId(expanded ? null : err.id)}
                          className="cursor-pointer text-[11px] font-medium text-blue-600 hover:underline dark:text-blue-400"
                        >
                          {expanded ? "Hide stack trace" : "View stack trace"}
                        </button>
                        {expanded ? (
                          <pre className="mt-1.5 overflow-x-auto rounded border border-slate-200 bg-slate-50 p-2.5 text-[10px] dark:border-[#182949] dark:bg-[#060d1b]">
                            {err.stack}
                          </pre>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      </div>

      {/* Alert Rules & Trigger History */}
      <Card>
        <CardHeader
          title="Threshold Alert Rules & Triggers"
          description="Configure thresholds for downtime, error rates, latency, and traffic spikes."
          action={
            canManage ? (
              <Button variant="primary" size="sm" onClick={() => setAlertModalOpen(true)}>
                <Plus className="h-3.5 w-3.5" />
                <span>Add Alert Rule</span>
              </Button>
            ) : null
          }
        />
        <CardBody className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div>
            <h3 className="mb-2.5 text-xs font-semibold text-slate-800 dark:text-slate-200">
              Configured Rules ({data?.alertRules.length ?? 0})
            </h3>
            {(data?.alertRules ?? []).length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                No alert rules configured yet.
              </p>
            ) : (
              <div className="space-y-2">
                {data!.alertRules.map((rule) => (
                  <div
                    key={rule.id}
                    className="flex items-center justify-between gap-3 rounded-md border border-slate-200 px-3 py-2.5 text-xs dark:border-[#182949]"
                  >
                    <div>
                      <div className="font-semibold text-slate-900 dark:text-white">
                        {rule.name}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {rule.applicationName} ({rule.environment}) · {METRIC_LABELS[rule.metric]}:{" "}
                        <strong>{rule.threshold}</strong>
                      </div>
                    </div>
                    {canManage ? (
                      <div className="flex items-center gap-2">
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() =>
                            toggleAlertMutation.mutate({
                              ruleId: rule.id,
                              enabled: !rule.enabled,
                            })
                          }
                        >
                          {rule.enabled ? "Enabled" : "Paused"}
                        </Button>
                        <button
                          type="button"
                          onClick={() => deleteAlertMutation.mutate(rule.id)}
                          className="cursor-pointer rounded p-1.5 text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-500/10"
                          title="Delete rule"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ) : null}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div>
            <h3 className="mb-2.5 text-xs font-semibold text-slate-800 dark:text-slate-200">
              Recent Triggered Alerts ({data?.recentAlertEvents.length ?? 0})
            </h3>
            {(data?.recentAlertEvents ?? []).length === 0 ? (
              <div className="flex items-center gap-2 rounded-md border border-slate-100 px-3 py-4 text-xs text-slate-500 dark:border-[#182949] dark:text-slate-400">
                <Bell className="h-4 w-4 text-slate-400" />
                <span>No threshold breaches triggered recently.</span>
              </div>
            ) : (
              <div className="space-y-2">
                {data!.recentAlertEvents.map((ev) => (
                  <div
                    key={ev.id}
                    className="rounded-md border border-amber-200 bg-amber-50/70 px-3 py-2 text-xs text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200"
                  >
                    <div className="font-medium">{ev.message}</div>
                    <div className="mt-0.5 text-[11px] opacity-80">
                      {new Date(ev.recordedAt).toLocaleString()}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </CardBody>
      </Card>

      {/* Create Alert Modal */}
      {alertModalOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 px-4"
          onClick={() => setAlertModalOpen(false)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="w-full max-w-md rounded-lg border border-slate-200 bg-white p-6 shadow-xl dark:border-[#233a63] dark:bg-[#0b162c]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Create Alert Rule
              </h2>
              <button
                type="button"
                onClick={() => setAlertModalOpen(false)}
                className="cursor-pointer rounded p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-[#10203d]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleCreateAlert} className="mt-4 space-y-4">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Rule name
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  value={ruleName}
                  onChange={(e) => setRuleName(e.target.value)}
                  placeholder="e.g. Production Downtime Alert"
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm dark:border-[#233a63] dark:bg-[#071124] dark:text-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Application
                  </label>
                  <select
                    value={ruleAppId}
                    onChange={(e) => setRuleAppId(e.target.value)}
                    className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-2 text-xs dark:border-[#233a63] dark:bg-[#071124] dark:text-white"
                  >
                    <option value="">All Applications</option>
                    {(data?.applications ?? []).map((app) => (
                      <option key={app.id} value={app.id}>
                        {app.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Environment
                  </label>
                  <select
                    value={ruleEnv}
                    onChange={(e) => setRuleEnv(e.target.value as EnvironmentName | "all")}
                    className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-2 text-xs dark:border-[#233a63] dark:bg-[#071124] dark:text-white"
                  >
                    <option value="all">All</option>
                    <option value="production">Production</option>
                    <option value="staging">Staging</option>
                    <option value="development">Development</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Metric
                  </label>
                  <select
                    value={ruleMetric}
                    onChange={(e) => setRuleMetric(e.target.value as AlertRuleMetric)}
                    className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-2 text-xs dark:border-[#233a63] dark:bg-[#071124] dark:text-white"
                  >
                    <option value="downtime">Downtime (Failures)</option>
                    <option value="error_rate">5xx Error Rate (%)</option>
                    <option value="high_latency">High Latency (ms)</option>
                    <option value="traffic_spike">Traffic Spike</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Threshold
                  </label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={ruleThreshold}
                    onChange={(e) => setRuleThreshold(Number(e.target.value))}
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm dark:border-[#233a63] dark:bg-[#071124] dark:text-white"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="secondary" size="sm" onClick={() => setAlertModalOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" variant="primary" size="sm" disabled={createAlertMutation.isPending}>
                  {createAlertMutation.isPending ? "Creating..." : "Create Rule"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}
