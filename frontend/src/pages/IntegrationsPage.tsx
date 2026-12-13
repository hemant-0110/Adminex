import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Activity,
  CheckCircle2,
  Play,
  Plug,
  Plus,
  Power,
  RefreshCw,
  ShieldAlert,
  Trash2,
  Workflow,
  X,
} from "lucide-react";
import { useState } from "react";
import { Badge } from "../components/ui/Badge";
import { Button } from "../components/ui/Button";
import { Card, CardBody, CardHeader } from "../components/ui/Card";
import { StatePanel } from "../components/ui/StatePanel";
import { useAuth } from "../context/AuthContext";
import {
  connectIntegration,
  createAutomationRule,
  deleteAutomationRule,
  disconnectIntegration,
  fetchAutomations,
  fetchIntegrations,
  testAutomationRule,
  testIntegration,
  updateAutomationRule,
} from "../services/integrationService";
import type {
  AutomationAction,
  AutomationActionType,
  AutomationCondition,
  AutomationOperator,
  AutomationTriggerType,
  IntegrationCatalogEntry,
} from "../types/api";

type ActiveTab = "integrations" | "automations";

const TRIGGER_LABELS: Record<AutomationTriggerType, string> = {
  "application.unavailable": "Application Becomes Unavailable",
  "application.recovered": "Application Recovers",
  "ai.budget_exceeded": "Monthly AI Budget Exceeded Threshold",
  "monitoring.alert_triggered": "Monitoring Alert Rule Triggered",
  "security.suspicious_activity": "Suspicious Security Activity Detected",
};

const ACTION_LABELS: Record<AutomationActionType, string> = {
  create_incident: "Create Incident",
  notify_admins: "Notify Workspace Admins",
  notify_owner: "Notify Workspace Owner",
  notify_workspace: "Notify Configured Channels",
  record_event: "Record Event & Audit Entry",
  dispatch_integration: "Send to Connected Integration",
};

