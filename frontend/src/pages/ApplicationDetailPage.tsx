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
      <div className="flex items-center gap-2 py-12 text-sm text-slate-500">
        <Loader2 className="h-4 w-4 animate-spin text-blue-500" />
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
            className="mb-2 inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-blue-600 dark:text-slate-400 dark:hover:text-blue-400"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Applications</span>
          </Link>

          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-white">
              {application.name}
            </h1>
            <Badge variant={application.status === "active" ? "success" : "neutral"}>
              {application.status}
            </Badge>
            <Badge variant="accent">v{application.version}</Badge>
          </div>

          <div className="mt-1.5 flex flex-wrap items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-1">
              App ID: <code>{application.publicAppId}</code>
              <button
                type="button"
                onClick={() => void handleCopy(application.publicAppId, "app-id")}
                className="cursor-pointer rounded p-0.5 hover:bg-slate-100 dark:hover:bg-[#10203d]"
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
                className="inline-flex items-center gap-1 text-blue-600 hover:underline dark:text-blue-400"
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
            <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-[#182949] dark:bg-[#060d1b]">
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
                  <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Name
                  </label>
                  <input
                    type="text"
                    required
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm dark:border-[#233a63] dark:bg-[#071124] dark:text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Type
                  </label>
                  <select
                    value={editType}
                    onChange={(e) => setEditType(e.target.value as ApplicationType)}
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm dark:border-[#233a63] dark:bg-[#071124] dark:text-white"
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
                  <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Version
                  </label>
                  <input
                    type="text"
                    value={editVersion}
                    onChange={(e) => setEditVersion(e.target.value)}
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm dark:border-[#233a63] dark:bg-[#071124] dark:text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Application URL
                  </label>
                  <input
                    type="url"
                    value={editUrl}
                    onChange={(e) => setEditUrl(e.target.value)}
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm dark:border-[#233a63] dark:bg-[#071124] dark:text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Tech Stack (comma-separated)
                  </label>
                  <input
                    type="text"
                    value={editTech}
                    onChange={(e) => setEditTech(e.target.value)}
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm dark:border-[#233a63] dark:bg-[#071124] dark:text-white"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Description
                </label>
                <textarea
                  rows={2}
                  value={editDesc}
                  onChange={(e) => setEditDesc(e.target.value)}
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm dark:border-[#233a63] dark:bg-[#071124] dark:text-white"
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
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
              SDK Connectivity
            </div>
            <div className="mt-2 flex items-center justify-between">
              <span className="text-base font-semibold text-slate-900 dark:text-white">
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
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {application.lastActivityAt
                ? `Last activity: ${new Date(application.lastActivityAt).toLocaleString()}`
                : "Send a health report or event via @adminex/sdk."}
            </p>
          </CardBody>
        </Card>

        <Card>
          <CardBody>
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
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
                <span className="text-xs text-slate-400">Not specified</span>
              )}
            </div>
          </CardBody>
        </Card>

        <Card>
          <CardBody>
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Open Error Groups
            </div>
            <div className="mt-2 flex items-center justify-between">
              <span className="text-xl font-semibold text-slate-900 dark:text-white">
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
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Grouped errors captured via SDK ingestion.
            </p>
          </CardBody>
        </Card>

        <Card>
          <CardBody>
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
              API &amp; Event Activity (24h)
            </div>
            <div className="mt-2 flex items-center justify-between">
              <span className="text-xl font-semibold text-slate-900 dark:text-white">
                {telemetry?.summary24h.apiRequestsCount ?? 0} req
              </span>
              <Badge variant="accent">
                {telemetry?.summary24h.eventsCount ?? 0} events
              </Badge>
            </div>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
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
            <div className="flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 p-1 dark:border-[#182949] dark:bg-[#060d1b]">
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
                      ? "bg-[#2563eb] text-white"
                      : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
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
              <p className="text-xs text-slate-600 dark:text-slate-300">
                Install <code>@adminex/sdk</code> and initialize it with your{" "}
                <strong>{activeEnv?.name}</strong> API key:
              </p>
              <pre className="overflow-x-auto rounded-md border border-slate-200 bg-slate-50 p-3.5 text-xs leading-relaxed text-slate-800 dark:border-[#182949] dark:bg-[#060d1b] dark:text-slate-200">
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
              <p className="py-4 text-center text-xs text-slate-500 dark:text-slate-400">
                No custom events ingested yet for this environment.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-[#182949]">
                {telemetry!.recentEvents.map((ev) => (
                  <div key={ev.id} className="flex items-start justify-between gap-4 py-2.5 text-xs">
                    <div>
                      <div className="font-semibold text-slate-900 dark:text-slate-100">
                        <code>{ev.name}</code>
                      </div>
                      {Object.keys(ev.properties).length > 0 ? (
                        <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                          <code>{JSON.stringify(ev.properties)}</code>
                        </div>
                      ) : null}
                    </div>
                    <span className="shrink-0 text-[11px] text-slate-400">
                      {new Date(ev.recordedAt).toLocaleString()}
                    </span>
                  </div>
                ))}
              </div>
            )
          ) : telemetryTab === "errors" ? (
            (telemetry?.recentErrors ?? []).length === 0 ? (
              <p className="py-4 text-center text-xs text-slate-500 dark:text-slate-400">
                No error events captured yet for this environment.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-[#182949]">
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
                        <span className="font-semibold text-slate-900 dark:text-slate-100">
                          {err.name}: {err.message}
                        </span>
                      </div>
                      <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                        Category: {err.category} · Occurrences: {err.occurrenceCount} · Status:{" "}
                        {err.resolutionStatus}
                      </div>
                    </div>
                    <span className="shrink-0 text-[11px] text-slate-400">
                      {new Date(err.lastSeenAt).toLocaleString()}
                    </span>
                  </div>
                ))}
              </div>
            )
          ) : (telemetry?.recentMetrics ?? []).length === 0 ? (
            <p className="py-4 text-center text-xs text-slate-500 dark:text-slate-400">
              No API performance metrics recorded yet for this environment.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-100 text-[11px] text-slate-500 uppercase dark:border-[#182949]">
                  <tr>
                    <th className="py-2">Method</th>
                    <th className="py-2">Endpoint</th>
                    <th className="py-2">Status</th>
                    <th className="py-2">Latency</th>
                    <th className="py-2 text-right">Time</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-[#182949]">
                  {telemetry!.recentMetrics.map((m) => (
                    <tr key={m.id}>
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
                      <td className="py-2 text-right text-slate-400">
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
            <div className="flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 p-1 dark:border-[#182949] dark:bg-[#060d1b]">
              {environments.map((envItem) => (
                <button
                  key={envItem.id}
                  type="button"
                  onClick={() => setSelectedEnvId(envItem.id)}
                  className={`cursor-pointer rounded px-2.5 py-1 text-xs font-medium capitalize transition-colors ${
                    activeEnv?.id === envItem.id
                      ? "bg-[#2563eb] text-white"
                      : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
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
              className="rounded-md border border-slate-200 bg-slate-50/70 p-4 dark:border-[#182949] dark:bg-[#081226]"
            >
              <div className="mb-3 flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs font-semibold capitalize text-slate-900 dark:text-white">
                  <Activity className="h-4 w-4 text-blue-500" />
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
                  <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-400">
                    Health Check URL (Phase 4)
                  </label>
                  <input
                    type="url"
                    disabled={!canUpdate}
                    value={healthUrl}
                    onChange={(e) => setHealthUrl(e.target.value)}
                    placeholder="https://api.example.com/health"
                    className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-[#233a63] dark:bg-[#071124] dark:text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-400">
                    Check Interval (seconds)
                  </label>
                  <input
                    type="number"
                    min={15}
                    max={3600}
                    disabled={!canUpdate}
                    value={healthInterval}
                    onChange={(e) => setHealthInterval(Number(e.target.value))}
                    className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-[#233a63] dark:bg-[#071124] dark:text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-400">
                    Allowed Origins (comma-separated)
                  </label>
                  <input
                    type="text"
                    disabled={!canUpdate}
                    value={allowedOriginsInput}
                    onChange={(e) => setAllowedOriginsInput(e.target.value)}
                    placeholder="https://app.example.com"
                    className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-[#233a63] dark:bg-[#071124] dark:text-white"
                  />
                </div>
              </div>
            </form>

            {/* Credentials List */}
            <div>
              <div className="mb-3 flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-white">
                  <KeyRound className="h-4 w-4 text-blue-500" />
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
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Viewer accounts do not have permission to inspect application credentials.
                </p>
              ) : envCredentials.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  No credentials found for this environment.
                </p>
              ) : (
                <div className="overflow-x-auto rounded-md border border-slate-200 dark:border-[#182949]">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold tracking-wider text-slate-500 uppercase dark:border-[#182949] dark:bg-[#081226] dark:text-slate-400">
                      <tr>
                        <th className="px-4 py-2.5">Label</th>
                        <th className="px-4 py-2.5">Public Key</th>
                        <th className="px-4 py-2.5">Secret Key</th>
                        <th className="px-4 py-2.5">Status</th>
                        <th className="px-4 py-2.5 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-[#182949]">
                      {envCredentials.map((cred) => (
                        <tr key={cred.id}>
                          <td className="px-4 py-3 font-medium text-slate-900 dark:text-slate-100">
                            {cred.label}
                          </td>
                          <td className="px-4 py-3">
                            <code className="text-[11px] text-slate-700 dark:text-slate-300">
                              {cred.publicKey}
                            </code>
                          </td>
                          <td className="px-4 py-3">
                            <code className="text-[11px] text-slate-500 dark:text-slate-400">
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
                              <span className="text-[11px] text-slate-400">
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
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Management Webhook URL
                </label>
                <input
                  type="url"
                  value={mgmtWebhookUrl}
                  onChange={(e) => setMgmtWebhookUrl(e.target.value)}
                  placeholder="https://api.yourapp.com/adminex/user-actions"
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm dark:border-[#233a63] dark:bg-[#071124] dark:text-white"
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
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 px-4"
          onClick={() => setDeleteOpen(false)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="w-full max-w-md rounded-lg border border-slate-200 bg-white p-6 shadow-xl dark:border-[#233a63] dark:bg-[#0b162c]"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="text-base font-semibold text-rose-600 dark:text-rose-400">
              Delete Application Permanently
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              This will permanently delete <strong>{application.name}</strong>, all its
              environments, and all associated API credentials. Type{" "}
              <code>{application.name}</code> to confirm.
            </p>
            <input
              type="text"
              value={confirmDeleteName}
              onChange={(e) => setConfirmDeleteName(e.target.value)}
              placeholder={application.name}
              className="mt-3 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm dark:border-[#233a63] dark:bg-[#071124] dark:text-white"
            />
            <div className="mt-4 flex justify-end gap-2">
              <Button variant="secondary" size="sm" onClick={() => setDeleteOpen(false)}>
                Cancel
              </Button>
              <Button
                variant="primary"
                size="sm"
                className="bg-rose-600 hover:bg-rose-700 dark:bg-rose-600 dark:hover:bg-rose-700"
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
