import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Bot,
  Cpu,
  DollarSign,
  Loader2,
  Plus,
  RefreshCw,
  Send,
  ShieldAlert,
  Trash2,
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
import {
  askAiAssistant,
  createAiBudget,
  deleteAiBudget,
  fetchAiAnalytics,
} from "../services/aiService";
import { ApiClientError } from "../services/apiClient";
import type {
  AiAnalyticsRange,
  AiAssistantReply,
  AiBudgetScope,
  AiProviderName,
} from "../types/api";

const SAMPLE_QUESTIONS = [
  "Which application has the highest error rate?",
  "Which application consumed the most AI tokens this month?",
  "Which AI provider is costing us the most?",
  "Summarize the last seven days of application activity.",
];

export function AiIntelligencePage() {
  const { activeWorkspace, hasPermission } = useAuth();
  const queryClient = useQueryClient();
  const workspaceId = activeWorkspace?.id;
  const canManage = hasPermission("ai:manage");

  const [range, setRange] = useState<AiAnalyticsRange>("30d");
  const [selectedAppId, setSelectedAppId] = useState("");
  const [selectedProvider, setSelectedProvider] = useState<AiProviderName | "">("");

  // Budget Modal
  const [budgetModalOpen, setBudgetModalOpen] = useState(false);
  const [budgetName, setBudgetName] = useState("");
  const [budgetScope, setBudgetScope] = useState<AiBudgetScope>("workspace");
  const [budgetAppId, setBudgetAppId] = useState("");
  const [budgetProvider, setBudgetProvider] = useState<AiProviderName>("openai");
  const [budgetLimitUsd, setBudgetLimitUsd] = useState(50);
  const [budgetWarnPct, setBudgetWarnPct] = useState(80);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Assistant state
  const [question, setQuestion] = useState("");
  const [conversation, setConversation] = useState<
    Array<{ question: string; reply: AiAssistantReply }>
  >([]);

  const analyticsQuery = useQuery({
    queryKey: ["workspace", workspaceId, "ai", range, selectedAppId, selectedProvider],
    queryFn: () =>
      fetchAiAnalytics(workspaceId!, {
        range,
        applicationId: selectedAppId || undefined,
        provider: selectedProvider || undefined,
      }),
    enabled: Boolean(workspaceId),
  });

  const invalidateAi = async () => {
    await queryClient.invalidateQueries({ queryKey: ["workspace", workspaceId, "ai"] });
  };

  const budgetMutation = useMutation({
    mutationFn: () =>
      createAiBudget(workspaceId!, {
        name: budgetName,
        scope: budgetScope,
        applicationId: budgetScope === "application" ? budgetAppId : null,
        provider: budgetScope === "provider" ? budgetProvider : null,
        monthlyLimitUsd: budgetLimitUsd,
        warningThresholdPct: budgetWarnPct,
      }),
    onSuccess: async () => {
      setBudgetModalOpen(false);
      setBudgetName("");
      setFeedback("AI budget saved.");
      await invalidateAi();
    },
    onError: (err) => {
      setFeedback(err instanceof ApiClientError ? err.message : "Could not save AI budget.");
    },
  });

  const deleteBudgetMutation = useMutation({
    mutationFn: (budgetId: string) => deleteAiBudget(workspaceId!, budgetId),
    onSuccess: async () => {
      await invalidateAi();
    },
  });

  const assistantMutation = useMutation({
    mutationFn: (q: string) => askAiAssistant(workspaceId!, q),
    onSuccess: (reply, asked) => {
      setConversation((prev) => [{ question: asked, reply }, ...prev]);
      setQuestion("");
    },
  });

  const data = analyticsQuery.data;

  const handleCreateBudget = (e: FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    budgetMutation.mutate();
  };

  const handleAsk = (e: FormEvent) => {
    e.preventDefault();
    if (!question.trim()) return;
    assistantMutation.mutate(question);
  };

  return (
    <div className="space-y-6">
      {/* Header + Filters */}
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-white">
              AI &amp; API Cost Intelligence
            </h1>
            <Badge variant="accent">Phase 5 · Cost &amp; Assistant</Badge>
          </div>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Track LLM token usage, estimated vs verified provider spend, monthly budgets, and query
            your operational assistant.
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
            aria-label="Filter by provider"
            value={selectedProvider}
            onChange={(e) => setSelectedProvider(e.target.value as AiProviderName | "")}
            className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 dark:border-[#233a63] dark:bg-[#0b162c] dark:text-slate-200"
          >
            <option value="">All Providers</option>
            <option value="openai">OpenAI</option>
            <option value="google">Google Gemini</option>
            <option value="anthropic">Anthropic</option>
            <option value="groq">Groq</option>
            <option value="other">Other</option>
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
            onClick={() => void analyticsQuery.refetch()}
            disabled={analyticsQuery.isFetching}
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${analyticsQuery.isFetching ? "animate-spin" : ""}`}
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

      {/* KPI Row */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card>
          <CardBody>
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Total AI Requests ({range})
              </span>
              <Cpu className="h-4 w-4 text-blue-500" />
            </div>
            <div className="mt-2.5 flex items-baseline justify-between">
              <span className="text-2xl font-semibold text-slate-900 dark:text-white">
                {data?.summary.totalRequests ?? 0}
              </span>
              <Badge variant="neutral">
                {data?.summary.avgLatencyMs !== null && data?.summary.avgLatencyMs !== undefined
                  ? `${data.summary.avgLatencyMs}ms avg`
                  : "No latency"}
              </Badge>
            </div>
            <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
              Captured via <code>trackAiUsage()</code> or <code>/ingest/ai-usage</code>.
            </p>
          </CardBody>
        </Card>

        <Card>
          <CardBody>
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Total Tokens
              </span>
              <Cpu className="h-4 w-4 text-blue-500" />
            </div>
            <div className="mt-2.5 text-2xl font-semibold text-slate-900 dark:text-white">
              {(data?.summary.totalTokens ?? 0).toLocaleString()}
            </div>
            <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
              In: {(data?.summary.totalInputTokens ?? 0).toLocaleString()} · Out:{" "}
              {(data?.summary.totalOutputTokens ?? 0).toLocaleString()}
            </p>
          </CardBody>
        </Card>

        <Card>
          <CardBody>
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Estimated vs Verified Cost
              </span>
              <DollarSign className="h-4 w-4 text-blue-500" />
            </div>
            <div className="mt-2.5 flex items-baseline justify-between">
              <span className="text-2xl font-semibold text-slate-900 dark:text-white">
                ${(data?.summary.totalCostUsd ?? 0).toFixed(4)}
              </span>
              <Badge variant={data?.summary.providerVerifiedCostUsd ? "success" : "warning"}>
                {data?.summary.providerVerifiedCostUsd ? "Has Verified" : "Estimated Only"}
              </Badge>
            </div>
            <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
              Verified: ${(data?.summary.providerVerifiedCostUsd ?? 0).toFixed(4)} · Est/App: $
              {(
                (data?.summary.estimatedCostUsd ?? 0) + (data?.summary.appReportedCostUsd ?? 0)
              ).toFixed(4)}
            </p>
          </CardBody>
        </Card>

        <Card>
          <CardBody>
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Monthly Budgets
              </span>
              <ShieldAlert className="h-4 w-4 text-blue-500" />
            </div>
            <div className="mt-2.5 flex items-baseline justify-between">
              <span className="text-2xl font-semibold text-slate-900 dark:text-white">
                {data?.budgets.length ?? 0}
              </span>
              <Badge
                variant={(data?.summary.budgetsInWarningOrExceeded ?? 0) > 0 ? "danger" : "success"}
              >
                {data?.summary.budgetsInWarningOrExceeded ?? 0} alert(s)
              </Badge>
            </div>
            <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
              Month-to-date threshold tracking active.
            </p>
          </CardBody>
        </Card>
      </div>

      {/* AI Operational Assistant */}
      <Card>
        <CardHeader
          title="AI Operational Assistant"
          description="Answers operational questions strictly from retrieved Adminex metrics, errors, and AI usage records."
          action={<Badge variant="accent">Read-Only Grounded Mode</Badge>}
        />
        <CardBody className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {SAMPLE_QUESTIONS.map((sample) => (
              <button
                key={sample}
                type="button"
                onClick={() => assistantMutation.mutate(sample)}
                disabled={assistantMutation.isPending}
                className="cursor-pointer rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-700 transition-colors hover:border-blue-400 hover:bg-blue-50 dark:border-[#233a63] dark:bg-[#081226] dark:text-slate-300 dark:hover:bg-[#10203d]"
              >
                {sample}
              </button>
            ))}
          </div>

          <form onSubmit={handleAsk} className="flex gap-2">
            <input
              type="text"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="Ask about error rates, AI token spend, provider costs, or 7-day activity..."
              className="flex-1 rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-blue-500 focus:outline-none dark:border-[#233a63] dark:bg-[#071124] dark:text-white"
            />
            <Button type="submit" variant="primary" disabled={assistantMutation.isPending}>
              {assistantMutation.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
              <span>Ask</span>
            </Button>
          </form>

          {conversation.length > 0 ? (
            <div className="space-y-3 pt-1">
              {conversation.map((item, idx) => (
                <div
                  key={`${item.question}-${idx}`}
                  className="rounded-md border border-slate-200 bg-slate-50 p-3.5 text-xs dark:border-[#182949] dark:bg-[#081226]"
                >
                  <div className="font-semibold text-slate-900 dark:text-white">
                    Q: {item.question}
                  </div>
                  <div className="mt-2 flex items-start gap-2 text-slate-700 dark:text-slate-200">
                    <Bot className="mt-0.5 h-4 w-4 shrink-0 text-blue-500" />
                    <p className="leading-relaxed">{item.reply.answer}</p>
                  </div>
                  <div className="mt-2.5 flex flex-wrap items-center gap-2">
                    <Badge variant="neutral">Window: {item.reply.dataWindow}</Badge>
                    {item.reply.actionBlocked ? (
                      <Badge variant="danger">Action Blocked</Badge>
                    ) : null}
                    {item.reply.citations.map((c) => (
                      <Badge key={c.label} variant="accent">
                        {c.label}: {c.value}
                      </Badge>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          ) : null}
        </CardBody>
      </Card>

      {/* Daily Spend Chart + Budgets */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="Daily AI Spend Trend ($)" description="Estimated & verified daily spend" />
          <CardBody>
            {!data || data.dailyTrend.length === 0 ? (
              <StatePanel
                icon={DollarSign}
                title="No AI Usage Data Yet"
                description="Send AI usage events via @adminex/sdk to visualize daily spend and token volume."
              />
            ) : (
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.dailyTrend}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" opacity={0.35} />
                    <XAxis dataKey="date" tick={{ fontSize: 11, fill: "#94a3b8" }} />
                    <YAxis tick={{ fontSize: 11, fill: "#94a3b8" }} unit="$" />
                    <Tooltip />
                    <Bar dataKey="costUsd" name="Cost (USD)" fill="#3b82f6" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            title="Monthly Usage Budgets"
            description="Month-to-date spend against configured limits"
            action={
              canManage ? (
                <Button variant="primary" size="sm" onClick={() => setBudgetModalOpen(true)}>
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add Budget</span>
                </Button>
              ) : null
            }
          />
          <CardBody>
            {(data?.budgets ?? []).length === 0 ? (
              <StatePanel
                icon={ShieldAlert}
                title="No Budgets Configured"
                description="Set workspace, application, or provider monthly spending limits."
              />
            ) : (
              <div className="space-y-3">
                {data!.budgets.map((b) => (
                  <div
                    key={b.id}
                    className="rounded-md border border-slate-200 p-3 text-xs dark:border-[#182949]"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <span className="font-semibold text-slate-900 dark:text-white">
                          {b.name}
                        </span>
                        <span className="ml-2 text-[11px] capitalize text-slate-500">
                          ({b.scope}
                          {b.applicationName ? `: ${b.applicationName}` : ""}
                          {b.provider ? `: ${b.provider}` : ""})
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge
                          variant={
                            b.status === "exceeded"
                              ? "danger"
                              : b.status === "warning"
                                ? "warning"
                                : "success"
                          }
                        >
                          {b.pctUsed}% ({b.status})
                        </Badge>
                        {canManage ? (
                          <button
                            type="button"
                            onClick={() => deleteBudgetMutation.mutate(b.id)}
                            className="cursor-pointer rounded p-1 text-rose-600 hover:bg-rose-50 dark:text-rose-400"
                            title="Delete budget"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        ) : null}
                      </div>
                    </div>
                    <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-[#10203d]">
                      <div
                        className={`h-full ${
                          b.status === "exceeded"
                            ? "bg-rose-500"
                            : b.status === "warning"
                              ? "bg-amber-500"
                              : "bg-blue-500"
                        }`}
                        style={{ width: `${Math.min(100, b.pctUsed)}%` }}
                      />
                    </div>
                    <div className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                      ${b.mtdSpendUsd.toFixed(4)} spent of ${b.monthlyLimitUsd.toFixed(2)} monthly
                      limit (warn at {b.warningThresholdPct}%)
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardBody>
        </Card>
      </div>

      {/* Breakdown Tables */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card>
          <CardHeader title="Cost by Application" />
          <div className="divide-y divide-slate-100 text-xs dark:divide-[#182949]">
            {(data?.byApplication ?? []).length === 0 ? (
              <div className="px-5 py-6 text-center text-slate-500">No records.</div>
            ) : (
              data!.byApplication.map((app) => (
                <div key={app.applicationId} className="flex items-center justify-between px-5 py-3">
                  <div>
                    <div className="font-medium text-slate-900 dark:text-white">
                      {app.applicationName}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {app.totalTokens.toLocaleString()} tokens · {app.requests} reqs
                    </div>
                  </div>
                  <span className="font-semibold text-slate-900 dark:text-white">
                    ${app.totalCostUsd.toFixed(4)}
                  </span>
                </div>
              ))
            )}
          </div>
        </Card>

        <Card>
          <CardHeader title="Cost by Provider" />
          <div className="divide-y divide-slate-100 text-xs dark:divide-[#182949]">
            {(data?.byProvider ?? []).length === 0 ? (
              <div className="px-5 py-6 text-center text-slate-500">No records.</div>
            ) : (
              data!.byProvider.map((p) => (
                <div key={p.provider} className="flex items-center justify-between px-5 py-3">
                  <div>
                    <div className="font-medium uppercase text-slate-900 dark:text-white">
                      {p.provider}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {p.totalTokens.toLocaleString()} tokens · {p.requests} reqs
                    </div>
                  </div>
                  <span className="font-semibold text-slate-900 dark:text-white">
                    ${p.totalCostUsd.toFixed(4)}
                  </span>
                </div>
              ))
            )}
          </div>
        </Card>

        <Card>
          <CardHeader title="Cost by Model" />
          <div className="divide-y divide-slate-100 text-xs dark:divide-[#182949]">
            {(data?.byModel ?? []).length === 0 ? (
              <div className="px-5 py-6 text-center text-slate-500">No records.</div>
            ) : (
              data!.byModel.map((m) => (
                <div key={`${m.provider}-${m.model}`} className="flex items-center justify-between px-5 py-3">
                  <div className="min-w-0">
                    <div className="truncate font-medium text-slate-900 dark:text-white">
                      <code>{m.model}</code>
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {m.provider} · {m.totalTokens.toLocaleString()} tokens
                    </div>
                  </div>
                  <span className="shrink-0 font-semibold text-slate-900 dark:text-white">
                    ${m.costUsd.toFixed(4)}
                  </span>
                </div>
              ))
            )}
          </div>
        </Card>
      </div>

      {/* Create Budget Modal */}
      {budgetModalOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 px-4"
          onClick={() => setBudgetModalOpen(false)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="w-full max-w-md rounded-lg border border-slate-200 bg-white p-6 shadow-xl dark:border-[#233a63] dark:bg-[#0b162c]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Configure Monthly AI Budget
              </h2>
              <button
                type="button"
                onClick={() => setBudgetModalOpen(false)}
                className="cursor-pointer rounded p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-[#10203d]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleCreateBudget} className="mt-4 space-y-4">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Budget name
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  value={budgetName}
                  onChange={(e) => setBudgetName(e.target.value)}
                  placeholder="e.g. Monthly Production AI Cap"
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm dark:border-[#233a63] dark:bg-[#071124] dark:text-white"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Scope
                </label>
                <select
                  value={budgetScope}
                  onChange={(e) => setBudgetScope(e.target.value as AiBudgetScope)}
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm dark:border-[#233a63] dark:bg-[#071124] dark:text-white"
                >
                  <option value="workspace">Workspace-wide</option>
                  <option value="application">Single Application</option>
                  <option value="provider">Single Provider</option>
                </select>
              </div>

              {budgetScope === "application" ? (
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Target Application
                  </label>
                  <select
                    required
                    value={budgetAppId}
                    onChange={(e) => setBudgetAppId(e.target.value)}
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
              ) : null}

              {budgetScope === "provider" ? (
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Target Provider
                  </label>
                  <select
                    value={budgetProvider}
                    onChange={(e) => setBudgetProvider(e.target.value as AiProviderName)}
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm dark:border-[#233a63] dark:bg-[#071124] dark:text-white"
                  >
                    <option value="openai">OpenAI</option>
                    <option value="google">Google Gemini</option>
                    <option value="anthropic">Anthropic</option>
                    <option value="groq">Groq</option>
                    <option value="other">Other</option>
                  </select>
                </div>
              ) : null}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Monthly Limit (USD)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    value={budgetLimitUsd}
                    onChange={(e) => setBudgetLimitUsd(Number(e.target.value))}
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm dark:border-[#233a63] dark:bg-[#071124] dark:text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Warning Threshold (%)
                  </label>
                  <input
                    type="number"
                    min={10}
                    max={100}
                    required
                    value={budgetWarnPct}
                    onChange={(e) => setBudgetWarnPct(Number(e.target.value))}
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm dark:border-[#233a63] dark:bg-[#071124] dark:text-white"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="secondary" size="sm" onClick={() => setBudgetModalOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" variant="primary" size="sm" disabled={budgetMutation.isPending}>
                  {budgetMutation.isPending ? "Saving..." : "Save Budget"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}
