import { Moon, Sun } from "lucide-react";
import { Link, NavLink, Outlet } from "react-router-dom";
import { BrandMark } from "../components/BrandMark";
import { Button } from "../components/ui/Button";
import { useAuth } from "../context/AuthContext";
import { useTheme } from "../context/ThemeContext";

const PUBLIC_NAV = [
  { to: "/welcome", label: "Product" },
  { to: "/features", label: "Features" },
  { to: "/integrations-catalog", label: "Integrations" },
  { to: "/pricing", label: "Pricing" },
  { to: "/docs", label: "Docs" },
  { to: "/contact", label: "Contact" },
];

export function PublicLayout() {
  const { isAuthenticated } = useAuth();
  const { theme, toggleTheme } = useTheme();

  return (
    <div className="flex min-h-screen flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <header className="sticky top-0 z-40 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <Link to={isAuthenticated ? "/welcome" : "/"} className="flex items-center gap-2.5">
            <BrandMark />
          </Link>

          <nav className="hidden items-center gap-6 md:flex" aria-label="Public navigation">
            {PUBLIC_NAV.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  `text-xs font-medium transition-colors ${
                    isActive
                      ? "text-[var(--accent-primary)] dark:text-[var(--accent-highlight)]"
                      : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle color theme"
              className="cursor-pointer rounded-md p-2 text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]"
            >
              {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            {isAuthenticated ? (
              <Link to="/">
                <Button variant="primary" size="sm">
                  Open Console
                </Button>
              </Link>
            ) : (
              <>
                <Link to="/login">
                  <Button variant="ghost" size="sm">
                    Sign In
                  </Button>
                </Link>
                <Link to="/register">
                  <Button variant="primary" size="sm">
                    Start Free
                  </Button>
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1">
        <Outlet />
      </main>

      <footer className="border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] py-10 text-xs text-[var(--text-secondary)]">
        <div className="mx-auto flex max-w-7xl flex-col justify-between gap-6 px-4 sm:flex-row sm:items-center sm:px-6 lg:px-8">
          <div>
            <div className="font-semibold text-[var(--text-primary)]">Adminex</div>
            <p className="mt-1">Your entire digital ecosystem. One control center.</p>
          </div>
          <div className="flex flex-wrap gap-5">
            <Link to="/features" className="hover:text-[var(--text-primary)] hover:underline">
              Features
            </Link>
            <Link to="/integrations-catalog" className="hover:text-[var(--text-primary)] hover:underline">
              Integrations
            </Link>
            <Link to="/pricing" className="hover:text-[var(--text-primary)] hover:underline">
              Pricing
            </Link>
            <Link to="/docs" className="hover:text-[var(--text-primary)] hover:underline">
              Documentation
            </Link>
            <Link to="/contact" className="hover:text-[var(--text-primary)] hover:underline">
              Contact
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
