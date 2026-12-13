import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AppWindow,
  ArrowRight,
  ExternalLink,
  KeyRound,
  Layers,
  Plus,
  Search,
} from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { RegisterApplicationModal } from "../components/applications/RegisterApplicationModal";
import { Badge } from "../components/ui/Badge";
import { Button } from "../components/ui/Button";
import { Card, CardBody } from "../components/ui/Card";
import { StatePanel } from "../components/ui/StatePanel";
import { useAuth } from "../context/AuthContext";
import { fetchApplications } from "../services/applicationService";
import type { ApplicationStatus, ApplicationType } from "../types/api";

const APP_TYPE_LABELS: Record<ApplicationType, string> = {
  web: "Web App",
  backend_api: "Backend API",
  mobile_backend: "Mobile Backend",
  saas: "SaaS",
  internal_tool: "Internal Tool",
  other: "Other",
};

export function ApplicationsPage() {
  const { activeWorkspace, hasPermission } = useAuth();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<ApplicationStatus | "all">("active");
  const [typeFilter, setTypeFilter] = useState<ApplicationType | "all">("all");
  const [registerOpen, setRegisterOpen] = useState(searchParams.get("register") === "1");

  useEffect(() => {
    if (searchParams.get("register") === "1") {
      setRegisterOpen(true);
      searchParams.delete("register");
      setSearchParams(searchParams, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const workspaceId = activeWorkspace?.id;
  const canCreate = hasPermission("application:create");

  const appsQuery = useQuery({
    queryKey: ["workspace", workspaceId, "applications", statusFilter, typeFilter, search],
    queryFn: () =>
      fetchApplications(workspaceId!, {
        status: statusFilter === "all" ? undefined : statusFilter,
        type: typeFilter === "all" ? undefined : typeFilter,
        search: search || undefined,
      }),
    enabled: Boolean(workspaceId),
  });

  const applications = appsQuery.data ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-xl font-semibold tracking-tight text-[var(--text-primary)]">
              Applications
            </h1>
            <Badge variant="accent">Phase 2 · Registry</Badge>
          </div>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Register and manage external applications, environments, and API credentials in{" "}
            <strong className="text-[var(--text-primary)]">
              {activeWorkspace?.name}
            </strong>
            .
          </p>
        </div>

        {canCreate ? (
          <Button variant="primary" size="sm" onClick={() => setRegisterOpen(true)}>
            <Plus className="h-3.5 w-3.5" />
            <span>Register Application</span>
          </Button>
        ) : null}
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by application name, App ID, or technology..."
            className="adx-input !py-2 !pl-9 text-xs"
          />
        </div>

        <div className="flex items-center gap-2">
          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as ApplicationStatus | "all")}
            className="adx-input !w-auto !py-2 text-xs"
          >
            <option value="active">Active</option>
            <option value="archived">Archived</option>
            <option value="all">All Statuses</option>
          </select>

          <select
            aria-label="Filter by type"
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as ApplicationType | "all")}
            className="adx-input !w-auto !py-2 text-xs"
          >
            <option value="all">All Types</option>
            {(Object.keys(APP_TYPE_LABELS) as ApplicationType[]).map((key) => (
              <option key={key} value={key}>
                {APP_TYPE_LABELS[key]}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Applications Grid */}
      {appsQuery.isLoading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {[1, 2, 3].map((item) => (
            <Card key={item}>
              <CardBody className="space-y-3">
                <div className="h-5 w-1/2 animate-pulse rounded bg-[var(--bg-surface-hover)]" />
                <div className="h-4 w-full animate-pulse rounded bg-[var(--bg-surface-elevated)]" />
                <div className="h-4 w-2/3 animate-pulse rounded bg-[var(--bg-surface-elevated)]" />
              </CardBody>
            </Card>
          ))}
        </div>
      ) : applications.length === 0 ? (
        <Card>
          <StatePanel
            icon={AppWindow}
            title={
              statusFilter === "archived"
                ? "No Archived Applications"
                : "No Applications Registered Yet"
            }
            description={
              statusFilter === "archived"
                ? "Archived applications will appear here and can be restored at any time."
                : "Register your first web app, backend API, or SaaS service to generate environment-scoped API credentials."
            }
            action={
              canCreate && statusFilter !== "archived" ? (
                <Button variant="primary" size="sm" onClick={() => setRegisterOpen(true)}>
                  <Plus className="h-3.5 w-3.5" />
                  <span>Register First Application</span>
                </Button>
              ) : undefined
            }
          />
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {applications.map((app) => (
            <Card
              key={app.id}
              className="flex flex-col justify-between transition-colors hover:border-[var(--accent-primary)]/60"
            >
              <CardBody className="flex flex-1 flex-col justify-between gap-4">
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      {app.logoUrl ? (
                        <img
                          src={app.logoUrl}
                          alt={app.name}
                          className="h-9 w-9 shrink-0 rounded-md border border-[var(--border-subtle)] object-cover"
                        />
                      ) : (
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-[var(--border-subtle)] bg-[var(--accent-soft)] text-xs font-semibold text-[var(--accent-primary)] dark:text-[var(--accent-highlight)]">
                          {app.name.slice(0, 2).toUpperCase()}
                        </div>
                      )}
                      <div className="min-w-0">
                        <Link
                          to={`/applications/${app.id}`}
                          className="block truncate text-sm font-semibold text-[var(--text-primary)] hover:text-[var(--accent-primary)] dark:hover:text-[var(--accent-highlight)]"
                        >
                          {app.name}
                        </Link>
                        <div className="mt-0.5 truncate text-[11px] text-[var(--text-muted)]">
                          <code>{app.publicAppId}</code>
                        </div>
                      </div>
                    </div>

                    <Badge variant={app.status === "active" ? "success" : "neutral"}>
                      {app.status === "active" ? "Active" : "Archived"}
                    </Badge>
                  </div>

                  <p className="mt-3 line-clamp-2 text-xs leading-relaxed text-[var(--text-secondary)]">
                    {app.description || "No description provided."}
                  </p>

                  <div className="mt-3 flex flex-wrap items-center gap-1.5">
                    <Badge variant="accent">{APP_TYPE_LABELS[app.type]}</Badge>
                    <Badge variant="neutral">v{app.version}</Badge>
                    {app.techStack.slice(0, 3).map((tech) => (
                      <Badge key={tech} variant="neutral">
                        {tech}
                      </Badge>
                    ))}
                  </div>
                </div>

                <div className="space-y-3 border-t border-[var(--border-divider)] pt-3 text-xs">
                  <div className="flex items-center justify-between text-[var(--text-secondary)]">
                    <span className="flex items-center gap-1.5">
                      <Layers className="h-3.5 w-3.5 text-[var(--accent-primary)] dark:text-[var(--accent-highlight)]" />
                      {app.environments.length} environments
                    </span>
                    <span className="flex items-center gap-1.5">
                      <KeyRound className="h-3.5 w-3.5 text-[var(--accent-primary)] dark:text-[var(--accent-highlight)]" />
                      {app.activeCredentialCount} active keys
                    </span>
                  </div>

                  <div className="flex items-center justify-between">
                    {app.appUrl ? (
                      <a
                        href={app.appUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] text-[var(--text-secondary)] hover:text-[var(--accent-primary)] dark:hover:text-[var(--accent-highlight)]"
                      >
                        <span>Open URL</span>
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    ) : (
                      <span className="text-[11px] text-[var(--text-muted)]">
                        {app.telemetryState === "awaiting_sdk" ? "Awaiting SDK (P3)" : "Connected"}
                      </span>
                    )}

                    <Link
                      to={`/applications/${app.id}`}
                      className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent-primary)] hover:underline dark:text-[var(--accent-highlight)]"
                    >
                      <span>Manage</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </div>
              </CardBody>
            </Card>
          ))}
        </div>
      )}

      {workspaceId ? (
        <RegisterApplicationModal
          open={registerOpen}
          workspaceId={workspaceId}
          onClose={() => setRegisterOpen(false)}
          onCreated={() => {
            void queryClient.invalidateQueries({ queryKey: ["workspace", workspaceId] });
          }}
        />
      ) : null}
    </div>
  );
}
