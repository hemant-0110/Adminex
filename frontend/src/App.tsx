import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { RedirectIfAuthenticated, RequireAuth } from "./components/auth/RouteGuards";
import { BillingPortalPanel } from "./components/billing/BillingPortalPanel";
import { WORKSPACE_MODULES } from "./config/navigation";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { ThemeProvider } from "./context/ThemeContext";
import { AppShell } from "./layouts/AppShell";
import { PublicLayout } from "./layouts/PublicLayout";
import { AiIntelligencePage } from "./pages/AiIntelligencePage";
import { ApplicationDetailPage } from "./pages/ApplicationDetailPage";
import { ApplicationsPage } from "./pages/ApplicationsPage";
import { IncidentsPage } from "./pages/IncidentsPage";
import { IntegrationsPage } from "./pages/IntegrationsPage";
import { ModulePlaceholderPage } from "./pages/ModulePlaceholderPage";
import { MonitoringPage } from "./pages/MonitoringPage";
import { NotFoundPage } from "./pages/NotFoundPage";
import { OverviewPage } from "./pages/OverviewPage";
import { RevenuePage } from "./pages/RevenuePage";
import { SecurityAuditPage } from "./pages/SecurityAuditPage";
import { SettingsPage } from "./pages/SettingsPage";
import { UsersAccessPage } from "./pages/UsersAccessPage";
import { AcceptInvitePage } from "./pages/auth/AcceptInvitePage";
import { ForgotPasswordPage } from "./pages/auth/ForgotPasswordPage";
import { LoginPage } from "./pages/auth/LoginPage";
import { RegisterPage } from "./pages/auth/RegisterPage";
import { ResetPasswordPage } from "./pages/auth/ResetPasswordPage";
import { VerifyEmailPage } from "./pages/auth/VerifyEmailPage";
import {
  ContactPage,
  DocsPage,
  FeaturesPage,
  LandingPage,
  PricingPage,
  PublicIntegrationsPage,
} from "./pages/public/PublicPages";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
    },
  },
});

function RootLayoutGate() {
  const { isAuthenticated, isLoading } = useAuth();
  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--bg-canvas)] text-[var(--text-secondary)]">
        <div className="flex items-center gap-2.5 text-sm">
          <Loader2 className="h-4 w-4 animate-spin text-[var(--accent-primary)]" />
          <span>Loading Adminex...</span>
        </div>
      </div>
    );
  }
  return isAuthenticated ? <AppShell /> : <PublicLayout />;
}

function RootIndexGate() {
  const { isAuthenticated } = useAuth();
  return isAuthenticated ? <OverviewPage /> : <LandingPage />;
}

function BillingPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-[var(--text-primary)]">
          Workspace Plan &amp; Billing
        </h1>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          Manage subscription tier, free trials, metered resource limits, and plan history.
        </p>
      </div>
      <BillingPortalPanel />
    </div>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <BrowserRouter>
            <Routes>
              {/* Adaptive root: Public Landing when signed out, Workspace Overview when signed in */}
              <Route path="/" element={<RootLayoutGate />}>
                <Route index element={<RootIndexGate />} />
              </Route>

              {/* Public commercial website routes */}
              <Route element={<PublicLayout />}>
                <Route path="/welcome" element={<LandingPage />} />
                <Route path="/features" element={<FeaturesPage />} />
                <Route path="/integrations-catalog" element={<PublicIntegrationsPage />} />
                <Route path="/pricing" element={<PricingPage />} />
                <Route path="/docs" element={<DocsPage />} />
                <Route path="/contact" element={<ContactPage />} />
              </Route>

              {/* Public auth routes (redirect to / if already signed in) */}
              <Route element={<RedirectIfAuthenticated />}>
                <Route path="/login" element={<LoginPage />} />
                <Route path="/register" element={<RegisterPage />} />
                <Route path="/forgot-password" element={<ForgotPasswordPage />} />
                <Route path="/reset-password" element={<ResetPasswordPage />} />
              </Route>

              {/* Email verification works whether signed in or not */}
              <Route path="/verify-email" element={<VerifyEmailPage />} />

              {/* Authenticated workspace console routes */}
              <Route element={<RequireAuth />}>
                <Route path="/accept-invite" element={<AcceptInvitePage />} />

                <Route element={<AppShell />}>
                  <Route path="/applications" element={<ApplicationsPage />} />
                  <Route path="/applications/:applicationId" element={<ApplicationDetailPage />} />
                  <Route path="/monitoring" element={<MonitoringPage />} />
                  <Route path="/ai-intelligence" element={<AiIntelligencePage />} />
                  <Route path="/revenue" element={<RevenuePage />} />
                  <Route path="/incidents" element={<IncidentsPage />} />
                  <Route path="/security" element={<SecurityAuditPage />} />
                  <Route path="/integrations" element={<IntegrationsPage />} />
                  <Route path="/users" element={<UsersAccessPage />} />
                  <Route path="/settings" element={<SettingsPage />} />
                  <Route path="/billing" element={<BillingPage />} />

                  {WORKSPACE_MODULES.filter((mod) => !mod.implemented).map((mod) => (
                    <Route
                      key={mod.id}
                      path={mod.path}
                      element={<ModulePlaceholderPage module={mod} />}
                    />
                  ))}
                  <Route path="*" element={<NotFoundPage />} />
                </Route>
              </Route>
            </Routes>
          </BrowserRouter>
        </AuthProvider>
      </QueryClientProvider>
    </ThemeProvider>
  );
}
