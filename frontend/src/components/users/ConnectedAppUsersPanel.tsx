import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Ban,
  CheckCircle2,
  Eye,
  KeyRound,
  Loader2,
  RefreshCw,
  Search,
  Users,
  X,
} from "lucide-react";
import { useState } from "react";
import { useAuth } from "../../context/AuthContext";
import { ApiClientError } from "../../services/apiClient";
import {
  fetchExternalAppUserDetail,
  fetchExternalAppUsers,
  reactivateExternalAppUser,
  revokeExternalAppUserSessions,
  suspendExternalAppUser,
} from "../../services/appUserService";
import type { ExternalUserStatus } from "../../types/api";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";
import { Card, CardBody, CardHeader } from "../ui/Card";
import { StatePanel } from "../ui/StatePanel";

export function ConnectedAppUsersPanel() {
  const { activeWorkspace, hasPermission } = useAuth();
  const queryClient = useQueryClient();
  const workspaceId = activeWorkspace?.id;
  const canManageAppUsers = hasPermission("app_user:manage");

  const [search, setSearch] = useState("");
  const [appFilter, setAppFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState<ExternalUserStatus | "">("");
  const [page, setPage] = useState(1);
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [actionReason, setActionReason] = useState("");
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(
    null
  );

  const listQuery = useQuery({
    queryKey: ["workspace", workspaceId, "app-users", appFilter, statusFilter, search, page],
    queryFn: () =>
      fetchExternalAppUsers(workspaceId!, {
        applicationId: appFilter || undefined,
        status: statusFilter || undefined,
        search: search || undefined,
        page,
        limit: 10,
      }),
    enabled: Boolean(workspaceId),
  });

  const detailQuery = useQuery({
    queryKey: ["workspace", workspaceId, "app-user", selectedUserId],
    queryFn: () => fetchExternalAppUserDetail(workspaceId!, selectedUserId!),
    enabled: Boolean(workspaceId && selectedUserId),
  });

  const invalidate = async () => {
    await queryClient.invalidateQueries({ queryKey: ["workspace", workspaceId, "app-users"] });
    await queryClient.invalidateQueries({ queryKey: ["workspace", workspaceId, "app-user"] });
  };

  const suspendMutation = useMutation({
    mutationFn: () => suspendExternalAppUser(workspaceId!, selectedUserId!, actionReason),
    onSuccess: async () => {
      setActionReason("");
      setFeedback({ type: "success", text: "External application account suspended." });
      await invalidate();
    },
    onError: (err) => {
      setFeedback({
        type: "error",
        text: err instanceof ApiClientError ? err.message : "Failed to suspend account.",
      });
    },
  });

  const reactivateMutation = useMutation({
    mutationFn: () => reactivateExternalAppUser(workspaceId!, selectedUserId!, actionReason),
    onSuccess: async () => {
      setActionReason("");
      setFeedback({ type: "success", text: "External application account reactivated." });
      await invalidate();
    },
    onError: (err) => {
      setFeedback({
        type: "error",
        text: err instanceof ApiClientError ? err.message : "Failed to reactivate account.",
      });
    },
  });

  const revokeMutation = useMutation({
    mutationFn: () => revokeExternalAppUserSessions(workspaceId!, selectedUserId!, actionReason),
    onSuccess: async () => {
      setActionReason("");
      setFeedback({ type: "success", text: "External application sessions revoked." });
      await invalidate();
    },
    onError: (err) => {
      setFeedback({
        type: "error",
        text: err instanceof ApiClientError ? err.message : "Failed to revoke sessions.",
      });
    },
  });

  const data = listQuery.data;
  const detail = detailQuery.data;

  return (
    <div className="space-y-4">
      {/* Filters */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search by user name, email, or externalUserId..."
            className="w-full rounded-md border border-slate-200 bg-white py-2 pr-3 pl-9 text-xs text-slate-900 placeholder-slate-400 focus:border-blue-500 focus:outline-none dark:border-[#233a63] dark:bg-[#0b162c] dark:text-white"
          />
        </div>

        <select
          aria-label="Filter by connected application"
          value={appFilter}
          onChange={(e) => {
            setAppFilter(e.target.value);
            setPage(1);
          }}
          className="rounded-md border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 dark:border-[#233a63] dark:bg-[#0b162c] dark:text-slate-200"
        >
          <option value="">All Applications</option>
          {(data?.applications ?? []).map((app) => (
            <option key={app.id} value={app.id}>
              {app.name}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by account status"
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value as ExternalUserStatus | "");
            setPage(1);
          }}
          className="rounded-md border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 dark:border-[#233a63] dark:bg-[#0b162c] dark:text-slate-200"
        >
          <option value="">All Statuses</option>
          <option value="active">Active</option>
          <option value="suspended">Suspended</option>
          <option value="pending">Pending</option>
          <option value="disabled">Disabled</option>
        </select>

        <Button
          variant="secondary"
          size="sm"
          onClick={() => void listQuery.refetch()}
          disabled={listQuery.isFetching}
        >
          <RefreshCw className={`h-3.5 w-3.5 ${listQuery.isFetching ? "animate-spin" : ""}`} />
          <span>Refresh</span>
        </Button>
      </div>

      {/* Table */}
      <Card>
        <CardHeader
          title="Connected Application Users"
          description="App-scoped external identities reported via @adminex/sdk. Same emails across separate apps are never merged automatically."
        />
        {listQuery.isLoading ? (
          <CardBody className="flex items-center gap-2 text-xs text-slate-500">
            <Loader2 className="h-4 w-4 animate-spin text-blue-500" />
            <span>Loading connected application users...</span>
          </CardBody>
        ) : (data?.users ?? []).length === 0 ? (
          <StatePanel
            icon={Users}
            title="No Connected Application Users Synced Yet"
            description="Call adminex.identifyUser(...) from your connected applications or POST to /api/v1/ingest/users."
          />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-100 bg-slate-50 text-[11px] font-semibold tracking-wider text-slate-500 uppercase dark:border-[#182949] dark:bg-[#081226] dark:text-slate-400">
                  <tr>
                    <th className="px-5 py-3">User / External ID</th>
                    <th className="px-5 py-3">Application</th>
                    <th className="px-5 py-3">Status</th>
                    <th className="px-5 py-3">Registered</th>
                    <th className="px-5 py-3">Last Activity</th>
                    <th className="px-5 py-3 text-right">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-[#182949]">
                  {data!.users.map((u) => (
                    <tr key={u.id}>
                      <td className="px-5 py-3.5">
                        <div className="font-medium text-slate-900 dark:text-white">
                          {u.displayName}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {u.email ? `${u.email} · ` : ""}
                          <code>{u.externalUserId}</code>
                        </div>
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="font-medium text-slate-800 dark:text-slate-200">
                          {u.applicationName}
                        </div>
                        <div className="text-[11px] capitalize text-slate-500">{u.environment}</div>
                      </td>
                      <td className="px-5 py-3.5">
                        <Badge
                          variant={
                            u.status === "active"
                              ? "success"
                              : u.status === "suspended"
                                ? "danger"
                                : "warning"
                          }
                        >
                          {u.status}
                        </Badge>
                      </td>
                      <td className="px-5 py-3.5 text-slate-500 dark:text-slate-400">
                        {new Date(u.registeredAt).toLocaleDateString()}
                      </td>
                      <td className="px-5 py-3.5 text-slate-500 dark:text-slate-400">
                        {u.lastActivityAt
                          ? new Date(u.lastActivityAt).toLocaleString()
                          : "—"}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => {
                            setFeedback(null);
                            setSelectedUserId(u.id);
                          }}
                        >
                          <Eye className="h-3.5 w-3.5" />
                          <span>Inspect</span>
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {data!.pagination.totalPages > 1 ? (
              <div className="flex items-center justify-between border-t border-slate-100 px-5 py-3 text-xs text-slate-500 dark:border-[#182949]">
                <span>
                  Page {data!.pagination.page} of {data!.pagination.totalPages} (
                  {data!.pagination.total} users)
                </span>
                <div className="flex gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                  >
                    Previous
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={page >= data!.pagination.totalPages}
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

      {/* External User Detail Modal */}
      {selectedUserId ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 px-4 py-6 backdrop-blur-[2px]"
          onClick={() => setSelectedUserId(null)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-lg border border-slate-200 bg-white p-6 shadow-xl dark:border-[#233a63] dark:bg-[#0b162c]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  {detail?.user.displayName ?? "External User Details"}
                </h2>
                {detail ? (
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    {detail.user.applicationName} ({detail.user.environment}) · ID:{" "}
                    <code>{detail.user.externalUserId}</code>
                  </p>
                ) : null}
              </div>
              <button
                type="button"
                onClick={() => setSelectedUserId(null)}
                className="cursor-pointer rounded p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-[#10203d]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {feedback ? (
              <div
                className={`mt-4 rounded-md border px-3 py-2 text-xs ${
                  feedback.type === "success"
                    ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300"
                    : "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300"
                }`}
              >
                {feedback.text}
              </div>
            ) : null}

            {detailQuery.isLoading || !detail ? (
              <div className="flex items-center gap-2 py-8 text-xs text-slate-500">
                <Loader2 className="h-4 w-4 animate-spin text-blue-500" />
                <span>Loading user details...</span>
              </div>
            ) : (
              <div className="mt-5 space-y-5 text-xs">
                {/* Account Metadata */}
                <div>
                  <div className="mb-1.5 font-semibold text-slate-800 dark:text-slate-200">
                    Permitted Account Metadata
                  </div>
                  <pre className="overflow-x-auto rounded-md border border-slate-200 bg-slate-50 p-3 text-[11px] dark:border-[#182949] dark:bg-[#060d1b]">
                    {JSON.stringify(
                      {
                        email: detail.user.email,
                        status: detail.user.status,
                        sessionsRevokedAt: detail.user.sessionsRevokedAt,
                        metadata: detail.user.metadata,
                      },
                      null,
                      2
                    )}
                  </pre>
                </div>

                {/* Admin Management Actions */}
                {canManageAppUsers ? (
                  <div className="rounded-md border border-slate-200 bg-slate-50/70 p-4 dark:border-[#182949] dark:bg-[#081226]">
                    <div className="font-semibold text-slate-900 dark:text-white">
                      Audited Administrative Actions
                    </div>
                    {!detail.user.managementConfigured ? (
                      <p className="mt-1 text-slate-500 dark:text-slate-400">
                        Configure a Management Webhook URL on{" "}
                        <strong>{detail.user.applicationName}</strong> before executing remote
                        suspend, reactivate, or session revocation actions.
                      </p>
                    ) : (
                      <div className="mt-3 space-y-3">
                        <input
                          type="text"
                          value={actionReason}
                          onChange={(e) => setActionReason(e.target.value)}
                          placeholder="Optional audit reason (e.g. Compromised credentials)"
                          className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs dark:border-[#233a63] dark:bg-[#071124] dark:text-white"
                        />
                        <div className="flex flex-wrap gap-2">
                          {detail.user.status !== "suspended" ? (
                            <Button
                              variant="secondary"
                              size="sm"
                              className="text-rose-600 dark:text-rose-400"
                              onClick={() => suspendMutation.mutate()}
                              disabled={suspendMutation.isPending}
                            >
                              <Ban className="h-3.5 w-3.5" />
                              <span>Suspend Account</span>
                            </Button>
                          ) : (
                            <Button
                              variant="primary"
                              size="sm"
                              onClick={() => reactivateMutation.mutate()}
                              disabled={reactivateMutation.isPending}
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              <span>Reactivate Account</span>
                            </Button>
                          )}
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => revokeMutation.mutate()}
                            disabled={revokeMutation.isPending}
                          >
                            <KeyRound className="h-3.5 w-3.5" />
                            <span>Revoke App Sessions</span>
                          </Button>
                        </div>
                      </div>
                    )}
                  </div>
                ) : null}

                {/* User Activity History */}
                <div>
                  <div className="mb-1.5 font-semibold text-slate-800 dark:text-slate-200">
                    Recent Application Activity ({detail.recentEvents.length})
                  </div>
                  {detail.recentEvents.length === 0 ? (
                    <p className="text-slate-500">No user-attributed events recorded yet.</p>
                  ) : (
                    <div className="divide-y divide-slate-100 rounded-md border border-slate-200 dark:divide-[#182949] dark:border-[#182949]">
                      {detail.recentEvents.map((ev) => (
                        <div key={ev.id} className="flex items-center justify-between px-3 py-2">
                          <code>{ev.name}</code>
                          <span className="text-[11px] text-slate-400">
                            {new Date(ev.recordedAt).toLocaleString()}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Audit Action Log */}
                <div>
                  <div className="mb-1.5 font-semibold text-slate-800 dark:text-slate-200">
                    Management Action Audit Trail ({detail.adminActions.length})
                  </div>
                  {detail.adminActions.length === 0 ? (
                    <p className="text-slate-500">No administrative actions executed yet.</p>
                  ) : (
                    <div className="divide-y divide-slate-100 rounded-md border border-slate-200 dark:divide-[#182949] dark:border-[#182949]">
                      {detail.adminActions.map((act) => (
                        <div key={act.id} className="flex items-center justify-between px-3 py-2">
                          <div>
                            <span className="font-medium capitalize">
                              {act.action.replace("_", " ")}
                            </span>{" "}
                            by {act.actorName} (HTTP {act.webhookStatus})
                            {act.reason ? ` — ${act.reason}` : ""}
                          </div>
                          <span className="text-[11px] text-slate-400">
                            {new Date(act.createdAt).toLocaleString()}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
