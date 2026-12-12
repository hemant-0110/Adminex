import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  Loader2,
  Mail,
  Shield,
  Trash2,
  UserPlus,
  X,
} from "lucide-react";
import { useState, type FormEvent } from "react";
import { Badge } from "../components/ui/Badge";
import { Button } from "../components/ui/Button";
import { Card, CardBody, CardHeader } from "../components/ui/Card";
import { StatePanel } from "../components/ui/StatePanel";
import { ConnectedAppUsersPanel } from "../components/users/ConnectedAppUsersPanel";
import { useAuth } from "../context/AuthContext";
import { ApiClientError } from "../services/apiClient";
import {
  fetchWorkspaceInvitations,
  fetchWorkspaceMembers,
  inviteWorkspaceMember,
  removeWorkspaceMember,
  revokeWorkspaceInvitation,
  updateWorkspaceMemberRole,
} from "../services/workspaceService";
import type { WorkspaceRole } from "../types/api";

export function UsersAccessPage() {
  const { activeWorkspace, user, hasPermission, refreshAuthContext } = useAuth();
  const queryClient = useQueryClient();

  const workspaceId = activeWorkspace?.id;
  const canInvite = hasPermission("member:invite");
  const canUpdateRole = hasPermission("member:update_role");
  const canRemoveMember = hasPermission("member:remove");

  const [activeTab, setActiveTab] = useState<"app_users" | "workspace_team">("app_users");
  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<Exclude<WorkspaceRole, "owner">>("member");
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(
    null
  );

  const membersQuery = useQuery({
    queryKey: ["workspace", workspaceId, "members"],
    queryFn: () => fetchWorkspaceMembers(workspaceId!),
    enabled: Boolean(workspaceId),
  });

  const invitationsQuery = useQuery({
    queryKey: ["workspace", workspaceId, "invitations"],
    queryFn: () => fetchWorkspaceInvitations(workspaceId!),
    enabled: Boolean(workspaceId) && canInvite,
  });

  const invalidateWorkspaceData = async () => {
    await queryClient.invalidateQueries({ queryKey: ["workspace", workspaceId] });
  };

  const inviteMutation = useMutation({
    mutationFn: () =>
      inviteWorkspaceMember(workspaceId!, { email: inviteEmail, role: inviteRole }),
    onSuccess: async (res) => {
      setInviteEmail("");
      setInviteOpen(false);
      setFeedback({
        type: "success",
        text:
          res.emailDelivery.mode === "resend"
            ? `Invitation sent to ${res.invitation.email}.`
            : `Invitation created for ${res.invitation.email}. Check backend console logs for the invite link.`,
      });
      await invalidateWorkspaceData();
    },
    onError: (err) => {
      setFeedback({
        type: "error",
        text: err instanceof ApiClientError ? err.message : "Failed to invite member.",
      });
    },
  });

  const roleMutation = useMutation({
    mutationFn: ({ memberId, role }: { memberId: string; role: WorkspaceRole }) =>
      updateWorkspaceMemberRole(workspaceId!, memberId, role),
    onSuccess: async () => {
      setFeedback({ type: "success", text: "Member role updated." });
      await invalidateWorkspaceData();
      await refreshAuthContext();
    },
    onError: (err) => {
      setFeedback({
        type: "error",
        text: err instanceof ApiClientError ? err.message : "Failed to update role.",
      });
    },
  });

  const removeMutation = useMutation({
    mutationFn: (memberId: string) => removeWorkspaceMember(workspaceId!, memberId),
    onSuccess: async () => {
      setFeedback({ type: "success", text: "Member removed from workspace." });
      await invalidateWorkspaceData();
    },
    onError: (err) => {
      setFeedback({
        type: "error",
        text: err instanceof ApiClientError ? err.message : "Failed to remove member.",
      });
    },
  });

  const revokeInviteMutation = useMutation({
    mutationFn: (invitationId: string) => revokeWorkspaceInvitation(workspaceId!, invitationId),
    onSuccess: async () => {
      setFeedback({ type: "success", text: "Invitation revoked." });
      await invalidateWorkspaceData();
    },
    onError: (err) => {
      setFeedback({
        type: "error",
        text: err instanceof ApiClientError ? err.message : "Failed to revoke invitation.",
      });
    },
  });

  const handleInviteSubmit = (e: FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    inviteMutation.mutate();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-white">
              Users & Access Control
            </h1>
            <Badge variant="accent">Phase 1 · Workspace RBAC</Badge>
          </div>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Manage members, invitations, and server-enforced roles for{" "}
            <strong className="text-slate-700 dark:text-slate-200">
              {activeWorkspace?.name}
            </strong>
            .
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center rounded-md border border-slate-200 bg-white p-0.5 dark:border-[#233a63] dark:bg-[#0b162c]">
            <button
              type="button"
              onClick={() => setActiveTab("app_users")}
              className={`cursor-pointer rounded px-3 py-1.5 text-xs font-medium ${
                activeTab === "app_users"
                  ? "bg-[#2563eb] text-white"
                  : "text-slate-600 dark:text-slate-400"
              }`}
            >
              Connected App Users
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("workspace_team")}
              className={`cursor-pointer rounded px-3 py-1.5 text-xs font-medium ${
                activeTab === "workspace_team"
                  ? "bg-[#2563eb] text-white"
                  : "text-slate-600 dark:text-slate-400"
              }`}
            >
              Workspace Team
            </button>
          </div>

          {activeTab === "workspace_team" && canInvite ? (
            <Button variant="primary" size="sm" onClick={() => setInviteOpen(true)}>
              <UserPlus className="h-3.5 w-3.5" />
              <span>Invite Member</span>
            </Button>
          ) : null}
        </div>
      </div>

      {activeTab === "app_users" ? <ConnectedAppUsersPanel /> : (
        <>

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

      {/* Members Table */}
      <Card>
        <CardHeader
          title="Workspace Members"
          description="Only Adminex workspace members are shown here. Connected application users arrive in Phase 6."
        />
        {membersQuery.isLoading ? (
          <CardBody className="flex items-center gap-2 text-xs text-slate-500">
            <Loader2 className="h-4 w-4 animate-spin text-blue-500" />
            <span>Loading members...</span>
          </CardBody>
        ) : membersQuery.isError ? (
          <StatePanel
            tone="error"
            icon={AlertCircle}
            title="Could not load members"
            description="Failed to retrieve workspace memberships."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-100 bg-slate-50 text-[11px] font-semibold tracking-wider text-slate-500 uppercase dark:border-[#182949] dark:bg-[#081226] dark:text-slate-400">
                <tr>
                  <th className="px-5 py-3">Member</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3">Role</th>
                  <th className="px-5 py-3">Joined</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-[#182949]">
                {(membersQuery.data ?? []).map((member) => {
                  const isSelf = member.userId === user?.id;
                  const isOwner = member.role === "owner";
                  const canEditTarget =
                    canUpdateRole && !isOwner && !(activeWorkspace?.role === "admin" && isOwner);
                  const canDeleteTarget =
                    canRemoveMember &&
                    !isOwner &&
                    !(activeWorkspace?.role === "admin" && member.role === "admin" && !isSelf);

                  return (
                    <tr key={member.id}>
                      <td className="px-5 py-3.5">
                        <div className="font-medium text-slate-900 dark:text-slate-100">
                          {member.name}{" "}
                          {isSelf ? (
                            <span className="text-[11px] text-blue-500">(You)</span>
                          ) : null}
                        </div>
                        <div className="text-slate-500 dark:text-slate-400">{member.email}</div>
                      </td>
                      <td className="px-5 py-3.5">
                        <Badge
                          variant={
                            member.accountStatus === "active"
                              ? "success"
                              : member.accountStatus === "suspended"
                                ? "danger"
                                : "warning"
                          }
                        >
                          {member.accountStatus.replace("_", " ")}
                        </Badge>
                      </td>
                      <td className="px-5 py-3.5">
                        {canEditTarget ? (
                          <select
                            aria-label={`Role for ${member.name}`}
                            value={member.role}
                            disabled={roleMutation.isPending}
                            onChange={(e) =>
                              roleMutation.mutate({
                                memberId: member.id,
                                role: e.target.value as WorkspaceRole,
                              })
                            }
                            className="rounded border border-slate-300 bg-white px-2 py-1 text-xs capitalize text-slate-800 dark:border-[#233a63] dark:bg-[#071124] dark:text-slate-200"
                          >
                            {activeWorkspace?.role === "owner" ? (
                              <option value="owner">Owner (Transfer)</option>
                            ) : null}
                            <option value="admin">Admin</option>
                            <option value="member">Member</option>
                            <option value="viewer">Viewer</option>
                          </select>
                        ) : (
                          <Badge variant={isOwner ? "accent" : "neutral"} className="capitalize">
                            {member.role}
                          </Badge>
                        )}
                      </td>
                      <td className="px-5 py-3.5 text-slate-500 dark:text-slate-400">
                        {new Date(member.joinedAt).toLocaleDateString()}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        {canDeleteTarget ? (
                          <button
                            type="button"
                            onClick={() => removeMutation.mutate(member.id)}
                            disabled={removeMutation.isPending}
                            title="Remove member"
                            className="cursor-pointer rounded p-1.5 text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-500/10"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        ) : (
                          <span className="text-[11px] text-slate-400">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Pending Invitations */}
      {canInvite ? (
        <Card>
          <CardHeader
            title="Pending Invitations"
            description="Active invitations awaiting acceptance."
          />
          {(invitationsQuery.data ?? []).length === 0 ? (
            <StatePanel
              icon={Mail}
              title="No Pending Invitations"
              description="Invite teammates by email to collaborate inside this workspace."
            />
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-[#182949]">
              {(invitationsQuery.data ?? []).map((inv) => (
                <div
                  key={inv.id}
                  className="flex items-center justify-between gap-4 px-5 py-3.5 text-xs"
                >
                  <div>
                    <div className="font-medium text-slate-900 dark:text-slate-100">
                      {inv.email}
                    </div>
                    <div className="mt-0.5 text-slate-500 dark:text-slate-400">
                      Role: <span className="capitalize">{inv.role}</span> · Expires{" "}
                      {new Date(inv.expiresAt).toLocaleDateString()}
                    </div>
                  </div>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => revokeInviteMutation.mutate(inv.id)}
                    disabled={revokeInviteMutation.isPending}
                  >
                    Revoke
                  </Button>
                </div>
              ))}
            </div>
          )}
        </Card>
      ) : null}

      {/* Role Permissions Reference */}
      <Card>
        <CardHeader
          title="Role Permissions Matrix"
          description="Enforced server-side on all workspace API endpoints."
        />
        <CardBody className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              role: "Owner",
              summary: "Full workspace control, ownership transfer, and workspace deletion.",
            },
            {
              role: "Administrator",
              summary: "Update workspace settings, invite members, and manage non-owner roles.",
            },
            {
              role: "Member",
              summary: "View workspace overview, members, and upcoming operational tools.",
            },
            {
              role: "Viewer",
              summary: "Read-only access to workspace dashboards and member directory.",
            },
          ].map((item) => (
            <div
              key={item.role}
              className="rounded-md border border-slate-200 p-3 dark:border-[#182949]"
            >
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-white">
                <Shield className="h-3.5 w-3.5 text-blue-500" />
                <span>{item.role}</span>
              </div>
              <p className="mt-1 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                {item.summary}
              </p>
            </div>
          ))}
        </CardBody>
      </Card>

      {/* Invite Modal */}
      {inviteOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 px-4 backdrop-blur-[2px]"
          onClick={() => setInviteOpen(false)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="w-full max-w-md rounded-lg border border-slate-200 bg-white p-6 shadow-xl dark:border-[#233a63] dark:bg-[#0b162c]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Invite Workspace Member
              </h2>
              <button
                type="button"
                onClick={() => setInviteOpen(false)}
                className="cursor-pointer rounded p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-[#10203d]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleInviteSubmit} className="mt-4 space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Invitee email
                </label>
                <input
                  type="email"
                  required
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  placeholder="teammate@company.com"
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-blue-500 focus:outline-none dark:border-[#233a63] dark:bg-[#071124] dark:text-white"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Assigned role
                </label>
                <select
                  value={inviteRole}
                  onChange={(e) =>
                    setInviteRole(e.target.value as Exclude<WorkspaceRole, "owner">)
                  }
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none dark:border-[#233a63] dark:bg-[#071124] dark:text-white"
                >
                  <option value="admin">Administrator</option>
                  <option value="member">Member</option>
                  <option value="viewer">Viewer</option>
                </select>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="secondary" size="sm" onClick={() => setInviteOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" variant="primary" size="sm" disabled={inviteMutation.isPending}>
                  {inviteMutation.isPending ? "Sending..." : "Send Invitation"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
        </>
      )}
    </div>
  );
}
