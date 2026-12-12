import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AppWindow,
  Bell,
  BookOpen,
  Building2,
  Check,
  CheckCheck,
  ChevronDown,
  LogOut,
  Menu,
  Moon,
  Plus,
  Search,
  Settings,
  Sun,
  UserPlus,
  Users,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { useTheme } from "../../context/ThemeContext";
import {
  fetchNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from "../../services/incidentService";
import { Badge } from "../ui/Badge";
import { CreateWorkspaceModal } from "../workspace/CreateWorkspaceModal";

interface TopBarProps {
  onOpenMobileMenu: () => void;
  onOpenSearch: () => void;
}

type ActivePopover = "workspace" | "notifications" | "quick-actions" | "docs" | "profile" | null;

export function TopBar({ onOpenMobileMenu, onOpenSearch }: TopBarProps) {
  const { theme, toggleTheme } = useTheme();
  const {
    user,
    workspaces,
    activeWorkspace,
    setActiveWorkspaceId,
    logout,
    hasPermission,
  } = useAuth();
  const [activePopover, setActivePopover] = useState<ActivePopover>(null);
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const popoverRootRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const notificationsQuery = useQuery({
    queryKey: ["workspace", activeWorkspace?.id, "notifications"],
    queryFn: () => fetchNotifications(activeWorkspace!.id),
    enabled: Boolean(activeWorkspace?.id),
    refetchInterval: 30_000,
  });

  const markReadMutation = useMutation({
    mutationFn: (notificationId: string) =>
      markNotificationRead(activeWorkspace!.id, notificationId),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: ["workspace", activeWorkspace?.id, "notifications"],
      });
      void queryClient.invalidateQueries({
        queryKey: ["workspace", activeWorkspace?.id, "overview"],
      });
    },
  });

  const markAllReadMutation = useMutation({
    mutationFn: () => markAllNotificationsRead(activeWorkspace!.id),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: ["workspace", activeWorkspace?.id, "notifications"],
      });
      void queryClient.invalidateQueries({
        queryKey: ["workspace", activeWorkspace?.id, "overview"],
      });
    },
  });

  const unreadCount = notificationsQuery.data?.unreadCount ?? 0;
  const recentNotifications = (notificationsQuery.data?.notifications ?? []).slice(0, 6);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (popoverRootRef.current && !popoverRootRef.current.contains(event.target as Node)) {
        setActivePopover(null);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const togglePopover = (name: Exclude<ActivePopover, null>) => {
    setActivePopover((prev) => (prev === name ? null : name));
  };

  const userInitials = (user?.name || "A")
    .split(" ")
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <>
      <header
        ref={popoverRootRef}
        className="sticky top-0 z-30 flex h-14 shrink-0 items-center justify-between gap-3 border-b border-slate-200 bg-white/95 px-4 backdrop-blur-xs lg:px-6 dark:border-[#182949] dark:bg-[#071124]/95"
      >
        {/* Left: Mobile menu + Workspace selector + Global Search */}
        <div className="flex min-w-0 items-center gap-2.5">
          <button
            type="button"
            onClick={onOpenMobileMenu}
            aria-label="Open navigation menu"
            className="cursor-pointer rounded-md p-1.5 text-slate-600 hover:bg-slate-100 lg:hidden dark:text-slate-300 dark:hover:bg-[#10203d]"
          >
            <Menu className="h-5 w-5" />
          </button>

          {/* Workspace selector */}
          <div className="relative">
            <button
              type="button"
              onClick={() => togglePopover("workspace")}
              className="flex cursor-pointer items-center gap-2 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-800 transition-colors hover:bg-slate-100 dark:border-[#233a63] dark:bg-[#0b162c] dark:text-slate-200 dark:hover:bg-[#10203d]"
            >
              <Building2 className="h-3.5 w-3.5 text-blue-500" />
              <span className="max-w-[140px] truncate sm:max-w-[200px]">
                {activeWorkspace?.name ?? "Select Workspace"}
              </span>
              {activeWorkspace ? (
                <Badge variant="accent" className="hidden capitalize sm:inline-flex">
                  {activeWorkspace.role}
                </Badge>
              ) : null}
              <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
            </button>

            {activePopover === "workspace" ? (
              <div className="absolute left-0 mt-2 w-72 rounded-lg border border-slate-200 bg-white p-2 shadow-lg dark:border-[#233a63] dark:bg-[#0b162c]">
                <div className="px-2 py-1 text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
                  Your Workspaces ({workspaces.length})
                </div>
                <div className="mt-1 max-h-60 space-y-1 overflow-y-auto">
                  {workspaces.map((ws) => {
                    const isSelected = ws.id === activeWorkspace?.id;
                    return (
                      <button
                        key={ws.id}
                        type="button"
                        onClick={() => {
                          setActiveWorkspaceId(ws.id);
                          setActivePopover(null);
                        }}
                        className={`flex w-full cursor-pointer items-center justify-between rounded-md px-2.5 py-2 text-left transition-colors ${
                          isSelected
                            ? "bg-blue-50 text-blue-700 dark:bg-blue-500/15 dark:text-blue-200"
                            : "text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-[#10203d]"
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="truncate text-xs font-semibold">{ws.name}</div>
                          <div className="text-[11px] capitalize opacity-75">
                            {ws.type} · {ws.role}
                          </div>
                        </div>
                        {isSelected ? <Check className="h-4 w-4 shrink-0 text-blue-500" /> : null}
                      </button>
                    );
                  })}
                </div>
                <div className="my-1.5 border-t border-slate-100 dark:border-[#182949]" />
                {hasPermission("application:create") ? (
                  <button
                    type="button"
                    onClick={() => {
                      setActivePopover(null);
                      navigate("/applications?register=1");
                    }}
                    className="flex w-full cursor-pointer items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-xs text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-[#10203d]"
                  >
                    <AppWindow className="h-3.5 w-3.5 text-blue-500" />
                    <span>Register Application</span>
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={() => {
                    setActivePopover(null);
                    setCreateModalOpen(true);
                  }}
                  className="flex w-full cursor-pointer items-center gap-2 rounded-md px-2.5 py-2 text-xs font-medium text-blue-600 hover:bg-blue-50 dark:text-blue-400 dark:hover:bg-[#10203d]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Create New Workspace</span>
                </button>
              </div>
            ) : null}
          </div>

          {/* Global Search button */}
          <button
            type="button"
            onClick={onOpenSearch}
            className="hidden cursor-pointer items-center justify-between gap-6 rounded-md border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-500 transition-colors hover:border-slate-300 hover:bg-slate-100 md:flex dark:border-[#233a63] dark:bg-[#0b162c] dark:text-slate-400 dark:hover:border-[#2e4c80] dark:hover:bg-[#10203d]"
          >
            <span className="flex items-center gap-2">
              <Search className="h-3.5 w-3.5" />
              <span>Jump to module...</span>
            </span>
            <kbd className="rounded border border-slate-300 bg-white px-1.5 py-0.5 text-[10px] text-slate-500 dark:border-[#233a63] dark:bg-[#071124] dark:text-slate-400">
              Ctrl K
            </kbd>
          </button>
        </div>

        {/* Right: Utility actions */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onOpenSearch}
            aria-label="Open search"
            className="cursor-pointer rounded-md p-2 text-slate-600 hover:bg-slate-100 md:hidden dark:text-slate-300 dark:hover:bg-[#10203d]"
          >
            <Search className="h-4 w-4" />
          </button>

          {/* Quick Actions */}
          <div className="relative">
            <button
              type="button"
              onClick={() => togglePopover("quick-actions")}
              title="Quick actions"
              aria-label="Quick actions"
              className="flex cursor-pointer items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-[#233a63] dark:bg-[#0b162c] dark:text-slate-200 dark:hover:bg-[#10203d]"
            >
              <Plus className="h-3.5 w-3.5 text-blue-500" />
              <span className="hidden sm:inline">Quick Actions</span>
            </button>

            {activePopover === "quick-actions" ? (
              <div className="absolute right-0 mt-2 w-60 rounded-lg border border-slate-200 bg-white p-2 shadow-lg dark:border-[#233a63] dark:bg-[#0b162c]">
                {hasPermission("application:create") ? (
                  <button
                    type="button"
                    onClick={() => {
                      setActivePopover(null);
                      navigate("/applications?register=1");
                    }}
                    className="flex w-full cursor-pointer items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-xs text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-[#10203d]"
                  >
                    <AppWindow className="h-3.5 w-3.5 text-blue-500" />
                    <span>Register Application</span>
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={() => {
                    setActivePopover(null);
                    setCreateModalOpen(true);
                  }}
                  className="flex w-full cursor-pointer items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-xs text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-[#10203d]"
                >
                  <Building2 className="h-3.5 w-3.5 text-blue-500" />
                  <span>New Workspace</span>
                </button>
                {hasPermission("member:invite") ? (
                  <button
                    type="button"
                    onClick={() => {
                      setActivePopover(null);
                      navigate("/users");
                    }}
                    className="flex w-full cursor-pointer items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-xs text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-[#10203d]"
                  >
                    <UserPlus className="h-3.5 w-3.5 text-blue-500" />
                    <span>Invite Team Member</span>
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={() => {
                    setActivePopover(null);
                    navigate("/accept-invite");
                  }}
                  className="flex w-full cursor-pointer items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-xs text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-[#10203d]"
                >
                  <Users className="h-3.5 w-3.5 text-blue-500" />
                  <span>Redeem Workspace Invite</span>
                </button>
              </div>
            ) : null}
          </div>

          {/* Documentation Reference */}
          <div className="relative">
            <button
              type="button"
              onClick={() => togglePopover("docs")}
              title="Platform documentation"
              aria-label="Platform documentation"
              className="cursor-pointer rounded-md p-2 text-slate-600 transition-colors hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-[#10203d]"
            >
              <BookOpen className="h-4 w-4" />
            </button>

            {activePopover === "docs" ? (
              <div className="absolute right-0 mt-2 w-72 rounded-lg border border-slate-200 bg-white p-3.5 shadow-lg dark:border-[#233a63] dark:bg-[#0b162c]">
                <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  Adminex Documentation
                </div>
                <p className="mt-1 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                  Phase 1 core platform APIs, tenant isolation policies, and schemas are documented
                  in the repository root:
                </p>
                <ul className="mt-2 space-y-1 text-[11px] text-slate-600 dark:text-slate-300">
                  <li>
                    <code>API_DOCUMENTATION.md</code>
                  </li>
                  <li>
                    <code>DATABASE_SCHEMA.md</code>
                  </li>
                  <li>
                    <code>SECURITY.md</code>
                  </li>
                </ul>
              </div>
            ) : null}
          </div>

          {/* Notifications */}
          <div className="relative">
            <button
              type="button"
              onClick={() => togglePopover("notifications")}
              title="Notification center"
              aria-label="Notification center"
              className="relative cursor-pointer rounded-md p-2 text-slate-600 transition-colors hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-[#10203d]"
            >
              <Bell className="h-4 w-4" />
              {unreadCount > 0 ? (
                <span className="absolute top-1 right-1 flex h-2 w-2 rounded-full bg-rose-500 ring-2 ring-white dark:ring-[#071124]" />
              ) : null}
            </button>

            {activePopover === "notifications" ? (
              <div className="absolute right-0 mt-2 w-80 rounded-lg border border-slate-200 bg-white p-3 shadow-lg dark:border-[#233a63] dark:bg-[#0b162c]">
                <div className="flex items-center justify-between border-b border-slate-100 pb-2 dark:border-[#182949]">
                  <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    Notification Center
                  </span>
                  <div className="flex items-center gap-2">
                    <Badge variant={unreadCount > 0 ? "danger" : "neutral"}>
                      {unreadCount} unread
                    </Badge>
                    {unreadCount > 0 ? (
                      <button
                        type="button"
                        onClick={() => markAllReadMutation.mutate()}
                        disabled={markAllReadMutation.isPending}
                        className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-medium text-blue-600 hover:underline dark:text-blue-400"
                      >
                        <CheckCheck className="h-3 w-3" />
                        Mark all
                      </button>
                    ) : null}
                  </div>
                </div>

                {recentNotifications.length > 0 ? (
                  <div className="mt-2 max-h-72 space-y-1.5 overflow-y-auto">
                    {recentNotifications.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          if (!item.isRead) {
                            markReadMutation.mutate(item.id);
                          }
                          setActivePopover(null);
                          navigate("/incidents?tab=notifications");
                        }}
                        className={`w-full cursor-pointer rounded-md border px-2.5 py-2 text-left transition-colors ${
                          item.isRead
                            ? "border-slate-100 bg-slate-50/50 opacity-75 hover:bg-slate-100 dark:border-[#182949] dark:bg-[#071124]/60 dark:hover:bg-[#10203d]"
                            : "border-blue-100 bg-blue-50/60 hover:bg-blue-50 dark:border-blue-500/20 dark:bg-blue-500/10 dark:hover:bg-[#10203d]"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                            {item.title}
                          </span>
                          <Badge
                            variant={
                              item.severity === "critical"
                                ? "danger"
                                : item.severity === "warning"
                                  ? "warning"
                                  : "accent"
                            }
                          >
                            {item.severity}
                          </Badge>
                        </div>
                        <p className="mt-0.5 line-clamp-2 text-[11px] text-slate-600 dark:text-slate-300">
                          {item.message}
                        </p>
                        <div className="mt-1 text-[10px] text-slate-400">
                          {new Date(item.createdAt).toLocaleString()}
                        </div>
                      </button>
                    ))}
                  </div>
                ) : (
                  <p className="mt-3 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                    No notifications recorded yet. Health probe outages, alert threshold breaches,
                    and incidents appear here automatically.
                  </p>
                )}

                <div className="mt-2.5 border-t border-slate-100 pt-2 dark:border-[#182949]">
                  <button
                    type="button"
                    onClick={() => {
                      setActivePopover(null);
                      navigate("/incidents");
                    }}
                    className="w-full cursor-pointer rounded-md py-1 text-center text-xs font-medium text-blue-600 hover:bg-blue-50 dark:text-blue-400 dark:hover:bg-[#10203d]"
                  >
                    Open Incidents & Alert Channels
                  </button>
                </div>
              </div>
            ) : null}
          </div>

          {/* Theme Switcher */}
          <button
            type="button"
            onClick={toggleTheme}
            title={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
            aria-label="Toggle color theme"
            className="cursor-pointer rounded-md p-2 text-slate-600 transition-colors hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-[#10203d]"
          >
            {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>

          {/* User Profile Menu */}
          <div className="relative">
            <button
              type="button"
              onClick={() => togglePopover("profile")}
              aria-label="User profile menu"
              className="flex cursor-pointer items-center gap-2 rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-slate-700 transition-colors hover:bg-slate-100 dark:border-[#233a63] dark:bg-[#0b162c] dark:text-slate-200 dark:hover:bg-[#10203d]"
            >
              {user?.avatarUrl ? (
                <img
                  src={user.avatarUrl}
                  alt={user.name}
                  className="h-6 w-6 rounded-full object-cover"
                />
              ) : (
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-blue-600 text-[11px] font-semibold text-white">
                  {userInitials}
                </span>
              )}
              <span className="hidden max-w-[110px] truncate text-xs font-medium sm:inline">
                {user?.name}
              </span>
              <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
            </button>

            {activePopover === "profile" && user ? (
              <div className="absolute right-0 mt-2 w-64 rounded-lg border border-slate-200 bg-white p-2 shadow-lg dark:border-[#233a63] dark:bg-[#0b162c]">
                <div className="border-b border-slate-100 px-2.5 py-2 dark:border-[#182949]">
                  <div className="truncate text-xs font-semibold text-slate-900 dark:text-white">
                    {user.name}
                  </div>
                  <div className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                    {user.email}
                  </div>
                  <div className="mt-1.5">
                    <Badge variant={user.emailVerifiedAt ? "success" : "warning"}>
                      {user.emailVerifiedAt ? "Verified" : "Pending Verification"}
                    </Badge>
                  </div>
                </div>
                <div className="mt-1 space-y-1">
                  <button
                    type="button"
                    onClick={() => {
                      setActivePopover(null);
                      navigate("/settings");
                    }}
                    className="flex w-full cursor-pointer items-center gap-2 rounded-md px-2.5 py-2 text-left text-xs text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-[#10203d]"
                  >
                    <Settings className="h-3.5 w-3.5 text-slate-400" />
                    <span>Account & Workspace Settings</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActivePopover(null);
                      void logout();
                    }}
                    className="flex w-full cursor-pointer items-center gap-2 rounded-md px-2.5 py-2 text-left text-xs text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-500/10"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    <span>Sign Out</span>
                  </button>
                </div>
              </div>
            ) : null}
          </div>
        </div>
      </header>

      <CreateWorkspaceModal open={createModalOpen} onClose={() => setCreateModalOpen(false)} />
    </>
  );
}
