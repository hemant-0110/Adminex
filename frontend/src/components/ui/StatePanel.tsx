import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";

interface StatePanelProps {
  icon: LucideIcon;
  title: string;
  description: string;
  badge?: ReactNode;
  action?: ReactNode;
  tone?: "default" | "error";
}

export function StatePanel({
  icon: Icon,
  title,
  description,
  badge,
  action,
  tone = "default",
}: StatePanelProps) {
  const iconWrapClass =
    tone === "error"
      ? "border-rose-200 bg-rose-50 text-rose-600 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-400"
      : "border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] text-[var(--accent-primary)] dark:text-[var(--accent-highlight)]";

  return (
    <div className="flex flex-col items-center justify-center px-6 py-10 text-center">
      <div
        className={`mb-3 flex h-11 w-11 items-center justify-center rounded-lg border ${iconWrapClass}`}
      >
        <Icon className="h-5 w-5" />
      </div>
      {badge ? <div className="mb-2">{badge}</div> : null}
      <h3 className="text-sm font-semibold text-[var(--text-primary)]">{title}</h3>
      <p className="mt-1.5 max-w-md text-xs leading-relaxed text-[var(--text-secondary)]">
        {description}
      </p>
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}
