import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  Check,
  Copy,
  CreditCard,
  DollarSign,
  Plus,
  RefreshCw,
  Trash2,
  TrendingUp,
  X,
} from "lucide-react";
import { useState, type FormEvent } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Badge } from "../components/ui/Badge";
import { Button } from "../components/ui/Button";
import { Card, CardBody, CardHeader } from "../components/ui/Card";
import { StatePanel } from "../components/ui/StatePanel";
import { CHART_AXIS_TICK, CHART_COLORS, CHART_TOOLTIP_STYLE } from "../styles/chartTheme";
import { useAuth } from "../context/AuthContext";
import { ApiClientError } from "../services/apiClient";
import {
  createPaymentIntegration,
  deletePaymentIntegration,
  fetchRevenueDashboard,
} from "../services/revenueService";
import type {
  PaymentProviderName,
  RevenueRange,
  RevenueVerificationLevel,
} from "../types/api";

function verificationBadge(level: RevenueVerificationLevel) {
  if (level === "provider_confirmed") {
    return <Badge variant="success">Provider Confirmed</Badge>;
  }
  if (level === "app_reported") {
    return <Badge variant="accent">App Reported</Badge>;
  }
  return <Badge variant="warning">Estimated</Badge>;
}

export function RevenuePage() {
  const { activeWorkspace, hasPermission } = useAuth();
  const queryClient = useQueryClient();
  const workspaceId = activeWorkspace?.id;
  const canManage = hasPermission("revenue:manage");

  const [range, setRange] = useState<RevenueRange>("30d");
  const [selectedAppId, setSelectedAppId] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Payment Webhook Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [provider, setProvider] = useState<PaymentProviderName>("stripe");
  const [appId, setAppId] = useState("");
  const [label, setLabel] = useState("");
  const [webhookSecret, setWebhookSecret] = useState("");

  const revenueQuery = useQuery({
    queryKey: ["workspace", workspaceId, "revenue", range, selectedAppId],
    queryFn: () =>
      fetchRevenueDashboard(workspaceId!, {
        range,
        applicationId: selectedAppId || undefined,
      }),
    enabled: Boolean(workspaceId),
  });

  const invalidateRevenue = async () => {
    await queryClient.invalidateQueries({ queryKey: ["workspace", workspaceId, "revenue"] });
  };

  const createIntgMutation = useMutation({
    mutationFn: () =>
      createPaymentIntegration(workspaceId!, {
        applicationId: appId,
        provider,
        label,
        webhookSecret,
      }),
    onSuccess: async () => {
      setModalOpen(false);
      setLabel("");
      setWebhookSecret("");
      setFeedback("Payment webhook integration connected.");
      await invalidateRevenue();
    },
    onError: (err) => {
      setFeedback(
        err instanceof ApiClientError ? err.message : "Could not connect payment provider."
      );
    },
  });

  const deleteIntgMutation = useMutation({
    mutationFn: (id: string) => deletePaymentIntegration(workspaceId!, id),
    onSuccess: async () => {
      await invalidateRevenue();
    },
  });

  const data = revenueQuery.data;

  const handleCopy = async (text: string, id: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1500);
  };

  const handleCreateIntegration = (e: FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    createIntgMutation.mutate();
  };

  return (
    <div className="space-y-6">
      {/* Header + Filters */}
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-xl font-semibold tracking-tight text-[var(--text-primary)]">
              Revenue &amp; Subscription Analytics
            </h1>
            <Badge variant="accent">Phase 7 · Verified Webhooks</Badge>
          </div>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Track MRR, ARR, subscription lifecycle, payment failures, and provider-confirmed vs
            app-reported revenue.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter by application"
            value={selectedAppId}
            onChange={(e) => setSelectedAppId(e.target.value)}
            className="adx-input !w-auto !px-2.5 !py-1.5 text-xs"
          >
            <option value="">All Applications</option>
            {(data?.applications ?? []).map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>

          <div className="flex items-center rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-0.5">
            {(["7d", "30d", "90d"] as const).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRange(r)}
                className={`cursor-pointer rounded px-2.5 py-1 text-xs font-medium transition-colors ${
                  range === r
                    ? "bg-[var(--accent-primary)] text-white"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                {r}
              </button>
            ))}
          </div>

          <Button
            variant="secondary"
            size="sm"
            onClick={() => void revenueQuery.refetch()}
            disabled={revenueQuery.isFetching}
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${revenueQuery.isFetching ? "animate-spin" : ""}`}
            />
            <span>Refresh</span>
          </Button>
        </div>
      </div>

      {feedback ? (
        <div className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] px-3.5 py-2 text-xs text-[var(--text-primary)]">
          {feedback}
        </div>
      ) : null}

      {/* KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card>
          <CardBody>
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[var(--text-secondary)]">
                Gross Revenue ({range})
              </span>
              <DollarSign className="h-4 w-4 text-[var(--accent-primary)] dark:text-[var(--accent-highlight)]" />
            </div>
            <div className="mt-2.5 text-2xl font-semibold text-[var(--text-primary)]">
              ${(data?.summary.totalRevenueUsd ?? 0).toFixed(2)}
            </div>
            <p className="mt-1.5 text-[11px] text-[var(--text-secondary)]">
              Confirmed: ${(data?.summary.providerConfirmedUsd ?? 0).toFixed(2)} · App: $
              {(data?.summary.appReportedUsd ?? 0).toFixed(2)} · Est: $
              {(data?.summary.estimatedUsd ?? 0).toFixed(2)}
            </p>
          </CardBody>
        </Card>

        <Card>
          <CardBody>
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[var(--text-secondary)]">
                MRR &amp; ARR
              </span>
              <TrendingUp className="h-4 w-4 text-[var(--accent-primary)] dark:text-[var(--accent-highlight)]" />
            </div>
            <div className="mt-2.5 flex items-baseline justify-between">
              <span className="text-2xl font-semibold text-[var(--text-primary)]">
                ${(data?.summary.mrrUsd ?? 0).toFixed(2)}
              </span>
              <Badge variant="accent">ARR: ${(data?.summary.arrUsd ?? 0).toFixed(0)}</Badge>
            </div>
            <p className="mt-1.5 text-xs text-[var(--text-secondary)]">
              {data?.summary.estimatedLtvUsd !== null &&
              data?.summary.estimatedLtvUsd !== undefined
                ? `Est. LTV: $${data.summary.estimatedLtvUsd.toFixed(2)}`
                : "LTV requires active + churn history"}
            </p>
          </CardBody>
        </Card>

        <Card>
          <CardBody>
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[var(--text-secondary)]">
                Subscriptions
              </span>
              <CreditCard className="h-4 w-4 text-[var(--accent-primary)] dark:text-[var(--accent-highlight)]" />
            </div>
            <div className="mt-2.5 flex items-baseline justify-between">
              <span className="text-2xl font-semibold text-[var(--text-primary)]">
                {data?.summary.activeSubscriptions ?? 0} active
              </span>
              <Badge variant="neutral">
                {data?.summary.cancelledSubscriptions ?? 0} cancelled
              </Badge>
            </div>
            <p className="mt-1.5 text-xs text-[var(--text-secondary)]">
              Past due: {data?.summary.pastDueSubscriptions ?? 0}
            </p>
          </CardBody>
        </Card>

        <Card>
          <CardBody>
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[var(--text-secondary)]">
                Payment Failures ({range})
              </span>
              <AlertTriangle className="h-4 w-4 text-[var(--accent-primary)] dark:text-[var(--accent-highlight)]" />
            </div>
            <div className="mt-2.5 flex items-baseline justify-between">
              <span className="text-2xl font-semibold text-[var(--text-primary)]">
                {data?.summary.paymentFailuresCount ?? 0}
              </span>
              <Badge
                variant={(data?.summary.paymentFailuresCount ?? 0) > 0 ? "danger" : "success"}
              >
                {(data?.summary.paymentFailuresCount ?? 0) > 0 ? "Attention" : "Healthy"}
              </Badge>
            </div>
            <p className="mt-1.5 text-xs text-[var(--text-secondary)]">
              Refunds: ${(data?.summary.refundsUsd ?? 0).toFixed(2)}
            </p>
          </CardBody>
        </Card>
      </div>

      {/* Revenue Trend + Payment Webhook Connectors */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader
            title="Daily Revenue Breakdown ($)"
            description="Provider-confirmed vs app-reported vs estimated revenue"
          />
          <CardBody>
            {!data || data.dailyTrend.length === 0 ? (
              <StatePanel
                icon={DollarSign}
                title="No Revenue Events Recorded Yet"
                description="Connect a Stripe or Razorpay webhook below, or emit revenue events via @adminex/sdk."
              />
            ) : (
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.dailyTrend}>
                    <CartesianGrid strokeDasharray="3 3" stroke={CHART_COLORS.grid} />
                    <XAxis dataKey="date" tick={CHART_AXIS_TICK} />
                    <YAxis tick={CHART_AXIS_TICK} unit="$" />
                    <Tooltip contentStyle={CHART_TOOLTIP_STYLE} />
                    <Bar
                      dataKey="confirmedUsd"
                      stackId="rev"
                      name="Provider Confirmed"
                      fill={CHART_COLORS.success}
                    />
                    <Bar
                      dataKey="appReportedUsd"
                      stackId="rev"
                      name="App Reported"
                      fill={CHART_COLORS.primary}
                    />
                    <Bar
                      dataKey="estimatedUsd"
                      stackId="rev"
                      name="Estimated"
                      fill={CHART_COLORS.warning}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            title="Payment Provider Webhooks"
            description="Cryptographically verified Stripe and Razorpay webhook receivers"
            action={
              canManage ? (
                <Button variant="primary" size="sm" onClick={() => setModalOpen(true)}>
                  <Plus className="h-3.5 w-3.5" />
                  <span>Connect Provider</span>
                </Button>
              ) : null
            }
          />
          <CardBody>
            {(data?.integrations ?? []).length === 0 ? (
              <StatePanel
                icon={CreditCard}
                title="No Payment Webhooks Connected"
                description="Add your Stripe or Razorpay webhook signing secret to verify incoming payment events."
              />
            ) : (
              <div className="space-y-3">
                {data!.integrations.map((intg) => {
                  const fullUrl = `${window.location.origin}${intg.webhookPath}`;
                  return (
                    <div
                      key={intg.id}
                      className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] p-3 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Badge variant="accent" className="uppercase">
                            {intg.provider}
                          </Badge>
                          <span className="font-semibold text-[var(--text-primary)]">
                            {intg.label}
                          </span>
                          <span className="text-[11px] text-[var(--text-secondary)]">
                            ({intg.applicationName})
                          </span>
                        </div>
                        {canManage ? (
                          <button
                            type="button"
                            onClick={() => deleteIntgMutation.mutate(intg.id)}
                            className="cursor-pointer rounded p-1 text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-500/10"
                            title="Delete integration"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        ) : null}
                      </div>
                      <div className="mt-2 flex items-center justify-between gap-2 rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5">
                        <code className="truncate text-[11px] text-[var(--text-secondary)]">
                          {fullUrl}
                        </code>
                        <button
                          type="button"
                          onClick={() => void handleCopy(fullUrl, intg.id)}
                          className="cursor-pointer rounded p-1 text-[var(--text-muted)] hover:text-[var(--accent-primary)] dark:hover:text-[var(--accent-highlight)]"
                        >
                          {copiedId === intg.id ? (
                            <Check className="h-3.5 w-3.5 text-emerald-500" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </CardBody>
        </Card>
      </div>

      {/* Subscriptions & Recent Revenue Events */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="Subscriptions" description="Normalized subscription lifecycle states" />
          {(data?.subscriptions ?? []).length === 0 ? (
            <div className="px-5 py-8 text-center text-xs text-[var(--text-secondary)]">
              No subscriptions recorded yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[var(--border-subtle)] bg-[var(--table-header-bg)] text-[11px] text-[var(--text-muted)] uppercase">
                  <tr>
                    <th className="px-4 py-2.5">Plan / App</th>
                    <th className="px-4 py-2.5">Status</th>
                    <th className="px-4 py-2.5">MRR</th>
                    <th className="px-4 py-2.5">Verification</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-divider)]">
                  {data!.subscriptions.map((sub) => (
                    <tr key={sub.id} className="hover:bg-[var(--table-row-hover)]">
                      <td className="px-4 py-2.5">
                        <div className="font-medium text-[var(--text-primary)]">
                          {sub.planName}
                        </div>
                        <div className="text-[11px] text-[var(--text-secondary)]">
                          {sub.applicationName} · {sub.billingInterval}
                        </div>
                      </td>
                      <td className="px-4 py-2.5">
                        <Badge
                          variant={
                            sub.status === "active"
                              ? "success"
                              : sub.status === "past_due"
                                ? "warning"
                                : "neutral"
                          }
                        >
                          {sub.status}
                        </Badge>
                      </td>
                      <td className="px-4 py-2.5 font-semibold">${sub.mrrUsd.toFixed(2)}</td>
                      <td className="px-4 py-2.5">{verificationBadge(sub.verificationLevel)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <Card>
          <CardHeader title="Recent Revenue Ledger" description="Deduplicated transaction events" />
          {(data?.recentEvents ?? []).length === 0 ? (
            <div className="px-5 py-8 text-center text-xs text-[var(--text-secondary)]">
              No payment or billing events received yet.
            </div>
          ) : (
            <div className="divide-y divide-[var(--border-divider)] text-xs">
              {data!.recentEvents.map((ev) => (
                <div key={ev.id} className="flex items-center justify-between gap-3 px-5 py-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-[var(--text-primary)]">
                        {ev.eventType.replace("_", " ")}
                      </span>
                      {verificationBadge(ev.verificationLevel)}
                    </div>
                    <div className="mt-0.5 truncate text-[11px] text-[var(--text-secondary)]">
                      {ev.applicationName} · {ev.provider} · <code>{ev.externalEventId}</code>
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <div className="font-semibold text-[var(--text-primary)]">
                      ${ev.amountUsd.toFixed(2)} {ev.currency}
                    </div>
                    <div className="text-[10px] text-[var(--text-muted)]">
                      {new Date(ev.recordedAt).toLocaleDateString()}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* Connect Payment Webhook Modal */}
      {modalOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--bg-overlay)] px-4 backdrop-blur-[2px]"
          onClick={() => setModalOpen(false)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="w-full max-w-md rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 shadow-[var(--shadow-lg)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-[var(--text-primary)]">
                Connect Payment Webhook
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="cursor-pointer rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleCreateIntegration} className="mt-4 space-y-4">
              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                  Application
                </label>
                <select
                  required
                  value={appId}
                  onChange={(e) => setAppId(e.target.value)}
                  className="adx-input"
                >
                  <option value="">Select application</option>
                  {(data?.applications ?? []).map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                    Provider
                  </label>
                  <select
                    value={provider}
                    onChange={(e) => setProvider(e.target.value as PaymentProviderName)}
                    className="adx-input"
                  >
                    <option value="stripe">Stripe</option>
                    <option value="razorpay">Razorpay</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                    Label
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    value={label}
                    onChange={(e) => setLabel(e.target.value)}
                    placeholder="Production Billing"
                    className="adx-input"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                  Webhook Signing Secret (whsec_... / Razorpay secret)
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={webhookSecret}
                  onChange={(e) => setWebhookSecret(e.target.value)}
                  placeholder="Enter provider webhook secret"
                  className="adx-input"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="secondary" size="sm" onClick={() => setModalOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" variant="primary" size="sm" disabled={createIntgMutation.isPending}>
                  {createIntgMutation.isPending ? "Connecting..." : "Connect Webhook"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}
