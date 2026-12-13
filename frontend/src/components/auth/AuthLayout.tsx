import { Moon, Sun } from "lucide-react";
import type { ReactNode } from "react";
import { BrandMark } from "../BrandMark";
import { useTheme } from "../../context/ThemeContext";

interface AuthLayoutProps {
  title: string;
  subtitle: string;
  children: ReactNode;
  footer?: ReactNode;
}

export function AuthLayout({ title, subtitle, children, footer }: AuthLayoutProps) {
  const { theme, toggleTheme } = useTheme();

  return (
    <div className="flex min-h-screen flex-col justify-between bg-[var(--bg-canvas)] px-4 py-8 text-[var(--text-primary)]">
      <div className="mx-auto flex w-full max-w-md items-center justify-between">
        <BrandMark onDarkSurface={false} />
        <button
          type="button"
          onClick={toggleTheme}
          aria-label="Toggle color theme"
          className="cursor-pointer rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2 text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]"
        >
          {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </button>
      </div>

      <div className="mx-auto my-8 w-full max-w-md">
        <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 shadow-[var(--shadow-sm)] sm:p-8">
          <div className="mb-6">
            <h1 className="text-xl font-semibold tracking-tight text-[var(--text-primary)]">
              {title}
            </h1>
            <p className="mt-1 text-sm text-[var(--text-secondary)]">{subtitle}</p>
          </div>
          {children}
        </div>
        {footer ? (
          <div className="mt-4 text-center text-xs text-[var(--text-secondary)]">{footer}</div>
        ) : null}
      </div>

      <div className="text-center text-xs text-[var(--text-muted)]">
        Adminex — Your entire digital ecosystem. One control center.
      </div>
    </div>
  );
}
