import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  Bell,
  BellRing,
  CheckCheck,
  CheckCircle2,
  Clock,
  MessageSquarePlus,
  Plus,
  Send,
  ShieldAlert,
  Trash2,
  Webhook,
  X,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Badge } from "../components/ui/Badge";
import { Button } from "../components/ui/Button";
import { Card, CardBody, CardHeader } from "../components/ui/Card";
import { StatePanel } from "../components/ui/StatePanel";
import { useAuth } from "../context/AuthContext";
import {
  addIncidentNote,
  createIncident,
  createNotificationChannel,
  deleteNotificationChannel,
  fetchIncidents,
  fetchNotificationChannels,
  fetchNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  updateIncident,
} from "../services/incidentService";
import type {
  EnvironmentName,
  IncidentItem,
  IncidentSeverity,
  IncidentStatus,
  NotificationChannelType,
  NotificationSeverity,
} from "../types/api";

type PageTab = "incidents" | "notifications";

const INCIDENT_SEVERITY_BADGE: Record<
  IncidentSeverity,
  "neutral" | "accent" | "warning" | "danger"
> = {
  low: "neutral",
  medium: "accent",
  high: "warning",
  critical: "danger",
};

const NOTIFICATION_SEVERITY_BADGE: Record<NotificationSeverity, "danger" | "warning" | "accent"> = {
  critical: "danger",
  warning: "warning",
  info: "accent",
};

const STATUS_BADGE: Record<IncidentStatus, "danger" | "warning" | "accent" | "success"> = {
  open: "danger",
  investigating: "warning",
  identified: "accent",
  resolved: "success",
};

const CHANNEL_PLACEHOLDERS: Record<NotificationChannelType, string> = {
  email: "oncall@company.com",
  slack: "https://hooks.slack.com/services/...",
  discord: "https://discord.com/api/webhooks/...",
  webhook: "https://example.com/adminex-alerts",
};

