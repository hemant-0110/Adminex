import { ArrowRight, Search, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { WORKSPACE_MODULES } from "../../config/navigation";
import { Badge } from "../ui/Badge";

interface CommandSearchModalProps {
  open: boolean;
  onClose: () => void;
}

export function CommandSearchModal({ open, onClose }: CommandSearchModalProps) {
  const [query, setQuery] = useState("");
  const navigate = useNavigate();

  useEffect(() => {
    if (!open) {
      setQuery("");
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, onClose]);

  const results = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    if (!normalized) {
      return WORKSPACE_MODULES;
    }
    return WORKSPACE_MODULES.filter(
      (mod) =>
        mod.label.toLowerCase().includes(normalized) ||
        mod.description.toLowerCase().includes(normalized) ||
        `phase ${mod.phase}`.includes(normalized)
    );
  }, [query]);

  if (!open) {
    return null;
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-[var(--bg-overlay)] px-4 pt-20 backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Global workspace search"
    >
      <div
        className="w-full max-w-xl overflow-hidden rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-[var(--shadow-lg)]"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center gap-2.5 border-b border-[var(--border-divider)] px-4 py-3">
          <Search className="h-4 w-4 text-[var(--text-muted)]" />
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Jump to workspace module or phase..."
            className="w-full bg-transparent text-sm text-[var(--text-primary)] placeholder-[var(--input-placeholder)] focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close search"
            className="cursor-pointer rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-80 overflow-y-auto p-2">
          {results.length === 0 ? (
            <div className="px-4 py-8 text-center text-xs text-[var(--text-secondary)]">
              No matching Adminex modules found for &ldquo;{query}&rdquo;.
            </div>
          ) : (
            <ul className="space-y-1">
              {results.map((mod) => {
                const Icon = mod.icon;
                return (
                  <li key={mod.id}>
                    <button
                      type="button"
                      onClick={() => {
                        navigate(mod.path);
                        onClose();
                      }}
                      className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-md px-3 py-2.5 text-left transition-colors hover:bg-[var(--bg-surface-hover)]"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <Icon className="h-4 w-4 shrink-0 text-[var(--accent-primary)] dark:text-[var(--accent-highlight)]" />
                        <div className="min-w-0">
                          <div className="text-sm font-medium text-[var(--text-primary)]">
                            {mod.label}
                          </div>
                          <div className="truncate text-xs text-[var(--text-secondary)]">
                            {mod.description}
                          </div>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <Badge variant={mod.implemented ? "accent" : "neutral"}>
                          {mod.implemented ? "Active" : `Phase ${mod.phase}`}
                        </Badge>
                        <ArrowRight className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-[var(--border-divider)] bg-[var(--bg-surface-elevated)] px-4 py-2 text-[11px] text-[var(--text-secondary)]">
          <span>Workspace entity search (apps, users, incidents) activates in Phase 1–2</span>
          <kbd className="rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-1.5 py-0.5 text-[10px] text-[var(--text-muted)]">
            ESC
          </kbd>
        </div>
      </div>
    </div>
  );
}
