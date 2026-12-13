import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { NavLink } from "react-router-dom";
import { WORKSPACE_MODULES } from "../../config/navigation";
import { BrandMark } from "../BrandMark";

interface SidebarProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export function Sidebar({
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const renderNavLinks = (isCollapsed: boolean) => (
    <nav className="flex-1 space-y-1 overflow-y-auto px-2.5 py-3" aria-label="Workspace navigation">
      {!isCollapsed ? (
        <div className="px-2.5 pb-1.5 text-[10px] font-semibold tracking-widest text-[var(--text-muted)] uppercase">
          Workspace
        </div>
      ) : null}
      {WORKSPACE_MODULES.map((item) => {
        const Icon = item.icon;
        return (
          <NavLink
            key={item.id}
            to={item.path}
            end={item.path === "/"}
            onClick={onCloseMobile}
            title={isCollapsed ? `${item.label} (Phase ${item.phase})` : undefined}
            className={({ isActive }) =>
              `group relative flex items-center gap-3 rounded-md px-2.5 py-2 text-sm font-medium transition-colors ${
                isCollapsed ? "justify-center" : ""
              } ${
                isActive
                  ? "bg-[var(--bg-sidebar-active)] text-[var(--text-primary)] ring-1 ring-indigo-500/25"
                  : "text-[var(--text-secondary)] hover:bg-[var(--bg-sidebar-hover)] hover:text-[var(--text-primary)]"
              }`
            }
          >
            {({ isActive }) => (
              <>
                {isActive ? (
                  <span
                    className="absolute inset-y-1.5 left-0 w-0.5 rounded-r bg-[var(--accent-primary)]"
                    aria-hidden="true"
                  />
                ) : null}
                <Icon
                  className={`h-4 w-4 shrink-0 transition-colors ${
                    isActive
                      ? "text-[var(--accent-primary)] dark:text-[var(--accent-highlight)]"
                      : "text-[var(--text-muted)] group-hover:text-[var(--text-primary)]"
                  }`}
                />
                {!isCollapsed ? (
                  <span className="flex min-w-0 flex-1 items-center justify-between gap-2">
                    <span className="truncate">{item.label}</span>
                    {!item.implemented ? (
                      <span className="rounded border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--text-muted)]">
                        P{item.phase}
                      </span>
                    ) : null}
                  </span>
                ) : null}
              </>
            )}
          </NavLink>
        );
      })}
    </nav>
  );

  return (
    <>
      {/* Desktop sidebar */}
      <aside
        className={`hidden shrink-0 flex-col border-r border-[var(--border-sidebar)] bg-[var(--bg-sidebar)] transition-all duration-200 lg:flex ${
          collapsed ? "w-16" : "w-64"
        }`}
      >
        <div
          className={`flex h-14 items-center border-b border-[var(--border-sidebar)] px-3 ${
            collapsed ? "justify-center" : "justify-between"
          }`}
        >
          <BrandMark collapsed={collapsed} />
          {!collapsed ? (
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label="Collapse sidebar"
              className="cursor-pointer rounded-md p-1.5 text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-sidebar-hover)] hover:text-[var(--text-primary)]"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
          ) : null}
        </div>

        {renderNavLinks(collapsed)}

        <div className="border-t border-[var(--border-sidebar)] p-2.5">
          {collapsed ? (
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label="Expand sidebar"
              title="Expand sidebar"
              className="flex w-full cursor-pointer items-center justify-center rounded-md py-2 text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-sidebar-hover)] hover:text-[var(--text-primary)]"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          ) : (
            <div className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] px-3 py-2">
              <div className="flex items-center justify-between text-xs font-medium text-[var(--text-primary)]">
                <span>Adminex Platform</span>
                <span className="h-2 w-2 rounded-full bg-emerald-500" />
              </div>
              <div className="mt-1 flex items-center gap-3 text-[11px] font-medium text-[var(--accent-primary)] dark:text-[var(--accent-highlight)]">
                <NavLink to="/billing" className="hover:underline">
                  Plan &amp; Billing
                </NavLink>
                <span className="text-[var(--text-muted)]">·</span>
                <NavLink to="/welcome" className="hover:underline">
                  Public Site
                </NavLink>
              </div>
            </div>
          )}
        </div>
      </aside>

      {/* Mobile drawer */}
      {mobileOpen ? (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-[var(--bg-overlay)] backdrop-blur-[1px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative flex w-72 max-w-[85vw] flex-col border-r border-[var(--border-sidebar)] bg-[var(--bg-sidebar)]">
            <div className="flex h-14 items-center justify-between border-b border-[var(--border-sidebar)] px-4">
              <BrandMark />
              <button
                type="button"
                onClick={onCloseMobile}
                aria-label="Close navigation menu"
                className="cursor-pointer rounded-md p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-sidebar-hover)] hover:text-[var(--text-primary)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {renderNavLinks(false)}
          </aside>
        </div>
      ) : null}
    </>
  );
}