export function IncidentsPage() {
  const { activeWorkspace, hasPermission } = useAuth();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const workspaceId = activeWorkspace?.id;
  const canManage = hasPermission("incident:manage");

  const initialTab: PageTab =
    searchParams.get("tab") === "notifications" ? "notifications" : "incidents";
  const [activeTab, setActiveTab] = useState<PageTab>(initialTab);

  useEffect(() => {
    const paramTab = searchParams.get("tab");
    if (paramTab === "notifications") {
      setActiveTab("notifications");
    } else if (paramTab === "incidents") {
      setActiveTab("incidents");
    }
  }, [searchParams]);

  // Incident filters & selection
  const [statusFilter, setStatusFilter] = useState<IncidentStatus | "">("");
  const [severityFilter, setSeverityFilter] = useState<IncidentSeverity | "">("");
  const [appFilter, setAppFilter] = useState("");
  const [selectedIncidentId, setSelectedIncidentId] = useState<string | null>(null);
  const [createModalOpen, setCreateModalOpen] = useState(false);

  // Create incident form state
  const [newTitle, setNewTitle] = useState("");
  const [newDescription, setNewDescription] = useState("");
  const [newSeverity, setNewSeverity] = useState<IncidentSeverity>("medium");
  const [newApplicationId, setNewApplicationId] = useState("");
  const [newEnvironment, setNewEnvironment] = useState<EnvironmentName>("production");
  const [newAssigneeId, setNewAssigneeId] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  // Triage & note state
  const [noteBody, setNoteBody] = useState("");
  const [resolutionDraft, setResolutionDraft] = useState("");

  // Notification & channel state
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [channelName, setChannelName] = useState("");
  const [channelType, setChannelType] = useState<NotificationChannelType>("webhook");
  const [channelTarget, setChannelTarget] = useState("");
  const [channelMinSeverity, setChannelMinSeverity] = useState<NotificationSeverity>("warning");
  const [channelError, setChannelError] = useState<string | null>(null);

  const incidentsQuery = useQuery({
    queryKey: ["workspace", workspaceId, "incidents", statusFilter, severityFilter, appFilter],
    queryFn: () =>
      fetchIncidents(workspaceId!, {
        status: statusFilter,
        severity: severityFilter,
        applicationId: appFilter || undefined,
      }),
    enabled: Boolean(workspaceId),
  });

  const notificationsQuery = useQuery({
    queryKey: ["workspace", workspaceId, "notifications", unreadOnly ? "unread" : "all"],
    queryFn: () => fetchNotifications(workspaceId!, unreadOnly),
    enabled: Boolean(workspaceId),
  });

  const channelsQuery = useQuery({
    queryKey: ["workspace", workspaceId, "notification-channels"],
    queryFn: () => fetchNotificationChannels(workspaceId!),
    enabled: Boolean(workspaceId),
  });

  const incidents = useMemo(
    () => incidentsQuery.data?.incidents ?? [],
    [incidentsQuery.data?.incidents]
  );
  const applications = incidentsQuery.data?.applications ?? [];
  const members = incidentsQuery.data?.members ?? [];

  const selectedIncident: IncidentItem | null = useMemo(() => {
    if (incidents.length === 0) return null;
    if (selectedIncidentId) {
      const found = incidents.find((item) => item.id === selectedIncidentId);
      if (found) return found;
    }
    return incidents[0];
  }, [incidents, selectedIncidentId]);

  useEffect(() => {
    setResolutionDraft(selectedIncident?.resolutionSummary ?? "");
  }, [selectedIncident?.id, selectedIncident?.resolutionSummary]);

  const invalidateIncidentRelated = () => {
    void queryClient.invalidateQueries({ queryKey: ["workspace", workspaceId, "incidents"] });
    void queryClient.invalidateQueries({ queryKey: ["workspace", workspaceId, "notifications"] });
    void queryClient.invalidateQueries({ queryKey: ["workspace", workspaceId, "overview"] });
  };

  const createIncidentMutation = useMutation({
    mutationFn: () =>
      createIncident(workspaceId!, {
        title: newTitle.trim(),
        description: newDescription.trim(),
        severity: newSeverity,
        applicationId: newApplicationId || undefined,
        environment: newApplicationId ? newEnvironment : undefined,
        assigneeId: newAssigneeId || undefined,
      }),
    onSuccess: (res) => {
      setCreateModalOpen(false);
      setNewTitle("");
      setNewDescription("");
      setNewSeverity("medium");
      setNewApplicationId("");
      setNewAssigneeId("");
      setFormError(null);
      setSelectedIncidentId(res.incident.id);
      invalidateIncidentRelated();
    },
    onError: (err: Error) => {
      setFormError(err.message || "Failed to create incident.");
    },
  });

  const updateIncidentMutation = useMutation({
    mutationFn: (payload: {
      incidentId: string;
      status?: IncidentStatus;
      severity?: IncidentSeverity;
      assigneeId?: string | null;
      resolutionSummary?: string;
    }) => {
      const { incidentId, ...rest } = payload;
      return updateIncident(workspaceId!, incidentId, rest);
    },
    onSuccess: () => {
      invalidateIncidentRelated();
    },
  });

  const addNoteMutation = useMutation({
    mutationFn: ({ incidentId, body }: { incidentId: string; body: string }) =>
      addIncidentNote(workspaceId!, incidentId, body),
    onSuccess: () => {
      setNoteBody("");
      invalidateIncidentRelated();
    },
  });

  const markReadMutation = useMutation({
    mutationFn: (notificationId: string) => markNotificationRead(workspaceId!, notificationId),
    onSuccess: () => {
      invalidateIncidentRelated();
    },
  });

  const markAllReadMutation = useMutation({
    mutationFn: () => markAllNotificationsRead(workspaceId!),
    onSuccess: () => {
      invalidateIncidentRelated();
    },
  });

  const createChannelMutation = useMutation({
    mutationFn: () =>
      createNotificationChannel(workspaceId!, {
        name: channelName.trim(),
        type: channelType,
        target: channelTarget.trim(),
        minSeverity: channelMinSeverity,
      }),
    onSuccess: () => {
      setChannelName("");
      setChannelTarget("");
      setChannelError(null);
      void queryClient.invalidateQueries({
        queryKey: ["workspace", workspaceId, "notification-channels"],
      });
    },
    onError: (err: Error) => {
      setChannelError(err.message || "Failed to add notification channel.");
    },
  });

  const deleteChannelMutation = useMutation({
    mutationFn: (channelId: string) => deleteNotificationChannel(workspaceId!, channelId),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: ["workspace", workspaceId, "notification-channels"],
      });
    },
  });

  const activeCount = incidents.filter((i) => i.status !== "resolved").length;
  const criticalActiveCount = incidents.filter(
    (i) => i.status !== "resolved" && i.severity === "critical"
  ).length;
  const resolvedCount = incidents.filter((i) => i.status === "resolved").length;
  const unreadNotificationsCount = notificationsQuery.data?.unreadCount ?? 0;

  const switchTab = (tab: PageTab) => {
    setActiveTab(tab);
    setSearchParams({ tab });
  };

  if (!workspaceId) {
    return (
      <StatePanel
        icon={ShieldAlert}
        title="No Active Workspace"
        description="Select or create a workspace to manage incidents and notifications."
      />
    );
  }

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-white">
            Incidents &amp; Alerting
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Track live operational incidents, triage assignments, and external notification
            pipelines across connected applications.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {canManage ? (
            <Button variant="primary" size="sm" onClick={() => setCreateModalOpen(true)}>
              <Plus className="h-3.5 w-3.5" />
              Create Incident
            </Button>
          ) : null}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card>
          <CardBody>
            <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
              <span>Active Incidents</span>
              <ShieldAlert className="h-4 w-4 text-blue-500" />
            </div>
            <div className="mt-2 flex items-baseline justify-between">
              <span className="text-2xl font-semibold text-slate-900 dark:text-white">
                {activeCount}
              </span>
              <Badge variant={activeCount > 0 ? "warning" : "success"}>
                {activeCount > 0 ? "In Progress" : "Clear"}
              </Badge>
            </div>
          </CardBody>
        </Card>

        <Card>
          <CardBody>
            <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
              <span>Critical Active</span>
              <AlertTriangle className="h-4 w-4 text-rose-500" />
            </div>
            <div className="mt-2 flex items-baseline justify-between">
              <span className="text-2xl font-semibold text-slate-900 dark:text-white">
                {criticalActiveCount}
              </span>
              <Badge variant={criticalActiveCount > 0 ? "danger" : "neutral"}>P1 Severity</Badge>
            </div>
          </CardBody>
        </Card>

        <Card>
          <CardBody>
            <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
              <span>Resolved Incidents</span>
              <CheckCircle2 className="h-4 w-4 text-emerald-500" />
            </div>
            <div className="mt-2 flex items-baseline justify-between">
              <span className="text-2xl font-semibold text-slate-900 dark:text-white">
                {resolvedCount}
              </span>
              <Badge variant="success">Audited</Badge>
            </div>
          </CardBody>
        </Card>

        <Card>
          <CardBody>
            <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
              <span>Unread Notifications</span>
              <BellRing className="h-4 w-4 text-blue-500" />
            </div>
            <div className="mt-2 flex items-baseline justify-between">
              <span className="text-2xl font-semibold text-slate-900 dark:text-white">
                {unreadNotificationsCount}
              </span>
              <Badge variant={unreadNotificationsCount > 0 ? "danger" : "neutral"}>
                {channelsQuery.data?.channels.length ?? 0} channels
              </Badge>
            </div>
          </CardBody>
        </Card>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-200 dark:border-[#182949]">
        <button
          type="button"
          onClick={() => switchTab("incidents")}
          className={`cursor-pointer border-b-2 px-3 py-2 text-xs font-semibold transition-colors ${
            activeTab === "incidents"
              ? "border-blue-600 text-blue-600 dark:border-blue-400 dark:text-blue-400"
              : "border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
          }`}
        >
          Incidents ({incidents.length})
        </button>
        <button
          type="button"
          onClick={() => switchTab("notifications")}
          className={`cursor-pointer border-b-2 px-3 py-2 text-xs font-semibold transition-colors ${
            activeTab === "notifications"
              ? "border-blue-600 text-blue-600 dark:border-blue-400 dark:text-blue-400"
              : "border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
          }`}
        >
          Notifications &amp; Delivery Channels ({unreadNotificationsCount} unread)
        </button>
      </div>

      {activeTab === "incidents" ? (
        <div className="space-y-4">
          {/* Filters */}
          <Card>
            <CardBody className="flex flex-wrap items-center gap-3">
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as IncidentStatus | "")}
                aria-label="Filter by status"
                className="h-8 rounded-md border border-slate-200 bg-white px-2.5 text-xs text-slate-700 dark:border-[#233a63] dark:bg-[#071124] dark:text-slate-200"
              >
                <option value="">All Statuses</option>
                <option value="open">Open</option>
                <option value="investigating">Investigating</option>
                <option value="identified">Identified</option>
                <option value="resolved">Resolved</option>
              </select>

              <select
                value={severityFilter}
                onChange={(e) => setSeverityFilter(e.target.value as IncidentSeverity | "")}
                aria-label="Filter by severity"
                className="h-8 rounded-md border border-slate-200 bg-white px-2.5 text-xs text-slate-700 dark:border-[#233a63] dark:bg-[#071124] dark:text-slate-200"
              >
                <option value="">All Severities</option>
                <option value="critical">Critical</option>
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>

              <select
                value={appFilter}
                onChange={(e) => setAppFilter(e.target.value)}
                aria-label="Filter by application"
                className="h-8 rounded-md border border-slate-200 bg-white px-2.5 text-xs text-slate-700 dark:border-[#233a63] dark:bg-[#071124] dark:text-slate-200"
              >
                <option value="">All Applications</option>
                {applications.map((app) => (
                  <option key={app.id} value={app.id}>
                    {app.name}
                  </option>
                ))}
              </select>
            </CardBody>
          </Card>

          {incidentsQuery.isLoading ? (
            <Card>
              <CardBody className="space-y-3">
                <div className="h-12 animate-pulse rounded bg-slate-100 dark:bg-[#10203d]" />
                <div className="h-12 animate-pulse rounded bg-slate-100 dark:bg-[#10203d]" />
              </CardBody>
            </Card>
          ) : incidents.length === 0 ? (
            <Card>
              <StatePanel
                icon={CheckCircle2}
                title="No Incidents Match Your Filters"
                description="When health probes detect downtime, alert rules breach, or you report an issue manually, incidents appear here for triage."
              />
            </Card>
          ) : (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
              {/* Incident List */}
              <Card className="lg:col-span-2">
                <CardHeader
                  title="Incident Queue"
                  description="Click any incident to inspect notes and update lifecycle state"
                />
                <div className="divide-y divide-slate-100 dark:divide-[#182949]">
                  {incidents.map((incident) => {
                    const isSelected = selectedIncident?.id === incident.id;
                    return (
                      <button
                        key={incident.id}
                        type="button"
                        onClick={() => setSelectedIncidentId(incident.id)}
                        className={`w-full cursor-pointer px-4 py-3.5 text-left transition-colors ${
                          isSelected
                            ? "bg-blue-50/70 dark:bg-blue-500/10"
                            : "hover:bg-slate-50 dark:hover:bg-[#0f1d38]"
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <Badge variant={STATUS_BADGE[incident.status]}>{incident.status}</Badge>
                          <Badge variant={INCIDENT_SEVERITY_BADGE[incident.severity]}>
                            {incident.severity}
                          </Badge>
                        </div>
                        <div className="mt-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {incident.title}
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                          <span>
                            {incident.applicationName}
                            {incident.environment ? ` (${incident.environment})` : ""}
                          </span>
                          <span>·</span>
                          <span>Source: {incident.source.replace("_", " ")}</span>
                          {incident.assignee ? (
                            <>
                              <span>·</span>
                              <span>Assignee: {incident.assignee.name}</span>
                            </>
                          ) : null}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </Card>

              {/* Selected Incident Detail */}
              {selectedIncident ? (
                <Card className="lg:col-span-3">
                  <CardHeader
                    title={selectedIncident.title}
                    description={`Opened ${new Date(selectedIncident.createdAt).toLocaleString()} · Source: ${selectedIncident.source.replace("_", " ")}`}
                    action={
                      <div className="flex items-center gap-2">
                        <Badge variant={INCIDENT_SEVERITY_BADGE[selectedIncident.severity]}>
                          {selectedIncident.severity}
                        </Badge>
                        <Badge variant={STATUS_BADGE[selectedIncident.status]}>
                          {selectedIncident.status}
                        </Badge>
                      </div>
                    }
                  />
                  <CardBody className="space-y-5">
                    {selectedIncident.description ? (
                      <p className="rounded-md border border-slate-100 bg-slate-50 px-3 py-2.5 text-xs leading-relaxed text-slate-700 dark:border-[#182949] dark:bg-[#071124] dark:text-slate-300">
                        {selectedIncident.description}
                      </p>
                    ) : null}

                    {/* Triage Controls */}
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                      <div>
                        <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                          Status
                        </label>
                        <select
                          value={selectedIncident.status}
                          disabled={!canManage || updateIncidentMutation.isPending}
                          onChange={(e) =>
                            updateIncidentMutation.mutate({
                              incidentId: selectedIncident.id,
                              status: e.target.value as IncidentStatus,
                            })
                          }
                          className="mt-1 h-8 w-full rounded-md border border-slate-200 bg-white px-2 text-xs text-slate-800 disabled:opacity-60 dark:border-[#233a63] dark:bg-[#071124] dark:text-slate-200"
                        >
                          <option value="open">open</option>
                          <option value="investigating">investigating</option>
                          <option value="identified">identified</option>
                          <option value="resolved">resolved</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                          Severity
                        </label>
                        <select
                          value={selectedIncident.severity}
                          disabled={!canManage || updateIncidentMutation.isPending}
                          onChange={(e) =>
                            updateIncidentMutation.mutate({
                              incidentId: selectedIncident.id,
                              severity: e.target.value as IncidentSeverity,
                            })
                          }
                          className="mt-1 h-8 w-full rounded-md border border-slate-200 bg-white px-2 text-xs text-slate-800 disabled:opacity-60 dark:border-[#233a63] dark:bg-[#071124] dark:text-slate-200"
                        >
                          <option value="low">low</option>
                          <option value="medium">medium</option>
                          <option value="high">high</option>
                          <option value="critical">critical</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                          Assignee
                        </label>
                        <select
                          value={selectedIncident.assignee?.id ?? ""}
                          disabled={!canManage || updateIncidentMutation.isPending}
                          onChange={(e) =>
                            updateIncidentMutation.mutate({
                              incidentId: selectedIncident.id,
                              assigneeId: e.target.value || null,
                            })
                          }
                          className="mt-1 h-8 w-full rounded-md border border-slate-200 bg-white px-2 text-xs text-slate-800 disabled:opacity-60 dark:border-[#233a63] dark:bg-[#071124] dark:text-slate-200"
                        >
                          <option value="">Unassigned</option>
                          {members.map((member) => (
                            <option key={member.id} value={member.id}>
                              {member.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    {/* Resolution Summary */}
                    <div className="space-y-1.5">
                      <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        Resolution Summary
                      </label>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={resolutionDraft}
                          onChange={(e) => setResolutionDraft(e.target.value)}
                          disabled={!canManage}
                          placeholder="Root cause and mitigation steps..."
                          className="h-8 flex-1 rounded-md border border-slate-200 bg-white px-2.5 text-xs text-slate-800 disabled:opacity-60 dark:border-[#233a63] dark:bg-[#071124] dark:text-slate-200"
                        />
                        {canManage ? (
                          <Button
                            variant="secondary"
                            size="sm"
                            disabled={updateIncidentMutation.isPending}
                            onClick={() =>
                              updateIncidentMutation.mutate({
                                incidentId: selectedIncident.id,
                                status: "resolved",
                                resolutionSummary: resolutionDraft.trim(),
                              })
                            }
                          >
                            Resolve &amp; Save
                          </Button>
                        ) : null}
                      </div>
                    </div>

                    {/* Investigation Notes */}
                    <div className="space-y-2.5 border-t border-slate-100 pt-4 dark:border-[#182949]">
                      <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                        Investigation Notes ({selectedIncident.notes.length})
                      </div>

                      {selectedIncident.notes.length > 0 ? (
                        <div className="space-y-2">
                          {selectedIncident.notes.map((note, idx) => (
                            <div
                              key={note._id ?? `${note.createdAt}-${idx}`}
                              className="rounded-md border border-slate-100 bg-slate-50 px-3 py-2 text-xs dark:border-[#182949] dark:bg-[#071124]"
                            >
                              <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                                <span className="font-semibold text-slate-700 dark:text-slate-200">
                                  {note.authorName}
                                </span>
                                <span>{new Date(note.createdAt).toLocaleString()}</span>
                              </div>
                              <p className="mt-1 text-slate-700 dark:text-slate-300">{note.body}</p>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          No investigation notes yet.
                        </p>
                      )}

                      {canManage ? (
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            if (!noteBody.trim()) return;
                            addNoteMutation.mutate({
                              incidentId: selectedIncident.id,
                              body: noteBody.trim(),
                            });
                          }}
                          className="flex gap-2"
                        >
                          <input
                            type="text"
                            value={noteBody}
                            onChange={(e) => setNoteBody(e.target.value)}
                            placeholder="Add an investigation note or status update..."
                            className="h-8 flex-1 rounded-md border border-slate-200 bg-white px-2.5 text-xs text-slate-800 dark:border-[#233a63] dark:bg-[#071124] dark:text-slate-200"
                          />
                          <Button
                            type="submit"
                            variant="primary"
                            size="sm"
                            disabled={!noteBody.trim() || addNoteMutation.isPending}
                          >
                            <MessageSquarePlus className="h-3.5 w-3.5" />
                            Add Note
                          </Button>
                        </form>
                      ) : null}
                    </div>

                    {/* Audit Timeline */}
                    <div className="space-y-2 border-t border-slate-100 pt-4 dark:border-[#182949]">
                      <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                        Incident History
                      </div>
                      <div className="space-y-1.5">
                        {selectedIncident.timeline.map((entry, idx) => (
                          <div
                            key={entry._id ?? `${entry.createdAt}-${idx}`}
                            className="flex items-center justify-between gap-3 text-[11px] text-slate-500 dark:text-slate-400"
                          >
                            <span className="truncate">
                              <strong className="text-slate-700 dark:text-slate-200">
                                {entry.actorName}
                              </strong>{" "}
                              — {entry.event}
                            </span>
                            <span className="inline-flex shrink-0 items-center gap-1">
                              <Clock className="h-3 w-3" />
                              {new Date(entry.createdAt).toLocaleString()}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </CardBody>
                </Card>
              ) : null}
            </div>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          {/* Notifications Feed */}
          <Card className="lg:col-span-2">
            <CardHeader
              title="Notification Feed"
              description="In-app operational alerts triggered by probes, thresholds, and incidents"
              action={
                <div className="flex items-center gap-2">
                  <label className="flex cursor-pointer items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
                    <input
                      type="checkbox"
                      checked={unreadOnly}
                      onChange={(e) => setUnreadOnly(e.target.checked)}
                    />
                    Unread only
                  </label>
                  {unreadNotificationsCount > 0 ? (
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={markAllReadMutation.isPending}
                      onClick={() => markAllReadMutation.mutate()}
                    >
                      <CheckCheck className="h-3.5 w-3.5" />
                      Mark all read
                    </Button>
                  ) : null}
                </div>
              }
            />

            {notificationsQuery.isLoading ? (
              <CardBody className="space-y-3">
                <div className="h-12 animate-pulse rounded bg-slate-100 dark:bg-[#10203d]" />
              </CardBody>
            ) : notificationsQuery.data && notificationsQuery.data.notifications.length > 0 ? (
              <div className="divide-y divide-slate-100 dark:divide-[#182949]">
                {notificationsQuery.data.notifications.map((note) => (
                  <div
                    key={note.id}
                    className={`flex items-start justify-between gap-4 px-5 py-3.5 ${
                      note.isRead ? "opacity-75" : "bg-blue-50/40 dark:bg-blue-500/5"
                    }`}
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {note.title}
                        </span>
                        <Badge variant={NOTIFICATION_SEVERITY_BADGE[note.severity]}>
                          {note.severity}
                        </Badge>
                        <Badge variant="neutral">{note.category}</Badge>
                        {!note.isRead ? <Badge variant="accent">Unread</Badge> : null}
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-300">{note.message}</p>
                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
                        <span>{new Date(note.createdAt).toLocaleString()}</span>
                        {note.channelsDelivered.length > 0 ? (
                          <span>· Dispatched via {note.channelsDelivered.join(", ")}</span>
                        ) : null}
                      </div>
                    </div>

                    {!note.isRead ? (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => markReadMutation.mutate(note.id)}
                      >
                        Mark read
                      </Button>
                    ) : null}
                  </div>
                ))}
              </div>
            ) : (
              <StatePanel
                icon={Bell}
                title="No Notifications"
                description="Alerts from health check outages, response latency thresholds, and incident transitions appear here."
              />
            )}
          </Card>

          {/* Delivery Channels */}
          <Card>
            <CardHeader
              title="Delivery Channels"
              description="Dispatch critical/warning alerts to Email, Slack, Discord, or custom Webhooks"
            />
            <CardBody className="space-y-4">
              {canManage ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    setChannelError(null);
                    if (!channelName.trim() || !channelTarget.trim()) {
                      setChannelError("Channel name and destination are required.");
                      return;
                    }
                    createChannelMutation.mutate();
                  }}
                  className="space-y-2.5 rounded-md border border-slate-100 bg-slate-50 p-3 dark:border-[#182949] dark:bg-[#071124]"
                >
                  <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                    Add Notification Channel
                  </div>
                  <input
                    type="text"
                    value={channelName}
                    onChange={(e) => setChannelName(e.target.value)}
                    placeholder="e.g. SRE Slack Alerts"
                    className="h-8 w-full rounded-md border border-slate-200 bg-white px-2.5 text-xs text-slate-800 dark:border-[#233a63] dark:bg-[#0b162c] dark:text-slate-200"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={channelType}
                      onChange={(e) => setChannelType(e.target.value as NotificationChannelType)}
                      className="h-8 rounded-md border border-slate-200 bg-white px-2 text-xs text-slate-800 dark:border-[#233a63] dark:bg-[#0b162c] dark:text-slate-200"
                    >
                      <option value="webhook">Webhook</option>
                      <option value="email">Email</option>
                      <option value="slack">Slack</option>
                      <option value="discord">Discord</option>
                    </select>
                    <select
                      value={channelMinSeverity}
                      onChange={(e) =>
                        setChannelMinSeverity(e.target.value as NotificationSeverity)
                      }
                      className="h-8 rounded-md border border-slate-200 bg-white px-2 text-xs text-slate-800 dark:border-[#233a63] dark:bg-[#0b162c] dark:text-slate-200"
                    >
                      <option value="info">Min: info</option>
                      <option value="warning">Min: warning</option>
                      <option value="critical">Min: critical</option>
                    </select>
                  </div>
                  <input
                    type="text"
                    value={channelTarget}
                    onChange={(e) => setChannelTarget(e.target.value)}
                    placeholder={CHANNEL_PLACEHOLDERS[channelType]}
                    className="h-8 w-full rounded-md border border-slate-200 bg-white px-2.5 text-xs text-slate-800 dark:border-[#233a63] dark:bg-[#0b162c] dark:text-slate-200"
                  />
                  {channelError ? (
                    <p className="text-[11px] text-rose-600 dark:text-rose-400">{channelError}</p>
                  ) : null}
                  <Button
                    type="submit"
                    variant="primary"
                    size="sm"
                    className="w-full"
                    disabled={createChannelMutation.isPending}
                  >
                    <Send className="h-3.5 w-3.5" />
                    Add Channel
                  </Button>
                </form>
              ) : null}

              <div className="space-y-2">
                {channelsQuery.data && channelsQuery.data.channels.length > 0 ? (
                  channelsQuery.data.channels.map((ch) => (
                    <div
                      key={ch.id}
                      className="rounded-md border border-slate-100 p-3 dark:border-[#182949]"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100">
                            <Webhook className="h-3.5 w-3.5 text-blue-500" />
                            <span className="truncate">{ch.name}</span>
                          </div>
                          <div className="mt-1 truncate text-[11px] text-slate-500 dark:text-slate-400">
                            {ch.type.toUpperCase()} · {ch.target}
                          </div>
                          <div className="mt-1 flex items-center gap-2 text-[10px] text-slate-400">
                            <Badge variant={NOTIFICATION_SEVERITY_BADGE[ch.minSeverity]}>
                              min: {ch.minSeverity}
                            </Badge>
                            {ch.lastDispatchedAt ? (
                              <span>
                                Last sent {new Date(ch.lastDispatchedAt).toLocaleString()}
                              </span>
                            ) : null}
                          </div>
                          {ch.lastError ? (
                            <p className="mt-1 text-[11px] text-rose-500">
                              Last error: {ch.lastError}
                            </p>
                          ) : null}
                        </div>

                        {canManage ? (
                          <button
                            type="button"
                            onClick={() => deleteChannelMutation.mutate(ch.id)}
                            aria-label={`Delete channel ${ch.name}`}
                            className="cursor-pointer rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/10"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        ) : null}
                      </div>
                    </div>
                  ))
                ) : (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    No external channels configured yet. All alerts remain visible in-app.
                  </p>
                )}
              </div>
            </CardBody>
          </Card>
        </div>
      )}

      {/* Create Incident Modal */}
      {createModalOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-lg border border-slate-200 bg-white p-5 shadow-xl dark:border-[#233a63] dark:bg-[#0b162c]">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-[#182949]">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Create Operational Incident
              </h2>
              <button
                type="button"
                onClick={() => setCreateModalOpen(false)}
                className="cursor-pointer rounded p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-[#10203d]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                setFormError(null);
                if (!newTitle.trim()) {
                  setFormError("Incident title is required.");
                  return;
                }
                createIncidentMutation.mutate();
              }}
              className="mt-4 space-y-3"
            >
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Incident Title
                </label>
                <input
                  type="text"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="e.g. Elevated 502 responses on checkout gateway"
                  className="mt-1 h-9 w-full rounded-md border border-slate-200 bg-white px-3 text-xs text-slate-900 dark:border-[#233a63] dark:bg-[#071124] dark:text-slate-100"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Severity
                  </label>
                  <select
                    value={newSeverity}
                    onChange={(e) => setNewSeverity(e.target.value as IncidentSeverity)}
                    className="mt-1 h-9 w-full rounded-md border border-slate-200 bg-white px-2.5 text-xs text-slate-900 dark:border-[#233a63] dark:bg-[#071124] dark:text-slate-100"
                  >
                    <option value="critical">critical</option>
                    <option value="high">high</option>
                    <option value="medium">medium</option>
                    <option value="low">low</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Assignee
                  </label>
                  <select
                    value={newAssigneeId}
                    onChange={(e) => setNewAssigneeId(e.target.value)}
                    className="mt-1 h-9 w-full rounded-md border border-slate-200 bg-white px-2.5 text-xs text-slate-900 dark:border-[#233a63] dark:bg-[#071124] dark:text-slate-100"
                  >
                    <option value="">Unassigned</option>
                    {members.map((member) => (
                      <option key={member.id} value={member.id}>
                        {member.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Affected Application
                  </label>
                  <select
                    value={newApplicationId}
                    onChange={(e) => setNewApplicationId(e.target.value)}
                    className="mt-1 h-9 w-full rounded-md border border-slate-200 bg-white px-2.5 text-xs text-slate-900 dark:border-[#233a63] dark:bg-[#071124] dark:text-slate-100"
                  >
                    <option value="">Workspace-wide</option>
                    {applications.map((app) => (
                      <option key={app.id} value={app.id}>
                        {app.name}
                      </option>
                    ))}
                  </select>
                </div>

                {newApplicationId ? (
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                      Environment
                    </label>
                    <select
                      value={newEnvironment}
                      onChange={(e) => setNewEnvironment(e.target.value as EnvironmentName)}
                      className="mt-1 h-9 w-full rounded-md border border-slate-200 bg-white px-2.5 text-xs text-slate-900 dark:border-[#233a63] dark:bg-[#071124] dark:text-slate-100"
                    >
                      <option value="production">production</option>
                      <option value="staging">staging</option>
                      <option value="development">development</option>
                    </select>
                  </div>
                ) : null}
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Description &amp; Impact
                </label>
                <textarea
                  rows={3}
                  value={newDescription}
                  onChange={(e) => setNewDescription(e.target.value)}
                  placeholder="Observed symptoms, affected endpoints, and customer impact..."
                  className="mt-1 w-full rounded-md border border-slate-200 bg-white p-2.5 text-xs text-slate-900 dark:border-[#233a63] dark:bg-[#071124] dark:text-slate-100"
                />
              </div>

              {formError ? (
                <p className="text-xs text-rose-600 dark:text-rose-400">{formError}</p>
              ) : null}

              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setCreateModalOpen(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  disabled={createIncidentMutation.isPending}
                >
                  Create Incident
                </Button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}
