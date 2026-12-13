import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Activity,
  AlertCircle,
  Archive,
  ArrowLeft,
  Check,
  Copy,
  ExternalLink,
  KeyRound,
  Loader2,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  Trash2,
} from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Badge } from "../components/ui/Badge";
import { Button } from "../components/ui/Button";
import { Card, CardBody, CardHeader } from "../components/ui/Card";
import { StatePanel } from "../components/ui/StatePanel";
import { useAuth } from "../context/AuthContext";
import { ApiClientError } from "../services/apiClient";
import {
  archiveApplication,
  createEnvironmentCredential,
  deleteApplication,
  fetchApplicationDetail,
  fetchApplicationTelemetry,
  restoreApplication,
  revokeEnvironmentCredential,
  rotateEnvironmentCredential,
  updateApplication,
  updateApplicationManagementConfig,
  updateEnvironmentConfig,
} from "../services/applicationService";
import type { ApplicationType, EnvironmentName } from "../types/api";

export function ApplicationDetailPage() {
  const { applicationId } = useParams<{ applicationId: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { activeWorkspace, hasPermission } = useAuth();
  const workspaceId = activeWorkspace?.id;

  const canUpdate = hasPermission("application:update");
  const canArchive = hasPermission("application:archive");
  const canDelete = hasPermission("application:delete");
  const canManageCredentials = hasPermission("credential:manage");

  const detailQuery = useQuery({
    queryKey: ["workspace", workspaceId, "application", applicationId],
    queryFn: () => fetchApplicationDetail(workspaceId!, applicationId!),
    enabled: Boolean(workspaceId && applicationId),
  });

  const [selectedEnvId, setSelectedEnvId] = useState<string | null>(null);
  const [revealedSecret, setRevealedSecret] = useState<{
    environmentName: string;
    publicKey: string;
    secretKey: string;
  } | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(
    null
  );

  // Application edit form state
  const [editMode, setEditMode] = useState(false);
  const [editName, setEditName] = useState("");
  const [editDesc, setEditDesc] = useState("");
  const [editType, setEditType] = useState<ApplicationType>("web");
  const [editUrl, setEditUrl] = useState("");
  const [editVersion, setEditVersion] = useState("1.0.0");
  const [editTech, setEditTech] = useState("");

  // Environment config state
  const [healthUrl, setHealthUrl] = useState("");
  const [healthInterval, setHealthInterval] = useState(60);
  const [allowedOriginsInput, setAllowedOriginsInput] = useState("");

  // Delete confirmation modal
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [confirmDeleteName, setConfirmDeleteName] = useState("");

  // Management webhook integration
  const [mgmtWebhookUrl, setMgmtWebhookUrl] = useState("");
  const [revealedMgmtSecret, setRevealedMgmtSecret] = useState<string | null>(null);

  const detail = detailQuery.data;

  useEffect(() => {
    if (detail?.environments.length && !selectedEnvId) {
      const prod = detail.environments.find((e) => e.name === "production");
      setSelectedEnvId(prod?.id ?? detail.environments[0]!.id);
    }
  }, [detail, selectedEnvId]);

  const activeEnv = detail?.environments.find((e) => e.id === selectedEnvId) ?? detail?.environments[0];

  const telemetryQuery = useQuery({
    queryKey: ["workspace", workspaceId, "application", applicationId, "telemetry", activeEnv?.name],
    queryFn: () => fetchApplicationTelemetry(workspaceId!, applicationId!, activeEnv?.name),
    enabled: Boolean(workspaceId && applicationId),
    refetchInterval: 15_000,
  });
  const telemetry = telemetryQuery.data;
  const [telemetryTab, setTelemetryTab] = useState<"events" | "errors" | "metrics" | "sdk">("events");

  useEffect(() => {
    if (detail) {
      setEditName(detail.application.name);
      setEditDesc(detail.application.description);
      setEditType(detail.application.type);
      setEditUrl(detail.application.appUrl ?? "");
      setEditVersion(detail.application.version);
      setEditTech(detail.application.techStack.join(", "));
      setMgmtWebhookUrl(detail.application.managementIntegration?.webhookUrl ?? "");
    }
  }, [detail]);

  useEffect(() => {
    if (activeEnv) {
      setHealthUrl(activeEnv.healthCheckUrl ?? "");
      setHealthInterval(activeEnv.healthCheckIntervalSec);
      setAllowedOriginsInput(activeEnv.allowedOrigins.join(", "));
    }
  }, [activeEnv]);

  const invalidateAll = async () => {
    await queryClient.invalidateQueries({ queryKey: ["workspace", workspaceId] });
  };

  const handleCopy = async (text: string, id: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1500);
  };

  const updateAppMutation = useMutation({
    mutationFn: () =>
      updateApplication(workspaceId!, applicationId!, {
        name: editName,
        description: editDesc,
        type: editType,
        appUrl: editUrl.trim() || null,
        version: editVersion,
        techStack: editTech
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean),
      }),
    onSuccess: async () => {
      setEditMode(false);
      setFeedback({ type: "success", text: "Application details updated." });
      await invalidateAll();
    },
    onError: (err) => {
      setFeedback({
        type: "error",
        text: err instanceof ApiClientError ? err.message : "Failed to update application.",
      });
    },
  });

  const archiveMutation = useMutation({
    mutationFn: () =>
      detail?.application.status === "archived"
        ? restoreApplication(workspaceId!, applicationId!)
        : archiveApplication(workspaceId!, applicationId!),
    onSuccess: async () => {
      setFeedback({
        type: "success",
        text:
          detail?.application.status === "archived"
            ? "Application restored to active state."
            : "Application archived.",
      });
      await invalidateAll();
    },
    onError: (err) => {
      setFeedback({
        type: "error",
        text: err instanceof ApiClientError ? err.message : "Lifecycle action failed.",
      });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: () => deleteApplication(workspaceId!, applicationId!, confirmDeleteName),
    onSuccess: async () => {
      await invalidateAll();
      navigate("/applications", { replace: true });
    },
    onError: (err) => {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Delete failed.",
      });
    },
  });

  const envConfigMutation = useMutation({
    mutationFn: () =>
      updateEnvironmentConfig(workspaceId!, applicationId!, activeEnv!.id, {
        healthCheckUrl: healthUrl.trim() || null,
        healthCheckIntervalSec: healthInterval,
        allowedOrigins: allowedOriginsInput
          .split(",")
          .map((o) => o.trim())
          .filter(Boolean),
      }),
    onSuccess: async () => {
      setFeedback({ type: "success", text: `Saved ${activeEnv?.name} configuration.` });
      await invalidateAll();
    },
    onError: (err) => {
      setFeedback({
        type: "error",
        text: err instanceof ApiClientError ? err.message : "Failed to save environment config.",
      });
    },
  });

  const createKeyMutation = useMutation({
    mutationFn: () => createEnvironmentCredential(workspaceId!, applicationId!, activeEnv!.id),
    onSuccess: async (res) => {
      setRevealedSecret({
        environmentName: activeEnv?.name ?? "environment",
        publicKey: res.credential.publicKey,
        secretKey: res.secretKey,
      });
      await invalidateAll();
    },
    onError: (err) => {
      setFeedback({
        type: "error",
        text: err instanceof ApiClientError ? err.message : "Failed to generate API key.",
      });
    },
  });

  const rotateKeyMutation = useMutation({
    mutationFn: (credentialId: string) =>
      rotateEnvironmentCredential(workspaceId!, applicationId!, credentialId),
    onSuccess: async (res) => {
      setRevealedSecret({
        environmentName: activeEnv?.name ?? "environment",
        publicKey: res.credential.publicKey,
        secretKey: res.secretKey,
      });
      setFeedback({ type: "success", text: "Credential rotated; previous key revoked." });
      await invalidateAll();
    },
    onError: (err) => {
      setFeedback({
        type: "error",
        text: err instanceof ApiClientError ? err.message : "Failed to rotate credential.",
      });
    },
  });

  const revokeKeyMutation = useMutation({
    mutationFn: (credentialId: string) =>
      revokeEnvironmentCredential(workspaceId!, applicationId!, credentialId),
    onSuccess: async () => {
      setFeedback({ type: "success", text: "API key permanently revoked." });
      await invalidateAll();
    },
    onError: (err) => {
      setFeedback({
        type: "error",
        text: err instanceof ApiClientError ? err.message : "Failed to revoke credential.",
      });
    },
  });

  const mgmtMutation = useMutation({
    mutationFn: (rotateSecret: boolean) =>
      updateApplicationManagementConfig(workspaceId!, applicationId!, {
        managementWebhookUrl: mgmtWebhookUrl.trim() || null,
        rotateSecret,
      }),
    onSuccess: async (res) => {
      if (res.signingSecret) {
        setRevealedMgmtSecret(res.signingSecret);
      }
      setFeedback({
        type: "success",
        text: res.configured
          ? "External user management webhook configured."
          : "External user management webhook disabled.",
      });
      await invalidateAll();
    },
    onError: (err) => {
      setFeedback({
        type: "error",
        text: err instanceof ApiClientError ? err.message : "Failed to save management webhook.",
      });
    },
  });

  if (detailQuery.isLoading) {
    return (
      <div className="flex items-center gap-2 py-12 text-sm text-[var(--text-secondary)]">
        <Loader2 className="h-4 w-4 animate-spin text-[var(--accent-primary)]" />
        <span>Loading application workspace...</span>
      </div>
    );
  }

  if (detailQuery.isError || !detail) {
    return (
      <Card>
        <StatePanel
          tone="error"
          icon={AlertCircle}
          title="Application Not Found"
          description="This application does not exist in the active workspace or you lack permission to view it."
          action={
            <Link to="/applications">
              <Button variant="primary" size="sm">
                Back to Applications
              </Button>
            </Link>
          }
        />
      </Card>
    );
  }

  const { application, environments, credentials } = detail;
  const envCredentials = credentials.filter((c) => c.environmentId === activeEnv?.id);

  const handleSaveEdit = (e: FormEvent) => {
    e.preventDefault();
    updateAppMutation.mutate();
  };

  const handleSaveEnv = (e: FormEvent) => {
    e.preventDefault();
    envConfigMutation.mutate();
  };

  return (
    <div className="space-y-6">
      {/* Top Breadcrumb + Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
        <div>
          <Link
            to="/applications"
            className="mb-2 inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--accent-primary)] dark:hover:text-[var(--accent-highlight)]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Applications</span>
          </Link>

          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-xl font-semibold tracking-tight text-[var(--text-primary)]">
              {application.name}
            </h1>
            <Badge variant={application.status === "active" ? "success" : "neutral"}>
              {application.status}
            </Badge>
            <Badge variant="accent">v{application.version}</Badge>
          </div>

          <div className="mt-1.5 flex flex-wrap items-center gap-3 text-xs text-[var(--text-secondary)]">
            <span className="inline-flex items-center gap-1">
              App ID: <code>{application.publicAppId}</code>
              <button
                type="button"
                onClick={() => void handleCopy(application.publicAppId, "app-id")}
                className="cursor-pointer rounded p-0.5 hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]"
                title="Copy Application ID"
              >
                {copiedId === "app-id" ? (
                  <Check className="h-3 w-3 text-emerald-500" />
                ) : (
                  <Copy className="h-3 w-3" />
                )}
              </button>
            </span>
            <span>Owner: {application.owner.name}</span>
            <span>Registered: {new Date(application.createdAt).toLocaleDateString()}</span>
            {application.appUrl ? (
              <a
                href={application.appUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-[var(--accent-primary)] hover:underline dark:text-[var(--accent-highlight)]"
              >
                <span>{application.appUrl}</span>
                <ExternalLink className="h-3 w-3" />
              </a>
            ) : null}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canUpdate ? (
            <Button variant="secondary" size="sm" onClick={() => setEditMode((prev) => !prev)}>
              {editMode ? "Close Edit" : "Edit Details"}
            </Button>
          ) : null}
          {canArchive ? (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => archiveMutation.mutate()}
              disabled={archiveMutation.isPending}
            >
              {application.status === "archived" ? (
                <>
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Restore</span>
                </>
              ) : (
                <>
                  <Archive className="h-3.5 w-3.5" />
                  <span>Archive</span>
                </>
              )}
            </Button>
          ) : null}
          {canDelete ? (
            <Button
              variant="secondary"
              size="sm"
              className="text-rose-600 dark:text-rose-400"
              onClick={() => setDeleteOpen(true)}
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Delete</span>
            </Button>
          ) : null}
        </div>
      </div>

      {feedback ? (
        <div
          className={`rounded-md border px-3.5 py-2.5 text-xs ${
            feedback.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300"
              : "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300"
          }`}
        >
          {feedback.text}
        </div>
      ) : null}

      {/* One-time Secret Key Banner after creation/rotation */}
      {revealedSecret ? (
        <Card className="border-amber-300 dark:border-amber-500/40">
          <CardBody className="space-y-3">
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-start gap-2.5 text-xs text-amber-800 dark:text-amber-200">
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
                <div>
                  <div className="font-semibold">
                    New {revealedSecret.environmentName} Secret Key Generated (Shown Once)
                  </div>
                  <div className="mt-0.5 opacity-90">
                    Copy this secret key now. After dismissing, it cannot be retrieved again.
                  </div>
                </div>
              </div>
              <Button variant="secondary" size="sm" onClick={() => setRevealedSecret(null)}>
                Dismiss
              </Button>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] px-3 py-2 text-xs">
              <code className="break-all text-emerald-700 dark:text-emerald-300">
                {revealedSecret.secretKey}
              </code>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => void handleCopy(revealedSecret.secretKey, "revealed-sk")}
              >
                {copiedId === "revealed-sk" ? "Copied" : "Copy Secret"}
              </Button>
            </div>
          </CardBody>
        </Card>
      ) : null}

      {/* Edit Application Form */}
      {editMode ? (
        <Card>
          <CardHeader title="Edit Application Metadata" />
          <CardBody>
            <form onSubmit={handleSaveEdit} className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                    Name
                  </label>
                  <input
                    type="text"
                    required
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    className="adx-input"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                    Type
                  </label>
                  <select
                    value={editType}
                    onChange={(e) => setEditType(e.target.value as ApplicationType)}
                    className="adx-input"
                  >
                    <option value="web">Web Application</option>
                    <option value="backend_api">Backend API</option>
                    <option value="mobile_backend">Mobile Backend</option>
                    <option value="saas">SaaS Application</option>
                    <option value="internal_tool">Internal Tool</option>
                    <option value="other">Other</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                    Version
                  </label>
                  <input
                    type="text"
                    value={editVersion}
                    onChange={(e) => setEditVersion(e.target.value)}
                    className="adx-input"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                    Application URL
                  </label>
                  <input
                    type="url"
                    value={editUrl}
                    onChange={(e) => setEditUrl(e.target.value)}
                    className="adx-input"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                    Tech Stack (comma-separated)
                  </label>
                  <input
                    type="text"
                    value={editTech}
                    onChange={(e) => setEditTech(e.target.value)}
                    className="adx-input"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                  Description
                </label>
                <textarea
                  rows={2}
                  value={editDesc}
                  onChange={(e) => setEditDesc(e.target.value)}
                  className="adx-input"
                />
              </div>

              <div className="flex justify-end gap-2">
                <Button type="button" variant="secondary" size="sm" onClick={() => setEditMode(false)}>
                  Cancel
                </Button>
                <Button type="submit" variant="primary" size="sm" disabled={updateAppMutation.isPending}>
                  {updateAppMutation.isPending ? "Saving..." : "Save Changes"}
                </Button>
              </div>
            </form>
          </CardBody>
        </Card>
      ) : null}

      {/* Application Summary Row */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card>
          <CardBody>
            <div className="text-xs font-medium text-[var(--text-secondary)]">
              SDK Connectivity
            </div>
            <div className="mt-2 flex items-center justify-between">
              <span className="text-base font-semibold text-[var(--text-primary)]">
                {telemetry?.sdkConnected || application.lastActivityAt
                  ? "Connected"
                  : "Awaiting SDK"}
              </span>
              {telemetry?.latestHealth ? (
                <Badge
                  variant={
                    telemetry.latestHealth.status === "healthy"
                      ? "success"
                      : telemetry.latestHealth.status === "degraded"
                        ? "warning"
                        : "danger"
                  }
                >
                  {telemetry.latestHealth.status}
                </Badge>
              ) : null}
            </div>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              {application.lastActivityAt
                ? `Last activity: ${new Date(application.lastActivityAt).toLocaleString()}`
                : "Send a health report or event via @adminex/sdk."}
            </p>
          </CardBody>
        </Card>

        <Card>
          <CardBody>
            <div className="text-xs font-medium text-[var(--text-secondary)]">
              Technology Stack
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {application.techStack.length > 0 ? (
                application.techStack.map((tech) => (
                  <Badge key={tech} variant="neutral">
                    {tech}
                  </Badge>
                ))
              ) : (
                <span className="text-xs text-[var(--text-muted)]">Not specified</span>
              )}
            </div>
          </CardBody>
        </Card>

        <Card>
          <CardBody>
            <div className="text-xs font-medium text-[var(--text-secondary)]">
              Open Error Groups
            </div>
            <div className="mt-2 flex items-center justify-between">
              <span className="text-xl font-semibold text-[var(--text-primary)]">
                {telemetry?.summary24h.openErrorGroupsCount ?? 0}
              </span>
              <Badge
                variant={
                  (telemetry?.summary24h.openErrorGroupsCount ?? 0) > 0 ? "danger" : "neutral"
                }
              >
                {activeEnv?.name ?? "all"}
              </Badge>
            </div>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              Grouped errors captured via SDK ingestion.
            </p>
          </CardBody>
        </Card>

        <Card>
          <CardBody>
            <div className="text-xs font-medium text-[var(--text-secondary)]">
              API &amp; Event Activity (24h)
            </div>
            <div className="mt-2 flex items-center justify-between">
              <span className="text-xl font-semibold text-[var(--text-primary)]">
                {telemetry?.summary24h.apiRequestsCount ?? 0} req
              </span>
              <Badge variant="accent">
                {telemetry?.summary24h.eventsCount ?? 0} events
              </Badge>
            </div>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              {telemetry?.summary24h.avgLatencyMs !== null &&
              telemetry?.summary24h.avgLatencyMs !== undefined
                ? `Avg ${telemetry.summary24h.avgLatencyMs}ms · P95 ${telemetry.summary24h.p95LatencyMs}ms`
                : "No API metrics recorded in the last 24h."}
            </p>
          </CardBody>
        </Card>
      </div>

      {/* Live Telemetry & SDK Quickstart */}
      <Card>
        <CardHeader
          title={`Live Telemetry (${activeEnv?.name ?? "All Environments"})`}
          description="Real events, grouped errors, API metrics, and SDK integration snippet."
          action={
            <div className="flex items-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] p-1">
              {(
                [
                  { id: "events", label: `Events (${telemetry?.recentEvents.length ?? 0})` },
                  { id: "errors", label: `Errors (${telemetry?.recentErrors.length ?? 0})` },
                  { id: "metrics", label: `Metrics (${telemetry?.recentMetrics.length ?? 0})` },
                  { id: "sdk", label: "SDK Setup" },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setTelemetryTab(tab.id)}
                  className={`cursor-pointer rounded px-2.5 py-1 text-xs font-medium transition-colors ${
                    telemetryTab === tab.id
                      ? "bg-[var(--accent-primary)] text-white"
                      : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          }
        />
        <CardBody>
          {telemetryTab === "sdk" ? (
            <div className="space-y-3">
              <p className="text-xs text-[var(--text-secondary)]">
                Install <code>@adminex/sdk</code> and initialize it with your{" "}
                <strong className="text-[var(--text-primary)]">{activeEnv?.name}</strong> API key:
              </p>
              <pre className="overflow-x-auto rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] p-3.5 text-xs leading-relaxed text-[var(--text-primary)]">
{`import Adminex from "@adminex/sdk";

const adminex = new Adminex({
  appId: "${application.publicAppId}",
  apiKey: process.env.ADMINEX_API_KEY!,
  environment: "${activeEnv?.name ?? "production"}",
  baseUrl: "${window.location.origin}/api/v1"
});

await adminex.reportHealth({ status: "healthy" });
adminex.trackEvent("user_registered", { plan: "pro" });
adminex.captureError(new Error("Example error"));`}
              </pre>
            </div>
          ) : telemetryTab === "events" ? (
            (telemetry?.recentEvents ?? []).length === 0 ? (
              <p className="py-4 text-center text-xs text-[var(--text-secondary)]">
                No custom events ingested yet for this environment.
              </p>
            ) : (
              <div className="divide-y divide-[var(--border-divider)]">
                {telemetry!.recentEvents.map((ev) => (
                  <div key={ev.id} className="flex items-start justify-between gap-4 py-2.5 text-xs">
                    <div>
                      <div className="font-semibold text-[var(--text-primary)]">
                        <code>{ev.name}</code>
                      </div>
                      {Object.keys(ev.properties).length > 0 ? (
                        <div className="mt-1 text-[11px] text-[var(--text-secondary)]">
                          <code>{JSON.stringify(ev.properties)}</code>
                        </div>
                      ) : null}
                    </div>
                    <span className="shrink-0 text-[11px] text-[var(--text-muted)]">
                      {new Date(ev.recordedAt).toLocaleString()}
                    </span>
                  </div>
                ))}
              </div>
            )
          ) : telemetryTab === "errors" ? (
            (telemetry?.recentErrors ?? []).length === 0 ? (
              <p className="py-4 text-center text-xs text-[var(--text-secondary)]">
                No error events captured yet for this environment.
              </p>
            ) : (
              <div className="divide-y divide-[var(--border-divider)]">
                {telemetry!.recentErrors.map((err) => (
                  <div key={err.id} className="flex items-start justify-between gap-4 py-2.5 text-xs">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <Badge
                          variant={
                            err.severity === "critical" || err.severity === "high"
                              ? "danger"
                              : "warning"
                          }
                        >
                          {err.severity}
                        </Badge>
                        <span className="font-semibold text-[var(--text-primary)]">
                          {err.name}: {err.message}
                        </span>
                      </div>
                      <div className="mt-1 text-[11px] text-[var(--text-secondary)]">
                        Category: {err.category} · Occurrences: {err.occurrenceCount} · Status:{" "}
                        {err.resolutionStatus}
                      </div>
                    </div>
                    <span className="shrink-0 text-[11px] text-[var(--text-muted)]">
                      {new Date(err.lastSeenAt).toLocaleString()}
                    </span>
                  </div>
                ))}
              </div>
            )
          ) : (telemetry?.recentMetrics ?? []).length === 0 ? (
            <p className="py-4 text-center text-xs text-[var(--text-secondary)]">
              No API performance metrics recorded yet for this environment.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[var(--border-subtle)] bg-[var(--table-header-bg)] text-[11px] text-[var(--text-muted)] uppercase">
                  <tr>
                    <th className="py-2">Method</th>
                    <th className="py-2">Endpoint</th>
                    <th className="py-2">Status</th>
                    <th className="py-2">Latency</th>
                    <th className="py-2 text-right">Time</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-divider)]">
                  {telemetry!.recentMetrics.map((m) => (
                    <tr key={m.id} className="hover:bg-[var(--table-row-hover)]">
                      <td className="py-2 font-semibold">{m.method}</td>
                      <td className="py-2">
                        <code>{m.endpoint}</code>
                      </td>
                      <td className="py-2">
                        <Badge variant={m.statusCode >= 500 ? "danger" : m.statusCode >= 400 ? "warning" : "success"}>
                          {m.statusCode}
                        </Badge>
                      </td>
                      <td className="py-2">{m.durationMs} ms</td>
                      <td className="py-2 text-right text-[var(--text-muted)]">
                        {new Date(m.recordedAt).toLocaleTimeString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardBody>
      </Card>

      {/* Environments & Credentials Management */}
      <Card>
        <CardHeader
          title="Environments & API Credentials"
          description="Each environment maintains isolated configuration, public identifiers, and hashed secret API keys."
          action={
            <div className="flex items-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] p-1">
              {environments.map((envItem) => (
                <button
                  key={envItem.id}
                  type="button"
                  onClick={() => setSelectedEnvId(envItem.id)}
                  className={`cursor-pointer rounded px-2.5 py-1 text-xs font-medium capitalize transition-colors ${
                    activeEnv?.id === envItem.id
                      ? "bg-[var(--accent-primary)] text-white"
                      : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  {envItem.name as EnvironmentName}
                </button>
              ))}
            </div>
          }
        />

        {activeEnv ? (
          <CardBody className="space-y-6">
            {/* Environment Config */}
            <form
              onSubmit={handleSaveEnv}
              className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] p-4"
            >
              <div className="mb-3 flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs font-semibold capitalize text-[var(--text-primary)]">
                  <Activity className="h-4 w-4 text-[var(--accent-primary)] dark:text-[var(--accent-highlight)]" />
                  <span>{activeEnv.name} Environment Settings</span>
                </div>
                {canUpdate ? (
                  <Button
                    type="submit"
                    variant="secondary"
                    size="sm"
                    disabled={envConfigMutation.isPending}
                  >
                    {envConfigMutation.isPending ? "Saving..." : "Save Environment"}
                  </Button>
                ) : null}
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-[var(--text-secondary)]">
                    Health Check URL (Phase 4)
                  </label>
                  <input
                    type="url"
                    disabled={!canUpdate}
                    value={healthUrl}
                    onChange={(e) => setHealthUrl(e.target.value)}
                    placeholder="https://api.example.com/health"
                    className="adx-input !px-2.5 !py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-[var(--text-secondary)]">
                    Check Interval (seconds)
                  </label>
                  <input
                    type="number"
                    min={15}
                    max={3600}
                    disabled={!canUpdate}
                    value={healthInterval}
                    onChange={(e) => setHealthInterval(Number(e.target.value))}
                    className="adx-input !px-2.5 !py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-[var(--text-secondary)]">
                    Allowed Origins (comma-separated)
                  </label>
                  <input
                    type="text"
                    disabled={!canUpdate}
                    value={allowedOriginsInput}
                    onChange={(e) => setAllowedOriginsInput(e.target.value)}
                    placeholder="https://app.example.com"
                    className="adx-input !px-2.5 !py-1.5 text-xs"
                  />
                </div>
              </div>
            </form>

            {/* Credentials List */}
            <div>
              <div className="mb-3 flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
                  <KeyRound className="h-4 w-4 text-[var(--accent-primary)] dark:text-[var(--accent-highlight)]" />
                  <span className="capitalize">{activeEnv.name} API Credentials</span>
                </div>

                {canManageCredentials && application.status === "active" ? (
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => createKeyMutation.mutate()}
                    disabled={createKeyMutation.isPending}
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Generate Key</span>
                  </Button>
                ) : null}
              </div>

              {!hasPermission("credential:read") ? (
                <p className="text-xs text-[var(--text-secondary)]">
                  Viewer accounts do not have permission to inspect application credentials.
                </p>
              ) : envCredentials.length === 0 ? (
                <p className="text-xs text-[var(--text-secondary)]">
                  No credentials found for this environment.
                </p>
              ) : (
                <div className="overflow-x-auto rounded-md border border-[var(--border-subtle)]">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-[var(--border-subtle)] bg-[var(--table-header-bg)] text-[11px] font-semibold tracking-wider text-[var(--text-muted)] uppercase">
                      <tr>
                        <th className="px-4 py-2.5">Label</th>
                        <th className="px-4 py-2.5">Public Key</th>
                        <th className="px-4 py-2.5">Secret Key</th>
                        <th className="px-4 py-2.5">Status</th>
                        <th className="px-4 py-2.5 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border-divider)]">
                      {envCredentials.map((cred) => (
                        <tr key={cred.id} className="hover:bg-[var(--table-row-hover)]">
                          <td className="px-4 py-3 font-medium text-[var(--text-primary)]">
                            {cred.label}
                          </td>
                          <td className="px-4 py-3">
                            <code className="text-[11px] text-[var(--text-secondary)]">
                              {cred.publicKey}
                            </code>
                          </td>
                          <td className="px-4 py-3">
                            <code className="text-[11px] text-[var(--text-muted)]">
                              {cred.maskedSecret}
                            </code>
                          </td>
                          <td className="px-4 py-3">
                            <Badge variant={cred.status === "active" ? "success" : "danger"}>
                              {cred.status}
                            </Badge>
                          </td>
                          <td className="px-4 py-3 text-right">
                            {canManageCredentials && cred.status === "active" ? (
                              <div className="inline-flex items-center gap-1.5">
                                <Button
                                  variant="secondary"
                                  size="sm"
                                  onClick={() => rotateKeyMutation.mutate(cred.id)}
                                  disabled={rotateKeyMutation.isPending}
                                >
                                  <RefreshCw className="h-3 w-3" />
                                  <span>Rotate</span>
                                </Button>
                                <Button
                                  variant="secondary"
                                  size="sm"
                                  className="text-rose-600 dark:text-rose-400"
                                  onClick={() => revokeKeyMutation.mutate(cred.id)}
                                  disabled={revokeKeyMutation.isPending}
                                >
                                  Revoke
                                </Button>
                              </div>
                            ) : (
                              <span className="text-[11px] text-[var(--text-muted)]">
                                {cred.revokedAt
                                  ? `Revoked ${new Date(cred.revokedAt).toLocaleDateString()}`
                                  : "—"}
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </CardBody>
        ) : null}
      </Card>

      {/* External User Management Webhook (Phase 6) */}
      {canManageCredentials ? (
        <Card>
          <CardHeader
            title="External User Management Integration"
            description="Configure an HMAC-signed webhook endpoint on this application to authorize Suspend, Reactivate, and Session Revocation actions from Adminex."
          />
          <CardBody className="space-y-4">
            {revealedMgmtSecret ? (
              <div className="rounded-md border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
                <div className="font-semibold">
                  Webhook Signing Secret (Shown Once):
                </div>
                <code className="mt-1 block break-all text-emerald-700 dark:text-emerald-300">
                  {revealedMgmtSecret}
                </code>
              </div>
            ) : null}

            <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
              <div className="flex-1">
                <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                  Management Webhook URL
                </label>
                <input
                  type="url"
                  value={mgmtWebhookUrl}
                  onChange={(e) => setMgmtWebhookUrl(e.target.value)}
                  placeholder="https://api.yourapp.com/adminex/user-actions"
                  className="adx-input"
                />
              </div>
              <div className="flex gap-2">
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => mgmtMutation.mutate(false)}
                  disabled={mgmtMutation.isPending}
                >
                  Save Webhook
                </Button>
                {application.managementIntegration?.configured ? (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => mgmtMutation.mutate(true)}
                    disabled={mgmtMutation.isPending}
                  >
                    Rotate Secret
                  </Button>
                ) : null}
              </div>
            </div>
          </CardBody>
        </Card>
      ) : null}

      {/* Delete Confirmation Modal */}
      {deleteOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--bg-overlay)] px-4 backdrop-blur-[2px]"
          onClick={() => setDeleteOpen(false)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="w-full max-w-md rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 shadow-[var(--shadow-lg)]"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="text-base font-semibold text-rose-600 dark:text-rose-400">
              Delete Application Permanently
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
              This will permanently delete <strong className="text-[var(--text-primary)]">{application.name}</strong>, all its
              environments, and all associated API credentials. Type{" "}
              <code>{application.name}</code> to confirm.
            </p>
            <input
              type="text"
              value={confirmDeleteName}
              onChange={(e) => setConfirmDeleteName(e.target.value)}
              placeholder={application.name}
              className="adx-input mt-3"
            />
            <div className="mt-4 flex justify-end gap-2">
              <Button variant="secondary" size="sm" onClick={() => setDeleteOpen(false)}>
                Cancel
              </Button>
              <Button
                variant="danger"
                size="sm"
                disabled={confirmDeleteName !== application.name || deleteMutation.isPending}
                onClick={() => deleteMutation.mutate()}
              >
                {deleteMutation.isPending ? "Deleting..." : "Confirm Delete"}
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