export function IntegrationsPage() {
  const { activeWorkspace, hasPermission } = useAuth();
  const queryClient = useQueryClient();
  const workspaceId = activeWorkspace?.id;
  const canManageIntegrations = hasPermission("integration:manage");
  const canManageAutomations = hasPermission("automation:manage");

  const [tab, setTab] = useState<ActiveTab>("integrations");

  // Connect Integration Modal
  const [selectedProvider, setSelectedProvider] = useState<IntegrationCatalogEntry | null>(null);
  const [connName, setConnName] = useState("");
  const [connCredential, setConnCredential] = useState("");
  const [connConfig, setConnConfig] = useState<Record<string, string>>({});
  const [connError, setConnError] = useState<string | null>(null);

  // Create Automation Modal
  const [ruleModalOpen, setRuleModalOpen] = useState(false);
  const [ruleName, setRuleName] = useState("");
  const [ruleDesc, setRuleDesc] = useState("");
  const [ruleTrigger, setRuleTrigger] = useState<AutomationTriggerType>("application.unavailable");
  const [conditions, setConditions] = useState<AutomationCondition[]>([]);
  const [actions, setActions] = useState<AutomationAction[]>([
    { type: "create_incident", severity: "critical" },
    { type: "notify_admins", severity: "critical" },
    { type: "record_event", severity: "warning" },
  ]);
  const [ruleError, setRuleError] = useState<string | null>(null);

  const integrationsQuery = useQuery({
    queryKey: ["workspace", workspaceId, "integrations"],
    queryFn: () => fetchIntegrations(workspaceId!),
    enabled: Boolean(workspaceId),
  });

  const automationsQuery = useQuery({
    queryKey: ["workspace", workspaceId, "automations"],
    queryFn: () => fetchAutomations(workspaceId!),
    enabled: Boolean(workspaceId),
  });

  const connectMutation = useMutation({
    mutationFn: () =>
      connectIntegration(workspaceId!, {
        provider: selectedProvider!.provider,
        name: connName.trim() || selectedProvider!.name,
        credential: connCredential.trim(),
        config: connConfig,
      }),
    onSuccess: () => {
      setSelectedProvider(null);
      setConnName("");
      setConnCredential("");
      setConnConfig({});
      setConnError(null);
      void queryClient.invalidateQueries({ queryKey: ["workspace", workspaceId, "integrations"] });
    },
    onError: (err: Error) => {
      setConnError(err.message || "Provider verification failed. Integration was not connected.");
    },
  });

  const testIntMutation = useMutation({
    mutationFn: (id: string) => testIntegration(workspaceId!, id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["workspace", workspaceId, "integrations"] });
    },
  });

  const disconnectMutation = useMutation({
    mutationFn: (id: string) => disconnectIntegration(workspaceId!, id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["workspace", workspaceId, "integrations"] });
    },
  });

  const createRuleMutation = useMutation({
    mutationFn: () =>
      createAutomationRule(workspaceId!, {
        name: ruleName.trim(),
        description: ruleDesc.trim(),
        triggerType: ruleTrigger,
        conditions: conditions.filter((c) => c.field.trim() !== "" && c.value !== ""),
        actions,
        enabled: true,
      }),
    onSuccess: () => {
      setRuleModalOpen(false);
      setRuleName("");
      setRuleDesc("");
      setConditions([]);
      setRuleError(null);
      void queryClient.invalidateQueries({ queryKey: ["workspace", workspaceId, "automations"] });
    },
    onError: (err: Error) => {
      setRuleError(err.message || "Failed to create automation rule.");
    },
  });

  const toggleRuleMutation = useMutation({
    mutationFn: ({ ruleId, enabled }: { ruleId: string; enabled: boolean }) =>
      updateAutomationRule(workspaceId!, ruleId, { enabled }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["workspace", workspaceId, "automations"] });
    },
  });

  const testRuleMutation = useMutation({
    mutationFn: (ruleId: string) => testAutomationRule(workspaceId!, ruleId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["workspace", workspaceId, "automations"] });
      void queryClient.invalidateQueries({ queryKey: ["workspace", workspaceId, "incidents"] });
      void queryClient.invalidateQueries({ queryKey: ["workspace", workspaceId, "notifications"] });
    },
  });

  const deleteRuleMutation = useMutation({
    mutationFn: (ruleId: string) => deleteAutomationRule(workspaceId!, ruleId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["workspace", workspaceId, "automations"] });
    },
  });

  const applyDowntimePreset = () => {
    setRuleName("Auto-Triage Production Outages");
    setRuleDesc("Open incident, alert administrators, and audit when an application becomes unavailable.");
    setRuleTrigger("application.unavailable");
    setConditions([{ field: "environment", operator: "eq", value: "production" }]);
    setActions([
      { type: "create_incident", severity: "critical" },
      { type: "notify_admins", severity: "critical" },
      { type: "record_event", severity: "warning" },
    ]);
  };

  const applyBudgetPreset = () => {
    setRuleName("Monthly AI Budget 80% Guardrail");
    setRuleDesc("Generate warning and notify workspace owner whenever AI budget reaches 80%.");
    setRuleTrigger("ai.budget_exceeded");
    setConditions([{ field: "pctUsed", operator: "gte", value: 80 }]);
    setActions([
      { type: "notify_owner", severity: "warning" },
      { type: "record_event", severity: "warning" },
    ]);
  };

  if (!workspaceId) {
    return (
      <StatePanel
        icon={ShieldAlert}
        title="No Active Workspace"
        description="Select or create a workspace to configure integrations and automation workflows."
      />
    );
  }

  const catalog = integrationsQuery.data?.catalog ?? [];
  const connectedList = integrationsQuery.data?.integrations ?? [];
  const rules = automationsQuery.data?.rules ?? [];
  const executions = automationsQuery.data?.executions ?? [];
  const connectedCount = connectedList.filter((i) => i.status === "connected").length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[var(--text-primary)]">
            Integrations &amp; Automation
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Verify and connect external developer/cloud platforms with AES-256-GCM secret storage,
            and automate incident, alert, and audit workflows without custom code execution.
          </p>
        </div>

        {canManageAutomations ? (
          <Button
            variant="primary"
            size="sm"
            className="shrink-0 whitespace-nowrap"
            onClick={() => {
              setTab("automations");
              setRuleModalOpen(true);
            }}
          >
            <Plus className="h-3.5 w-3.5" />
            New Automation Rule
          </Button>
        ) : null}
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card>
          <CardBody>
            <div className="flex items-center justify-between text-xs font-medium text-[var(--text-secondary)]">
              <span>Connected Integrations</span>
              <Plug className="h-4 w-4 text-[var(--accent-primary)] dark:text-[var(--accent-highlight)]" />
            </div>
            <div className="mt-2 flex items-baseline justify-between">
              <span className="text-2xl font-semibold text-[var(--text-primary)]">
                {connectedCount}
              </span>
              <Badge variant={connectedCount > 0 ? "success" : "neutral"}>
                {catalog.length} available
              </Badge>
            </div>
          </CardBody>
        </Card>

        <Card>
          <CardBody>
            <div className="flex items-center justify-between text-xs font-medium text-[var(--text-secondary)]">
              <span>Active Automation Rules</span>
              <Workflow className="h-4 w-4 text-[var(--accent-primary)] dark:text-[var(--accent-highlight)]" />
            </div>
            <div className="mt-2 flex items-baseline justify-between">
              <span className="text-2xl font-semibold text-[var(--text-primary)]">
                {rules.filter((r) => r.enabled).length}
              </span>
              <Badge variant="neutral">{rules.length} total rules</Badge>
            </div>
          </CardBody>
        </Card>

        <Card>
          <CardBody>
            <div className="flex items-center justify-between text-xs font-medium text-[var(--text-secondary)]">
              <span>Recent Executions</span>
              <Activity className="h-4 w-4 text-[var(--accent-primary)] dark:text-[var(--accent-highlight)]" />
            </div>
            <div className="mt-2 flex items-baseline justify-between">
              <span className="text-2xl font-semibold text-[var(--text-primary)]">
                {executions.length}
              </span>
              <Badge variant="success">
                {executions.filter((e) => e.status === "succeeded").length} succeeded
              </Badge>
            </div>
          </CardBody>
        </Card>

        <Card>
          <CardBody>
            <div className="flex items-center justify-between text-xs font-medium text-[var(--text-secondary)]">
              <span>Execution Errors</span>
              <CheckCircle2 className="h-4 w-4 text-emerald-500" />
            </div>
            <div className="mt-2 flex items-baseline justify-between">
              <span className="text-2xl font-semibold text-[var(--text-primary)]">
                {executions.filter((e) => e.status !== "succeeded").length}
              </span>
              <Badge
                variant={
                  executions.some((e) => e.status !== "succeeded") ? "warning" : "success"
                }
              >
                Declarative Engine
              </Badge>
            </div>
          </CardBody>
        </Card>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-[var(--border-subtle)]">
        <button
          type="button"
          onClick={() => setTab("integrations")}
          className={`cursor-pointer border-b-2 px-3 py-2 text-xs font-semibold transition-colors ${
            tab === "integrations"
              ? "border-[var(--accent-primary)] text-[var(--accent-primary)] dark:text-[var(--accent-highlight)]"
              : "border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          }`}
        >
          Integration Registry ({connectedList.length})
        </button>
        <button
          type="button"
          onClick={() => setTab("automations")}
          className={`cursor-pointer border-b-2 px-3 py-2 text-xs font-semibold transition-colors ${
            tab === "automations"
              ? "border-[var(--accent-primary)] text-[var(--accent-primary)] dark:text-[var(--accent-highlight)]"
              : "border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          }`}
        >
          Automation Workflows &amp; History ({rules.length})
        </button>
      </div>

      {tab === "integrations" ? (
        <div className="space-y-6">
          {/* Active Connections */}
          {connectedList.length > 0 ? (
            <Card>
              <CardHeader
                title="Verified Connections"
                description="Integrations are advertised as connected only after live verification succeeds"
              />
              <div className="divide-y divide-[var(--border-divider)]">
                {connectedList.map((conn) => (
                  <div
                    key={conn.id}
                    className="flex flex-col justify-between gap-3 px-5 py-3.5 sm:flex-row sm:items-center"
                  >
                    <div className="space-y-1 text-xs">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-[var(--text-primary)]">
                          {conn.name}
                        </span>
                        <Badge variant="neutral" className="uppercase">
                          {conn.provider}
                        </Badge>
                        <Badge variant={conn.status === "connected" ? "success" : "danger"}>
                          {conn.status}
                        </Badge>
                      </div>
                      <div className="text-[var(--text-secondary)]">
                        Secret: <code>{conn.credentialHint}</code> · {conn.verificationSummary}
                      </div>
                      {conn.lastError ? (
                        <div className="text-rose-500">Error: {conn.lastError}</div>
                      ) : null}
                      {conn.lastVerifiedAt ? (
                        <div className="text-[11px] text-[var(--text-muted)]">
                          Last verified {new Date(conn.lastVerifiedAt).toLocaleString()}
                        </div>
                      ) : null}
                    </div>

                    {canManageIntegrations ? (
                      <div className="flex items-center gap-2">
                        <Button
                          variant="secondary"
                          size="sm"
                          disabled={testIntMutation.isPending}
                          onClick={() => testIntMutation.mutate(conn.id)}
                        >
                          <RefreshCw className="h-3.5 w-3.5" />
                          Verify Now
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          disabled={disconnectMutation.isPending}
                          onClick={() => disconnectMutation.mutate(conn.id)}
                        >
                          <Trash2 className="h-3.5 w-3.5 text-rose-500" />
                          Disconnect
                        </Button>
                      </div>
                    ) : null}
                  </div>
                ))}
              </div>
            </Card>
          ) : null}

          {/* Provider Catalog */}
          <Card>
            <CardHeader
              title="Available Providers"
              description="Authorize third-party tools using live token or webhook verification"
            />
            <CardBody>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                {catalog.map((item) => {
                  const activeCount = connectedList.filter(
                    (c) => c.provider === item.provider && c.status === "connected"
                  ).length;

                  return (
                    <div
                      key={item.provider}
                      className="flex flex-col justify-between rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] p-4"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-semibold text-[var(--text-primary)]">
                            {item.name}
                          </span>
                          <div className="flex items-center gap-1.5">
                            <Badge variant="neutral" className="uppercase">
                              {item.category}
                            </Badge>
                            {activeCount > 0 ? (
                              <Badge variant="success">{activeCount} connected</Badge>
                            ) : null}
                          </div>
                        </div>
                        <p className="mt-2 text-xs leading-relaxed text-[var(--text-secondary)]">
                          {item.description}
                        </p>
                      </div>

                      {canManageIntegrations ? (
                        <div className="mt-4 pt-2">
                          <Button
                            variant="secondary"
                            size="sm"
                            className="w-full"
                            onClick={() => {
                              setSelectedProvider(item);
                              setConnName(item.name);
                              setConnCredential("");
                              setConnConfig({});
                              setConnError(null);
                            }}
                          >
                            <Plug className="h-3.5 w-3.5" />
                            Connect {item.name}
                          </Button>
                        </div>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            </CardBody>
          </Card>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* Automation Rules */}
          <Card>
            <CardHeader
              title="Automation Rules"
              description="Event-driven WHEN -> IF -> THEN operational workflows"
            />
            {rules.length === 0 ? (
              <StatePanel
                icon={Workflow}
                title="No Automation Rules Yet"
                description="Create event-driven rules such as opening incidents on downtime or notifying owners at 80% AI budget."
                action={
                  canManageAutomations ? (
                    <Button variant="primary" size="sm" onClick={() => setRuleModalOpen(true)}>
                      <Plus className="h-3.5 w-3.5" />
                      Create First Rule
                    </Button>
                  ) : undefined
                }
              />
            ) : (
              <div className="divide-y divide-[var(--border-divider)]">
                {rules.map((rule) => (
                  <div key={rule.id} className="space-y-2 px-5 py-4 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-[var(--text-primary)]">
                          {rule.name}
                        </span>
                        <Badge variant={rule.enabled ? "success" : "neutral"}>
                          {rule.enabled ? "Enabled" : "Disabled"}
                        </Badge>
                        {rule.lastStatus ? (
                          <Badge
                            variant={
                              rule.lastStatus === "succeeded"
                                ? "success"
                                : rule.lastStatus === "partial_failure"
                                  ? "warning"
                                  : "danger"
                            }
                          >
                            {rule.lastStatus}
                          </Badge>
                        ) : null}
                      </div>

                      {canManageAutomations ? (
                        <div className="flex items-center gap-1.5">
                          <Button
                            variant="ghost"
                            size="sm"
                            disabled={toggleRuleMutation.isPending}
                            onClick={() =>
                              toggleRuleMutation.mutate({
                                ruleId: rule.id,
                                enabled: !rule.enabled,
                              })
                            }
                            title={rule.enabled ? "Disable rule" : "Enable rule"}
                          >
                            <Power className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            variant="secondary"
                            size="sm"
                            disabled={testRuleMutation.isPending}
                            onClick={() => testRuleMutation.mutate(rule.id)}
                          >
                            <Play className="h-3 w-3" />
                            Run Test
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            disabled={deleteRuleMutation.isPending}
                            onClick={() => deleteRuleMutation.mutate(rule.id)}
                          >
                            <Trash2 className="h-3.5 w-3.5 text-rose-500" />
                          </Button>
                        </div>
                      ) : null}
                    </div>

                    {rule.description ? (
                      <p className="text-[var(--text-secondary)]">{rule.description}</p>
                    ) : null}

                    <div className="flex flex-wrap items-center gap-2 text-[11px]">
                      <Badge variant="accent">WHEN: {TRIGGER_LABELS[rule.triggerType]}</Badge>
                      {rule.conditions.map((c, idx) => (
                        <Badge key={idx} variant="neutral">
                          IF {c.field} {c.operator} {String(c.value)}
                        </Badge>
                      ))}
                      {rule.actions.map((a, idx) => (
                        <Badge key={idx} variant="neutral">
                          THEN: {ACTION_LABELS[a.type]}
                        </Badge>
                      ))}
                    </div>

                    <div className="text-[11px] text-[var(--text-muted)]">
                      Executions: {rule.executionCount}
                      {rule.lastExecutedAt
                        ? ` · Last run ${new Date(rule.lastExecutedAt).toLocaleString()}`
                        : ""}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>

          {/* Execution History */}
          <Card>
            <CardHeader
              title="Execution History"
              description="Per-action outcomes and failure diagnostics for fired automation workflows"
            />
            {executions.length === 0 ? (
              <StatePanel
                icon={Activity}
                title="No Executions Recorded Yet"
                description="Trigger an event or click Run Test on any rule to inspect execution logs."
              />
            ) : (
              <div className="divide-y divide-[var(--border-divider)]">
                {executions.map((ex) => (
                  <div key={ex.id} className="space-y-2 px-5 py-3.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[var(--text-primary)]">
                        {ex.ruleName}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <Badge
                          variant={
                            ex.status === "succeeded"
                              ? "success"
                              : ex.status === "partial_failure"
                                ? "warning"
                                : "danger"
                          }
                        >
                          {ex.status}
                        </Badge>
                        <span className="text-[11px] text-[var(--text-muted)]">{ex.durationMs}ms</span>
                      </div>
                    </div>

                    <div className="space-y-1">
                      {ex.actionResults.map((res, idx) => (
                        <div
                          key={idx}
                          className="rounded border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] px-2.5 py-1.5 text-[11px]"
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-medium text-[var(--text-primary)]">
                              {ACTION_LABELS[res.actionType] ?? res.actionType}
                            </span>
                            <span
                              className={
                                res.status === "succeeded" ? "text-emerald-600 dark:text-emerald-400" : "text-rose-500"
                              }
                            >
                              {res.status}
                            </span>
                          </div>
                          <div className="text-[var(--text-secondary)]">{res.detail}</div>
                          {res.error ? (
                            <div className="text-rose-500">Error: {res.error}</div>
                          ) : null}
                        </div>
                      ))}
                    </div>

                    <div className="text-[10px] text-[var(--text-muted)]">
                      {new Date(ex.executedAt).toLocaleString()} · Trigger: {ex.triggerType}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}

      {/* Connect Integration Modal */}
      {selectedProvider ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Connect ${selectedProvider.name}`}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--bg-overlay)] p-4 backdrop-blur-[2px]"
          onClick={() => setSelectedProvider(null)}
        >
          <div
            className="w-full max-w-lg rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-lg)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[var(--border-divider)] pb-3">
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                Connect {selectedProvider.name}
              </h2>
              <button
                type="button"
                onClick={() => setSelectedProvider(null)}
                className="cursor-pointer rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                setConnError(null);
                if (!connCredential.trim()) {
                  setConnError(`${selectedProvider.credentialLabel} is required.`);
                  return;
                }
                connectMutation.mutate();
              }}
              className="mt-4 space-y-3 text-xs"
            >
              <p className="text-[var(--text-secondary)]">
                Credentials are verified against the provider immediately before marking this
                integration connected and are encrypted at rest with AES-256-GCM.
              </p>

              <div>
                <label className="block font-medium text-[var(--text-secondary)]">
                  Connection Label
                </label>
                <input
                  type="text"
                  value={connName}
                  onChange={(e) => setConnName(e.target.value)}
                  className="adx-input mt-1 text-xs"
                />
              </div>

              <div>
                <label className="block font-medium text-[var(--text-secondary)]">
                  {selectedProvider.credentialLabel}
                </label>
                <input
                  type="password"
                  value={connCredential}
                  onChange={(e) => setConnCredential(e.target.value)}
                  placeholder={selectedProvider.credentialPlaceholder}
                  className="adx-input mt-1 text-xs"
                />
              </div>

              {selectedProvider.configFields.map((field) => (
                <div key={field.key}>
                  <label className="block font-medium text-[var(--text-secondary)]">
                    {field.label}
                  </label>
                  <input
                    type="text"
                    value={connConfig[field.key] ?? ""}
                    onChange={(e) =>
                      setConnConfig((prev) => ({ ...prev, [field.key]: e.target.value }))
                    }
                    placeholder={field.placeholder}
                    className="adx-input mt-1 text-xs"
                  />
                </div>
              ))}

              {connError ? (
                <p className="rounded border border-rose-200 bg-rose-50 px-2.5 py-2 text-rose-600 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-400">
                  {connError}
                </p>
              ) : null}

              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setSelectedProvider(null)}
                >
                  Cancel
                </Button>
                <Button type="submit" variant="primary" size="sm" disabled={connectMutation.isPending}>
                  {connectMutation.isPending ? "Verifying..." : "Verify & Connect"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {/* Create Automation Rule Modal */}
      {ruleModalOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Create Event-Driven Automation Rule"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--bg-overlay)] p-4 backdrop-blur-[2px]"
          onClick={() => setRuleModalOpen(false)}
        >
          <div
            className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-lg)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[var(--border-divider)] pb-3">
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                Create Event-Driven Automation Rule
              </h2>
              <button
                type="button"
                onClick={() => setRuleModalOpen(false)}
                className="cursor-pointer rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-3 flex flex-wrap gap-2">
              <Button type="button" variant="secondary" size="sm" onClick={applyDowntimePreset}>
                Preset: Outage → Incident + Notify Admins
              </Button>
              <Button type="button" variant="secondary" size="sm" onClick={applyBudgetPreset}>
                Preset: AI Budget 80% → Warn Owner
              </Button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                setRuleError(null);
                if (!ruleName.trim() || actions.length === 0) {
                  setRuleError("Rule name and at least one action are required.");
                  return;
                }
                createRuleMutation.mutate();
              }}
              className="mt-4 space-y-3 text-xs"
            >
              <div>
                <label className="block font-medium text-[var(--text-secondary)]">
                  Rule Name
                </label>
                <input
                  type="text"
                  value={ruleName}
                  onChange={(e) => setRuleName(e.target.value)}
                  placeholder="e.g. Auto-escalate production outages"
                  className="adx-input mt-1 text-xs"
                />
              </div>

              <div>
                <label className="block font-medium text-[var(--text-secondary)]">
                  WHEN Trigger
                </label>
                <select
                  value={ruleTrigger}
                  onChange={(e) => setRuleTrigger(e.target.value as AutomationTriggerType)}
                  className="adx-input mt-1 text-xs"
                >
                  {(Object.keys(TRIGGER_LABELS) as AutomationTriggerType[]).map((key) => (
                    <option key={key} value={key}>
                      {TRIGGER_LABELS[key]}
                    </option>
                  ))}
                </select>
              </div>

              {/* Conditions */}
              <div className="space-y-2 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] p-3">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-[var(--text-primary)]">
                    IF Conditions (Optional)
                  </span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() =>
                      setConditions((prev) => [
                        ...prev,
                        { field: "environment", operator: "eq", value: "production" },
                      ])
                    }
                  >
                    <Plus className="h-3 w-3" />
                    Add Condition
                  </Button>
                </div>

                {conditions.map((cond, idx) => (
                  <div key={idx} className="grid grid-cols-12 gap-2">
                    <input
                      type="text"
                      value={cond.field}
                      onChange={(e) =>
                        setConditions((prev) =>
                          prev.map((c, i) => (i === idx ? { ...c, field: e.target.value } : c))
                        )
                      }
                      placeholder="field (e.g. pctUsed)"
                      className="adx-input col-span-5 !h-8 !px-2 !py-0 text-xs"
                    />
                    <select
                      value={cond.operator}
                      onChange={(e) =>
                        setConditions((prev) =>
                          prev.map((c, i) =>
                            i === idx
                              ? { ...c, operator: e.target.value as AutomationOperator }
                              : c
                          )
                        )
                      }
                      className="adx-input col-span-3 !h-8 !px-1 !py-0 text-xs"
                    >
                      <option value="eq">eq</option>
                      <option value="neq">neq</option>
                      <option value="gte">gte</option>
                      <option value="lte">lte</option>
                      <option value="contains">contains</option>
                    </select>
                    <input
                      type="text"
                      value={String(cond.value)}
                      onChange={(e) =>
                        setConditions((prev) =>
                          prev.map((c, i) => (i === idx ? { ...c, value: e.target.value } : c))
                        )
                      }
                      placeholder="value"
                      className="adx-input col-span-3 !h-8 !px-2 !py-0 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => setConditions((prev) => prev.filter((_, i) => i !== idx))}
                      className="col-span-1 flex cursor-pointer items-center justify-center text-rose-500"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>

              {/* Actions */}
              <div className="space-y-2 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] p-3">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-[var(--text-primary)]">
                    THEN Actions
                  </span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() =>
                      setActions((prev) => [...prev, { type: "record_event", severity: "warning" }])
                    }
                  >
                    <Plus className="h-3 w-3" />
                    Add Action
                  </Button>
                </div>

                {actions.map((act, idx) => (
                  <div key={idx} className="space-y-2 rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2">
                    <div className="grid grid-cols-12 gap-2">
                      <select
                        value={act.type}
                        onChange={(e) => {
                          const nextType = e.target.value as AutomationActionType;
                          const firstDispatchable = connectedList.find(
                            (c) =>
                              c.status === "connected" &&
                              (c.provider === "slack" || c.provider === "discord")
                          );
                          setActions((prev) =>
                            prev.map((a, i) =>
                              i === idx
                                ? {
                                    ...a,
                                    type: nextType,
                                    ...(nextType === "dispatch_integration" && !a.integrationId
                                      ? { integrationId: firstDispatchable?.id ?? "" }
                                      : {}),
                                  }
                                : a
                            )
                          );
                        }}
                        className="adx-input col-span-7 !h-8 !px-2 !py-0 text-xs"
                      >
                        {(Object.keys(ACTION_LABELS) as AutomationActionType[]).map((key) => (
                          <option key={key} value={key}>
                            {ACTION_LABELS[key]}
                          </option>
                        ))}
                      </select>
                      <select
                        value={act.severity ?? "warning"}
                        onChange={(e) =>
                          setActions((prev) =>
                            prev.map((a, i) =>
                              i === idx
                                ? {
                                    ...a,
                                    severity: e.target.value as AutomationAction["severity"],
                                  }
                                : a
                            )
                          )
                        }
                        className="adx-input col-span-4 !h-8 !px-2 !py-0 text-xs"
                      >
                        <option value="info">info</option>
                        <option value="warning">warning</option>
                        <option value="critical">critical</option>
                      </select>
                      <button
                        type="button"
                        disabled={actions.length <= 1}
                        onClick={() => setActions((prev) => prev.filter((_, i) => i !== idx))}
                        className="col-span-1 flex cursor-pointer items-center justify-center text-rose-500 disabled:opacity-40"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    {act.type === "dispatch_integration" ? (
                      <div>
                        <select
                          value={act.integrationId ?? ""}
                          onChange={(e) =>
                            setActions((prev) =>
                              prev.map((a, i) =>
                                i === idx ? { ...a, integrationId: e.target.value } : a
                              )
                            )
                          }
                          className="adx-input !h-8 !px-2 !py-0 text-xs"
                        >
                          <option value="">Select connected Slack or Discord integration...</option>
                          {connectedList
                            .filter((c) => c.provider === "slack" || c.provider === "discord")
                            .map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.name} ({c.provider}) — {c.status}
                              </option>
                            ))}
                        </select>
                      </div>
                    ) : null}
                  </div>
                ))}
              </div>

              {ruleError ? (
                <p className="text-rose-600 dark:text-rose-400">{ruleError}</p>
              ) : null}

              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setRuleModalOpen(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  disabled={createRuleMutation.isPending}
                >
                  Save Rule
                </Button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}
