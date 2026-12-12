import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { RedirectIfAuthenticated, RequireAuth } from "./components/auth/RouteGuards";
import { WORKSPACE_MODULES } from "./config/navigation";
import { AuthProvider } from "./context/AuthContext";
import { ThemeProvider } from "./context/ThemeContext";
import { AppShell } from "./layouts/AppShell";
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

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
    },
  },
});

export default function App() {
  return (
    <ThemeProvider>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <BrowserRouter>
            <Routes>
              {/* Public auth routes (redirect to / if already signed in) */}
              <Route element={<RedirectIfAuthenticated />}>
                <Route path="/login" element={<LoginPage />} />
                <Route path="/register" element={<RegisterPage />} />
                <Route path="/forgot-password" element={<ForgotPasswordPage />} />
                <Route path="/reset-password" element={<ResetPasswordPage />} />
              </Route>

              {/* Email verification works whether signed in or not */}
              <Route path="/verify-email" element={<VerifyEmailPage />} />

              {/* Authenticated routes */}
              <Route element={<RequireAuth />}>
                <Route path="/accept-invite" element={<AcceptInvitePage />} />

                <Route element={<AppShell />}>
                  <Route path="/" element={<OverviewPage />} />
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
