import type {
  AuthContextData,
  EmailDeliveryInfo,
  SessionInfo,
  UserProfile,
} from "../types/api";
import { apiDelete, apiGet, apiPatch, apiPost } from "./apiClient";

export async function registerAccount(input: {
  name: string;
  email: string;
  password: string;
  workspaceName?: string;
}): Promise<AuthContextData> {
  const { payload } = await apiPost<AuthContextData>("/auth/register", input);
  return payload.data;
}

export async function loginAccount(input: {
  email: string;
  password: string;
}): Promise<AuthContextData> {
  const { payload } = await apiPost<AuthContextData>("/auth/login", input);
  return payload.data;
}

export async function logoutAccount(): Promise<void> {
  await apiPost("/auth/logout");
}

export async function fetchCurrentSession(): Promise<AuthContextData> {
  const { payload } = await apiGet<AuthContextData>("/auth/me");
  return payload.data;
}

export async function updateProfile(input: {
  name?: string;
  avatarUrl?: string | null;
}): Promise<UserProfile> {
  const { payload } = await apiPatch<{ user: UserProfile }>("/auth/profile", input);
  return payload.data.user;
}

export async function verifyEmail(token: string): Promise<{ user: UserProfile; verified: boolean }> {
  const { payload } = await apiPost<{ user: UserProfile; verified: boolean }>(
    "/auth/verify-email",
    { token }
  );
  return payload.data;
}

export async function resendVerification(): Promise<EmailDeliveryInfo> {
  const { payload } = await apiPost<{ emailDelivery: EmailDeliveryInfo }>(
    "/auth/resend-verification"
  );
  return payload.data.emailDelivery;
}

export async function forgotPassword(email: string): Promise<{ message: string }> {
  const { payload } = await apiPost<{ message: string }>("/auth/forgot-password", { email });
  return payload.data;
}

export async function resetPassword(token: string, password: string): Promise<void> {
  await apiPost("/auth/reset-password", { token, password });
}

export async function listActiveSessions(): Promise<SessionInfo[]> {
  const { payload } = await apiGet<{ sessions: SessionInfo[] }>("/auth/sessions");
  return payload.data.sessions;
}

export async function revokeSession(sessionId: string): Promise<void> {
  await apiDelete(`/auth/sessions/${sessionId}`);
}

export async function logoutAllSessions(): Promise<number> {
  const { payload } = await apiPost<{ revokedCount: number }>("/auth/logout-all");
  return payload.data.revokedCount;
}
