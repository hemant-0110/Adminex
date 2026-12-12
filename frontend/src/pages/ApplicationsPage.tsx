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
            <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-white">
              Applications
            </h1>
            <Badge variant="accent">Phase 2 · Registry</Badge>
          </div>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Register and manage external applications, environments, and API credentials in{" "}
            <strong className="text-slate-700 dark:text-slate-200">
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
          <Search className="absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by application name, App ID, or technology..."
            className="w-full rounded-md border border-slate-200 bg-white py-2 pr-3 pl-9 text-xs text-slate-900 placeholder-slate-400 focus:border-blue-500 focus:outline-none dark:border-[#233a63] dark:bg-[#0b162c] dark:text-white"
          />
        </div>

        <div className="flex items-center gap-2">
          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as ApplicationStatus | "all")}
            className="rounded-md border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 dark:border-[#233a63] dark:bg-[#0b162c] dark:text-slate-200"
          >
            <option value="active">Active</option>
            <option value="archived">Archived</option>
            <option value="all">All Statuses</option>
          </select>

          <select
            aria-label="Filter by type"
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as ApplicationType | "all")}
            className="rounded-md border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 dark:border-[#233a63] dark:bg-[#0b162c] dark:text-slate-200"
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
                <div className="h-5 w-1/2 animate-pulse rounded bg-slate-200 dark:bg-[#182949]" />
                <div className="h-4 w-full animate-pulse rounded bg-slate-100 dark:bg-[#10203d]" />
                <div className="h-4 w-2/3 animate-pulse rounded bg-slate-100 dark:bg-[#10203d]" />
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
              className="flex flex-col justify-between transition-colors hover:border-blue-400/60 dark:hover:border-blue-500/50"
            >
              <CardBody className="flex flex-1 flex-col justify-between gap-4">
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      {app.logoUrl ? (
                        <img
                          src={app.logoUrl}
                          alt={app.name}
                          className="h-9 w-9 shrink-0 rounded-md border border-slate-200 object-cover dark:border-[#233a63]"
                        />
                      ) : (
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-slate-200 bg-slate-50 text-xs font-semibold text-blue-600 dark:border-[#233a63] dark:bg-[#10203d] dark:text-blue-400">
                          {app.name.slice(0, 2).toUpperCase()}
                        </div>
                      )}
                      <div className="min-w-0">
                        <Link
                          to={`/applications/${app.id}`}
                          className="block truncate text-sm font-semibold text-slate-900 hover:text-blue-600 dark:text-white dark:hover:text-blue-400"
                        >
                          {app.name}
                        </Link>
                        <div className="mt-0.5 truncate text-[11px] text-slate-500 dark:text-slate-400">
                          <code>{app.publicAppId}</code>
                        </div>
                      </div>
                    </div>

                    <Badge variant={app.status === "active" ? "success" : "neutral"}>
                      {app.status === "active" ? "Active" : "Archived"}
                    </Badge>
                  </div>

                  <p className="mt-3 line-clamp-2 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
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

                <div className="space-y-3 border-t border-slate-100 pt-3 text-xs dark:border-[#182949]">
                  <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
                    <span className="flex items-center gap-1.5">
                      <Layers className="h-3.5 w-3.5 text-blue-500" />
                      {app.environments.length} environments
                    </span>
                    <span className="flex items-center gap-1.5">
                      <KeyRound className="h-3.5 w-3.5 text-blue-500" />
                      {app.activeCredentialCount} active keys
                    </span>
                  </div>

                  <div className="flex items-center justify-between">
                    {app.appUrl ? (
                      <a
                        href={app.appUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] text-slate-500 hover:text-blue-600 dark:text-slate-400 dark:hover:text-blue-400"
                      >
                        <span>Open URL</span>
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    ) : (
                      <span className="text-[11px] text-slate-400">
                        {app.telemetryState === "awaiting_sdk" ? "Awaiting SDK (P3)" : "Connected"}
                      </span>
                    )}

                    <Link
                      to={`/applications/${app.id}`}
                      className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:underline dark:text-blue-400"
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
