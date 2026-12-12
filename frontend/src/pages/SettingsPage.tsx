import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Laptop, Loader2, LogOut, Trash2 } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { Badge } from "../components/ui/Badge";
import { BillingPortalPanel } from "../components/billing/BillingPortalPanel";
import { Button } from "../components/ui/Button";
import { Card, CardBody, CardHeader } from "../components/ui/Card";
import { useAuth } from "../context/AuthContext";
import { ApiClientError } from "../services/apiClient";
import {
  listActiveSessions,
  revokeSession,
  updateProfile,
} from "../services/authService";
import { deleteWorkspace, updateWorkspace } from "../services/workspaceService";
import type { WorkspaceType } from "../types/api";

export function SettingsPage() {
  const {
    user,
    workspaces,
    activeWorkspace,
    refreshAuthContext,
    logoutAll,
    hasPermission,
  } = useAuth();
  const queryClient = useQueryClient();

  const [profileName, setProfileName] = useState(user?.name ?? "");
  const [avatarUrl, setAvatarUrl] = useState(user?.avatarUrl ?? "");
  const [profileMsg, setProfileMsg] = useState<string | null>(null);

  const [wsName, setWsName] = useState(activeWorkspace?.name ?? "");
  const [wsType, setWsType] = useState<WorkspaceType>(activeWorkspace?.type ?? "personal");
  const [wsMsg, setWsMsg] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    setProfileName(user?.name ?? "");
    setAvatarUrl(user?.avatarUrl ?? "");
  }, [user]);

  useEffect(() => {
    setWsName(activeWorkspace?.name ?? "");
    setWsType(activeWorkspace?.type ?? "personal");
    setConfirmDelete(false);
  }, [activeWorkspace]);

  const sessionsQuery = useQuery({
    queryKey: ["auth", "sessions"],
    queryFn: listActiveSessions,
  });

  const profileMutation = useMutation({
    mutationFn: () =>
      updateProfile({
        name: profileName,
        avatarUrl: avatarUrl.trim() ? avatarUrl.trim() : null,
      }),
    onSuccess: async () => {
      setProfileMsg("Profile updated.");
      await refreshAuthContext();
    },
    onError: (err) => {
      setProfileMsg(err instanceof ApiClientError ? err.message : "Failed to update profile.");
    },
  });

  const revokeMutation = useMutation({
    mutationFn: (sessionId: string) => revokeSession(sessionId),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["auth", "sessions"] });
      await refreshAuthContext();
    },
  });

  const updateWsMutation = useMutation({
    mutationFn: () =>
      updateWorkspace(activeWorkspace!.id, {
        name: wsName,
        type: wsType,
      }),
    onSuccess: async () => {
      setWsMsg("Workspace settings saved.");
      await refreshAuthContext();
    },
    onError: (err) => {
      setWsMsg(err instanceof ApiClientError ? err.message : "Failed to update workspace.");
    },
  });

  const deleteWsMutation = useMutation({
    mutationFn: () => deleteWorkspace(activeWorkspace!.id),
    onSuccess: async () => {
      await refreshAuthContext();
    },
    onError: (err) => {
      setWsMsg(err instanceof ApiClientError ? err.message : "Could not delete workspace.");
    },
  });

  const handleProfileSubmit = (e: FormEvent) => {
    e.preventDefault();
    setProfileMsg(null);
    profileMutation.mutate();
  };

  const handleWorkspaceSubmit = (e: FormEvent) => {
    e.preventDefault();
    setWsMsg(null);
    updateWsMutation.mutate();
  };

  const canUpdateWorkspace = hasPermission("workspace:update");
  const canDeleteWorkspace = hasPermission("workspace:delete") && workspaces.length > 1;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-white">
          Settings
        </h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Manage your user profile, active sessions, and workspace configuration.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* User Profile */}
        <Card>
          <CardHeader title="User Profile" description="Your Adminex platform identity" />
          <CardBody>
            <form onSubmit={handleProfileSubmit} className="space-y-4">
              {profileMsg ? (
                <div className="rounded border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700 dark:border-[#233a63] dark:bg-[#081226] dark:text-slate-200">
                  {profileMsg}
                </div>
              ) : null}

              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Full name
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  value={profileName}
                  onChange={(e) => setProfileName(e.target.value)}
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none dark:border-[#233a63] dark:bg-[#071124] dark:text-white"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Email address
                </label>
                <input
                  type="email"
                  disabled
                  value={user?.email ?? ""}
                  className="w-full rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-500 dark:border-[#182949] dark:bg-[#081226] dark:text-slate-400"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Profile image URL <span className="text-slate-400">(optional)</span>
                </label>
                <input
                  type="url"
                  value={avatarUrl}
                  onChange={(e) => setAvatarUrl(e.target.value)}
                  placeholder="https://example.com/avatar.png"
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none dark:border-[#233a63] dark:bg-[#071124] dark:text-white"
                />
              </div>

              <Button type="submit" variant="primary" size="sm" disabled={profileMutation.isPending}>
                {profileMutation.isPending ? "Saving..." : "Save Profile"}
              </Button>
            </form>
          </CardBody>
        </Card>

        {/* Workspace Settings */}
        <Card>
          <CardHeader
            title="Workspace Configuration"
            description={`Active workspace: ${activeWorkspace?.name ?? ""}`}
          />
          <CardBody className="space-y-4">
            <form onSubmit={handleWorkspaceSubmit} className="space-y-4">
              {wsMsg ? (
                <div className="rounded border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700 dark:border-[#233a63] dark:bg-[#081226] dark:text-slate-200">
                  {wsMsg}
                </div>
              ) : null}

              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Workspace name
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  disabled={!canUpdateWorkspace}
                  value={wsName}
                  onChange={(e) => setWsName(e.target.value)}
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none disabled:opacity-60 dark:border-[#233a63] dark:bg-[#071124] dark:text-white"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Workspace type
                </label>
                <select
                  disabled={!canUpdateWorkspace}
                  value={wsType}
                  onChange={(e) => setWsType(e.target.value as WorkspaceType)}
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none disabled:opacity-60 dark:border-[#233a63] dark:bg-[#071124] dark:text-white"
                >
                  <option value="personal">Personal</option>
                  <option value="organization">Organization</option>
                </select>
              </div>

              {canUpdateWorkspace ? (
                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  disabled={updateWsMutation.isPending}
                >
                  {updateWsMutation.isPending ? "Saving..." : "Update Workspace"}
                </Button>
              ) : (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Only workspace Owners and Administrators can modify workspace settings.
                </p>
              )}
            </form>

            {canDeleteWorkspace ? (
              <div className="border-t border-slate-100 pt-4 dark:border-[#182949]">
                <div className="text-xs font-semibold text-rose-600 dark:text-rose-400">
                  Danger Zone
                </div>
                {confirmDelete ? (
                  <div className="mt-2 flex items-center gap-2">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => setConfirmDelete(false)}
                    >
                      Cancel
                    </Button>
                    <Button
                      variant="primary"
                      size="sm"
                      className="bg-rose-600 hover:bg-rose-700 dark:bg-rose-600 dark:hover:bg-rose-700"
                      onClick={() => deleteWsMutation.mutate()}
                      disabled={deleteWsMutation.isPending}
                    >
                      Confirm Delete Workspace
                    </Button>
                  </div>
                ) : (
                  <Button
                    variant="secondary"
                    size="sm"
                    className="mt-2 text-rose-600 dark:text-rose-400"
                    onClick={() => setConfirmDelete(true)}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Delete Workspace</span>
                  </Button>
                )}
              </div>
            ) : null}
          </CardBody>
        </Card>
      </div>

      {/* Active Sessions */}
      <Card>
        <CardHeader
          title="Active Sessions"
          description="Revoke individual device sessions or sign out everywhere."
          action={
            <Button variant="secondary" size="sm" onClick={() => void logoutAll()}>
              <LogOut className="h-3.5 w-3.5" />
              <span>Sign Out All Devices</span>
            </Button>
          }
        />
        {sessionsQuery.isLoading ? (
          <CardBody className="flex items-center gap-2 text-xs text-slate-500">
            <Loader2 className="h-4 w-4 animate-spin text-blue-500" />
            <span>Loading active sessions...</span>
          </CardBody>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-[#182949]">
            {(sessionsQuery.data ?? []).map((session) => (
              <div
                key={session.id}
                className="flex flex-col justify-between gap-3 px-5 py-3.5 text-xs sm:flex-row sm:items-center"
              >
                <div className="flex items-start gap-3">
                  <Laptop className="mt-0.5 h-4 w-4 shrink-0 text-blue-500" />
                  <div>
                    <div className="flex items-center gap-2 font-medium text-slate-900 dark:text-slate-100">
                      <span className="max-w-md truncate">{session.userAgent}</span>
                      {session.isCurrent ? <Badge variant="success">Current</Badge> : null}
                    </div>
                    <div className="mt-0.5 text-slate-500 dark:text-slate-400">
                      IP: {session.ipAddress} · Last active{" "}
                      {new Date(session.lastUsedAt).toLocaleString()}
                    </div>
                  </div>
                </div>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => revokeMutation.mutate(session.id)}
                  disabled={revokeMutation.isPending}
                >
                  Revoke
                </Button>
              </div>
            ))}
          </div>
        )}
      </Card>

      <BillingPortalPanel />
    </div>
  );
}
