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
            <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-white">
              Revenue &amp; Subscription Analytics
            </h1>
            <Badge variant="accent">Phase 7 · Verified Webhooks</Badge>
          </div>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Track MRR, ARR, subscription lifecycle, payment failures, and provider-confirmed vs
            app-reported revenue.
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
            {(data?.applications ?? []).map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>

          <div className="flex items-center rounded-md border border-slate-200 bg-white p-0.5 dark:border-[#233a63] dark:bg-[#0b162c]">
            {(["7d", "30d", "90d"] as const).map((r) => (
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
        <div className="rounded-md border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs text-slate-700 dark:border-[#233a63] dark:bg-[#0b162c] dark:text-slate-200">
          {feedback}
        </div>
      ) : null}

      {/* KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card>
          <CardBody>
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Gross Revenue ({range})
              </span>
              <DollarSign className="h-4 w-4 text-blue-500" />
            </div>
            <div className="mt-2.5 text-2xl font-semibold text-slate-900 dark:text-white">
              ${(data?.summary.totalRevenueUsd ?? 0).toFixed(2)}
            </div>
            <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
              Confirmed: ${(data?.summary.providerConfirmedUsd ?? 0).toFixed(2)} · App: $
              {(data?.summary.appReportedUsd ?? 0).toFixed(2)} · Est: $
              {(data?.summary.estimatedUsd ?? 0).toFixed(2)}
            </p>
          </CardBody>
        </Card>

        <Card>
          <CardBody>
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                MRR &amp; ARR
              </span>
              <TrendingUp className="h-4 w-4 text-blue-500" />
            </div>
            <div className="mt-2.5 flex items-baseline justify-between">
              <span className="text-2xl font-semibold text-slate-900 dark:text-white">
                ${(data?.summary.mrrUsd ?? 0).toFixed(2)}
              </span>
              <Badge variant="accent">ARR: ${(data?.summary.arrUsd ?? 0).toFixed(0)}</Badge>
            </div>
            <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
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
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Subscriptions
              </span>
              <CreditCard className="h-4 w-4 text-blue-500" />
            </div>
            <div className="mt-2.5 flex items-baseline justify-between">
              <span className="text-2xl font-semibold text-slate-900 dark:text-white">
                {data?.summary.activeSubscriptions ?? 0} active
              </span>
              <Badge variant="neutral">
                {data?.summary.cancelledSubscriptions ?? 0} cancelled
              </Badge>
            </div>
            <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
              Past due: {data?.summary.pastDueSubscriptions ?? 0}
            </p>
          </CardBody>
        </Card>

        <Card>
          <CardBody>
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Payment Failures ({range})
              </span>
              <AlertTriangle className="h-4 w-4 text-blue-500" />
            </div>
            <div className="mt-2.5 flex items-baseline justify-between">
              <span className="text-2xl font-semibold text-slate-900 dark:text-white">
                {data?.summary.paymentFailuresCount ?? 0}
              </span>
              <Badge
                variant={(data?.summary.paymentFailuresCount ?? 0) > 0 ? "danger" : "success"}
              >
                {(data?.summary.paymentFailuresCount ?? 0) > 0 ? "Attention" : "Healthy"}
              </Badge>
            </div>
            <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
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
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" opacity={0.35} />
                    <XAxis dataKey="date" tick={{ fontSize: 11, fill: "#94a3b8" }} />
                    <YAxis tick={{ fontSize: 11, fill: "#94a3b8" }} unit="$" />
                    <Tooltip />
                    <Bar
                      dataKey="confirmedUsd"
                      stackId="rev"
                      name="Provider Confirmed"
                      fill="#10b981"
                    />
                    <Bar
                      dataKey="appReportedUsd"
                      stackId="rev"
                      name="App Reported"
                      fill="#3b82f6"
                    />
                    <Bar
                      dataKey="estimatedUsd"
                      stackId="rev"
                      name="Estimated"
                      fill="#f59e0b"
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
                      className="rounded-md border border-slate-200 p-3 text-xs dark:border-[#182949]"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Badge variant="accent" className="uppercase">
                            {intg.provider}
                          </Badge>
                          <span className="font-semibold text-slate-900 dark:text-white">
                            {intg.label}
                          </span>
                          <span className="text-[11px] text-slate-500">
                            ({intg.applicationName})
                          </span>
                        </div>
                        {canManage ? (
                          <button
                            type="button"
                            onClick={() => deleteIntgMutation.mutate(intg.id)}
                            className="cursor-pointer rounded p-1 text-rose-600 hover:bg-rose-50 dark:text-rose-400"
                            title="Delete integration"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        ) : null}
                      </div>
                      <div className="mt-2 flex items-center justify-between gap-2 rounded bg-slate-50 px-2.5 py-1.5 dark:bg-[#060d1b]">
                        <code className="truncate text-[11px] text-slate-600 dark:text-slate-300">
                          {fullUrl}
                        </code>
                        <button
                          type="button"
                          onClick={() => void handleCopy(fullUrl, intg.id)}
                          className="cursor-pointer rounded p-1 text-slate-400 hover:text-blue-500"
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
            <div className="px-5 py-8 text-center text-xs text-slate-500">
              No subscriptions recorded yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-100 text-[11px] text-slate-500 uppercase dark:border-[#182949]">
                  <tr>
                    <th className="px-4 py-2.5">Plan / App</th>
                    <th className="px-4 py-2.5">Status</th>
                    <th className="px-4 py-2.5">MRR</th>
                    <th className="px-4 py-2.5">Verification</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-[#182949]">
                  {data!.subscriptions.map((sub) => (
                    <tr key={sub.id}>
                      <td className="px-4 py-2.5">
                        <div className="font-medium text-slate-900 dark:text-white">
                          {sub.planName}
                        </div>
                        <div className="text-[11px] text-slate-500">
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
            <div className="px-5 py-8 text-center text-xs text-slate-500">
              No payment or billing events received yet.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 text-xs dark:divide-[#182949]">
              {data!.recentEvents.map((ev) => (
                <div key={ev.id} className="flex items-center justify-between gap-3 px-5 py-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-slate-900 dark:text-white">
                        {ev.eventType.replace("_", " ")}
                      </span>
                      {verificationBadge(ev.verificationLevel)}
                    </div>
                    <div className="mt-0.5 truncate text-[11px] text-slate-500">
                      {ev.applicationName} · {ev.provider} · <code>{ev.externalEventId}</code>
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <div className="font-semibold text-slate-900 dark:text-white">
                      ${ev.amountUsd.toFixed(2)} {ev.currency}
                    </div>
                    <div className="text-[10px] text-slate-400">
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
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 px-4"
          onClick={() => setModalOpen(false)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="w-full max-w-md rounded-lg border border-slate-200 bg-white p-6 shadow-xl dark:border-[#233a63] dark:bg-[#0b162c]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Connect Payment Webhook
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="cursor-pointer rounded p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-[#10203d]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleCreateIntegration} className="mt-4 space-y-4">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Application
                </label>
                <select
                  required
                  value={appId}
                  onChange={(e) => setAppId(e.target.value)}
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm dark:border-[#233a63] dark:bg-[#071124] dark:text-white"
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
                  <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Provider
                  </label>
                  <select
                    value={provider}
                    onChange={(e) => setProvider(e.target.value as PaymentProviderName)}
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm dark:border-[#233a63] dark:bg-[#071124] dark:text-white"
                  >
                    <option value="stripe">Stripe</option>
                    <option value="razorpay">Razorpay</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Label
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    value={label}
                    onChange={(e) => setLabel(e.target.value)}
                    placeholder="Production Billing"
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm dark:border-[#233a63] dark:bg-[#071124] dark:text-white"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Webhook Signing Secret (whsec_... / Razorpay secret)
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={webhookSecret}
                  onChange={(e) => setWebhookSecret(e.target.value)}
                  placeholder="Enter provider webhook secret"
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm dark:border-[#233a63] dark:bg-[#071124] dark:text-white"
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
