import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, CreditCard, Sparkles, XCircle } from "lucide-react";
import { useState } from "react";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";
import { Card, CardBody, CardHeader } from "../ui/Card";
import { useAuth } from "../../context/AuthContext";
import { ApiClientError } from "../../services/apiClient";
import {
  cancelWorkspaceSubscription,
  changeWorkspacePlan,
  fetchWorkspaceBilling,
} from "../../services/billingService";
import type { BillingCycle, PlanTier } from "../../types/api";

function MeterBar({
  label,
  current,
  limit,
}: {
  label: string;
  current: number;
  limit: number | null;
}) {
  const pct = limit === null ? 0 : Math.min(100, Math.round((current / Math.max(1, limit)) * 100));
  const isNearCap = limit !== null && pct >= 85;
  return (
    <div className="space-y-1.5 rounded-md border border-slate-100 p-3 text-xs dark:border-[#182949]">
      <div className="flex items-center justify-between">
        <span className="font-medium text-slate-700 dark:text-slate-200">{label}</span>
        <span className="font-semibold text-slate-900 dark:text-white">
          {current} / {limit === null ? "Unlimited" : limit}
        </span>
      </div>
      {limit !== null ? (
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-[#10203d]">
          <div
            className={`h-full rounded-full ${isNearCap ? "bg-amber-500" : "bg-blue-500"}`}
            style={{ width: `${pct}%` }}
          />
        </div>
      ) : (
        <div className="text-[11px] text-emerald-600 dark:text-emerald-400">
          No hard limit on your plan
        </div>
      )}
    </div>
  );
}

export function BillingPortalPanel() {
  const { activeWorkspace, hasPermission, refreshAuthContext } = useAuth();
  const queryClient = useQueryClient();
  const workspaceId = activeWorkspace?.id;
  const canManage = hasPermission("billing:manage");

  const [cycle, setCycle] = useState<BillingCycle>("monthly");
  const [notice, setNotice] = useState<string | null>(null);

  const billingQuery = useQuery({
    queryKey: ["workspace", workspaceId, "billing"],
    queryFn: () => fetchWorkspaceBilling(workspaceId!),
    enabled: Boolean(workspaceId),
  });

  const changePlanMutation = useMutation({
    mutationFn: (payload: { planTier: PlanTier; startTrial?: boolean }) =>
      changeWorkspacePlan(workspaceId!, {
        planTier: payload.planTier,
        billingCycle: cycle,
        startTrial: payload.startTrial,
      }),
    onSuccess: async (res) => {
      setNotice(`Subscription updated to ${res.currentPlan.name} (${res.subscription.status}).`);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["workspace", workspaceId, "billing"] }),
        refreshAuthContext(),
      ]);
    },
    onError: (err) => {
      setNotice(err instanceof ApiClientError ? err.message : "Failed to update subscription plan.");
    },
  });

  const cancelMutation = useMutation({
    mutationFn: (immediate: boolean) => cancelWorkspaceSubscription(workspaceId!, immediate),
    onSuccess: async () => {
      setNotice("Workspace subscription cancelled and updated.");
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["workspace", workspaceId, "billing"] }),
        refreshAuthContext(),
      ]);
    },
    onError: (err) => {
      setNotice(err instanceof ApiClientError ? err.message : "Unable to cancel subscription.");
    },
  });

  if (!workspaceId) return null;

  const data = billingQuery.data;

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader
          title="Subscription &amp; Usage Metering"
          description="Centralized workspace entitlements, trial lifecycle, and billing portal"
          action={
            data ? (
              <div className="flex items-center gap-2">
                <Badge variant="accent" className="uppercase">
                  {data.currentPlan.name}
                </Badge>
                <Badge
                  variant={
                    data.subscription.status === "active"
                      ? "success"
                      : data.subscription.status === "trialing"
                        ? "accent"
                        : "warning"
                  }
                >
                  {data.subscription.status}
                </Badge>
              </div>
            ) : null
          }
        />
        <CardBody className="space-y-5">
          {billingQuery.isLoading || !data ? (
            <div className="h-24 animate-pulse rounded bg-slate-100 dark:bg-[#10203d]" />
          ) : (
            <>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <MeterBar
                  label="Applications"
                  current={data.usage.applications.current}
                  limit={data.usage.applications.limit}
                />
                <MeterBar
                  label="Members & Invites"
                  current={data.usage.members.current}
                  limit={data.usage.members.limit}
                />
                <MeterBar
                  label="Connected Integrations"
                  current={data.usage.integrations.current}
                  limit={data.usage.integrations.limit}
                />
                <MeterBar
                  label="Automation Rules"
                  current={data.usage.automations.current}
                  limit={data.usage.automations.limit}
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-slate-100 bg-slate-50 px-4 py-3 text-xs dark:border-[#182949] dark:bg-[#071124]">
                <div>
                  <span className="font-semibold text-slate-900 dark:text-slate-100">
                    Period {data.usage.periodKey}:
                  </span>{" "}
                  {data.usage.monthlyEventsCount.toLocaleString("en-US")} metered telemetry records ·{" "}
                  {data.usage.retentionDays}-day data retention window
                  {data.subscription.trialEndsAt ? (
                    <span className="ml-2 text-blue-600 dark:text-blue-400">
                      · Trial ends {new Date(data.subscription.trialEndsAt).toLocaleDateString()}
                    </span>
                  ) : null}
                  {data.subscription.cancelAtPeriodEnd ? (
                    <span className="ml-2 text-amber-600 dark:text-amber-400">
                      · Cancels at period end (
                      {new Date(data.subscription.currentPeriodEnd).toLocaleDateString()})
                    </span>
                  ) : null}
                </div>

                <div className="inline-flex rounded border border-slate-200 bg-white p-0.5 dark:border-[#233a63] dark:bg-[#0b162c]">
                  <button
                    type="button"
                    onClick={() => setCycle("monthly")}
                    className={`cursor-pointer rounded px-2 py-1 text-[11px] font-medium ${
                      cycle === "monthly"
                        ? "bg-blue-600 text-white"
                        : "text-slate-600 dark:text-slate-300"
                    }`}
                  >
                    Monthly
                  </button>
                  <button
                    type="button"
                    onClick={() => setCycle("yearly")}
                    className={`cursor-pointer rounded px-2 py-1 text-[11px] font-medium ${
                      cycle === "yearly"
                        ? "bg-blue-600 text-white"
                        : "text-slate-600 dark:text-slate-300"
                    }`}
                  >
                    Yearly
                  </button>
                </div>
              </div>

              {notice ? (
                <div className="rounded-md border border-blue-200 bg-blue-50 px-3 py-2 text-xs text-blue-800 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-200">
                  {notice}
                </div>
              ) : null}

              {/* Plan Cards */}
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
                {data.availablePlans.map((plan) => {
                  const isCurrent = data.subscription.planTier === plan.id;
                  const price = cycle === "yearly" ? plan.yearlyPriceUsd : plan.monthlyPriceUsd;
                  return (
                    <div
                      key={plan.id}
                      className={`flex flex-col justify-between rounded-lg border p-4 text-xs ${
                        isCurrent
                          ? "border-blue-500 bg-blue-50/40 dark:border-blue-400 dark:bg-blue-500/10"
                          : "border-slate-200 dark:border-[#182949]"
                      }`}
                    >
                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-sm font-semibold text-slate-900 dark:text-white">
                            {plan.name}
                          </span>
                          {isCurrent ? <Badge variant="accent">Current</Badge> : null}
                        </div>
                        <div className="text-xl font-bold text-slate-900 dark:text-white">
                          ${price ?? 0}
                          <span className="text-xs font-normal text-slate-500">
                            /{cycle === "yearly" ? "yr" : "mo"}
                          </span>
                        </div>
                        <ul className="space-y-1.5 pt-2 text-[11px] text-slate-600 dark:text-slate-300">
                          {plan.highlights.map((hl) => (
                            <li key={hl} className="flex items-start gap-1.5">
                              <Check className="mt-0.5 h-3 w-3 shrink-0 text-emerald-500" />
                              <span>{hl}</span>
                            </li>
                          ))}
                        </ul>
                      </div>

                      {canManage ? (
                        <div className="mt-4 space-y-1.5">
                          {!isCurrent ? (
                            <Button
                              variant={plan.id === "pro" ? "primary" : "secondary"}
                              size="sm"
                              className="w-full"
                              disabled={changePlanMutation.isPending}
                              onClick={() => changePlanMutation.mutate({ planTier: plan.id })}
                            >
                              <CreditCard className="h-3.5 w-3.5" />
                              Switch to {plan.name}
                            </Button>
                          ) : null}
                          {!isCurrent && plan.trialDays > 0 && data.subscription.status !== "trialing" ? (
                            <Button
                              variant="ghost"
                              size="sm"
                              className="w-full"
                              disabled={changePlanMutation.isPending}
                              onClick={() =>
                                changePlanMutation.mutate({ planTier: plan.id, startTrial: true })
                              }
                            >
                              <Sparkles className="h-3.5 w-3.5 text-blue-500" />
                              Start {plan.trialDays}-Day Free Trial
                            </Button>
                          ) : null}
                        </div>
                      ) : null}
                    </div>
                  );
                })}
              </div>

              {canManage &&
              (data.subscription.planTier !== "free" || data.subscription.status === "trialing") ? (
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4 text-xs dark:border-[#182949]">
                  <span className="text-slate-500 dark:text-slate-400">
                    Cancel your paid plan or revert immediately to the Free tier.
                  </span>
                  <div className="flex gap-2">
                    {!data.subscription.cancelAtPeriodEnd ? (
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={cancelMutation.isPending}
                        onClick={() => cancelMutation.mutate(false)}
                      >
                        Cancel at Period End
                      </Button>
                    ) : null}
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={cancelMutation.isPending}
                      onClick={() => cancelMutation.mutate(true)}
                    >
                      <XCircle className="h-3.5 w-3.5 text-rose-500" />
                      Cancel Immediately
                    </Button>
                  </div>
                </div>
              ) : null}

              {/* Billing History */}
              {data.subscription.history.length > 0 ? (
                <div className="border-t border-slate-100 pt-4 dark:border-[#182949]">
                  <div className="mb-2 text-xs font-semibold text-slate-900 dark:text-slate-100">
                    Subscription Activity
                  </div>
                  <div className="space-y-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                    {data.subscription.history.slice(0, 5).map((item, idx) => (
                      <div key={idx} className="flex items-center justify-between gap-2">
                        <span>
                          <strong className="text-slate-700 dark:text-slate-200">
                            {item.actorName}
                          </strong>{" "}
                          — {item.note}
                        </span>
                        <span className="shrink-0">
                          {new Date(item.createdAt).toLocaleString()}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}
            </>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
