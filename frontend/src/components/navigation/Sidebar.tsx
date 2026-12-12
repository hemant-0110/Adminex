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
        <div className="px-2.5 pb-1.5 text-[10px] font-semibold tracking-widest text-slate-500 uppercase">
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
                  ? "bg-[#102447] text-white shadow-xs ring-1 ring-blue-500/35"
                  : "text-slate-400 hover:bg-[#0e1c36] hover:text-slate-100"
              }`
            }
          >
            {({ isActive }) => (
              <>
                {isActive ? (
                  <span
                    className="absolute inset-y-1.5 left-0 w-0.5 rounded-r bg-blue-500"
                    aria-hidden="true"
                  />
                ) : null}
                <Icon
                  className={`h-4 w-4 shrink-0 ${
                    isActive ? "text-blue-400" : "text-slate-400 group-hover:text-slate-200"
                  }`}
                />
                {!isCollapsed ? (
                  <span className="flex min-w-0 flex-1 items-center justify-between gap-2">
                    <span className="truncate">{item.label}</span>
                    {!item.implemented ? (
                      <span className="rounded border border-[#1d3154] bg-[#0a162b] px-1.5 py-0.5 text-[10px] font-medium text-slate-400">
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
        className={`hidden shrink-0 flex-col border-r border-[#14233f] bg-[#050b17] transition-all duration-200 lg:flex ${
          collapsed ? "w-16" : "w-64"
        }`}
      >
        <div
          className={`flex h-14 items-center border-b border-[#14233f] px-3 ${
            collapsed ? "justify-center" : "justify-between"
          }`}
        >
          <BrandMark collapsed={collapsed} onDarkSurface />
          {!collapsed ? (
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label="Collapse sidebar"
              className="cursor-pointer rounded-md p-1.5 text-slate-400 transition-colors hover:bg-[#0e1c36] hover:text-white"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
          ) : null}
        </div>

        {renderNavLinks(collapsed)}

        <div className="border-t border-[#14233f] p-2.5">
          {collapsed ? (
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label="Expand sidebar"
              title="Expand sidebar"
              className="flex w-full cursor-pointer items-center justify-center rounded-md py-2 text-slate-400 transition-colors hover:bg-[#0e1c36] hover:text-white"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          ) : (
            <div className="rounded-md border border-[#162745] bg-[#091326] px-3 py-2">
              <div className="flex items-center justify-between text-xs font-medium text-slate-200">
                <span>Phase 11 SaaS Platform</span>
                <span className="h-2 w-2 rounded-full bg-emerald-500" />
              </div>
              <div className="mt-1 flex items-center gap-3 text-[11px] text-blue-400">
                <NavLink to="/billing" className="hover:underline">
                  Plan &amp; Billing
                </NavLink>
                <span>·</span>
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
            className="fixed inset-0 bg-slate-950/70 backdrop-blur-[1px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative flex w-72 max-w-[85vw] flex-col border-r border-[#14233f] bg-[#050b17]">
            <div className="flex h-14 items-center justify-between border-b border-[#14233f] px-4">
              <BrandMark onDarkSurface />
              <button
                type="button"
                onClick={onCloseMobile}
                aria-label="Close navigation menu"
                className="cursor-pointer rounded-md p-1.5 text-slate-400 hover:bg-[#0e1c36] hover:text-white"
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
