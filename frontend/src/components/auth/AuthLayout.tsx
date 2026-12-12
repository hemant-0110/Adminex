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
          className="cursor-pointer rounded-md border border-slate-200 bg-white p-2 text-slate-600 transition-colors hover:bg-slate-50 dark:border-[#233a63] dark:bg-[#0b162c] dark:text-slate-300 dark:hover:bg-[#10203d]"
        >
          {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </button>
      </div>

      <div className="mx-auto my-8 w-full max-w-md">
        <div className="rounded-lg border border-slate-200 bg-white p-6 shadow-sm sm:p-8 dark:border-[#182949] dark:bg-[#0b162c]">
          <div className="mb-6">
            <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-white">
              {title}
            </h1>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{subtitle}</p>
          </div>
          {children}
        </div>
        {footer ? <div className="mt-4 text-center text-xs text-slate-500">{footer}</div> : null}
      </div>

      <div className="text-center text-xs text-slate-500 dark:text-slate-500">
        Adminex — Your entire digital ecosystem. One control center.
      </div>
    </div>
  );
}
