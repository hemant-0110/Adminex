import type { Request, Response } from "express";
import { z } from "zod";
import * as authService from "../services/auth.service.js";
import { sendSuccess } from "../utils/apiResponse.js";
import { clearAuthCookies, REFRESH_TOKEN_COOKIE, setAuthCookies } from "../utils/cookies.js";

const registerSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters").max(100),
  email: z.string().trim().email("Provide a valid email address"),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .max(128, "Password cannot exceed 128 characters"),
  workspaceName: z.string().trim().min(2).max(80).optional(),
});

const loginSchema = z.object({
  email: z.string().trim().email("Provide a valid email address"),
  password: z.string().min(1, "Password is required"),
});

const verifyEmailSchema = z.object({
  token: z.string().trim().min(10, "Verification token is required"),
});

const forgotPasswordSchema = z.object({
  email: z.string().trim().email("Provide a valid email address"),
});

const resetPasswordSchema = z.object({
  token: z.string().trim().min(10, "Reset token is required"),
  password: z.string().min(8, "Password must be at least 8 characters").max(128),
});

const updateProfileSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters").max(100).optional(),
  avatarUrl: z
    .string()
    .trim()
    .url("Avatar must be a valid URL")
    .nullable()
    .optional(),
});

function getRequestSessionMeta(req: Request) {
  return {
    userAgent: req.header("user-agent") ?? "Unknown client",
    ipAddress: req.ip ?? req.socket.remoteAddress ?? "unknown",
  };
}

export async function register(req: Request, res: Response): Promise<void> {
  const input = registerSchema.parse(req.body);
  const result = await authService.registerUser(input, getRequestSessionMeta(req));

  setAuthCookies(res, result.accessToken, result.refreshToken);

  sendSuccess(
    res,
    req,
    {
      user: result.user,
      workspaces: result.workspaces,
      emailDelivery: result.emailDelivery,
    },
    201
  );
}

export async function login(req: Request, res: Response): Promise<void> {
  const input = loginSchema.parse(req.body);
  const result = await authService.loginUser(input, getRequestSessionMeta(req));

  setAuthCookies(res, result.accessToken, result.refreshToken);

  sendSuccess(res, req, {
    user: result.user,
    workspaces: result.workspaces,
  });
}

export async function refresh(req: Request, res: Response): Promise<void> {
  const rawRefreshToken = req.cookies?.[REFRESH_TOKEN_COOKIE] as string | undefined;
  const result = await authService.refreshSession(rawRefreshToken);

  setAuthCookies(res, result.accessToken, result.refreshToken);

  sendSuccess(res, req, {
    user: result.user,
    workspaces: result.workspaces,
  });
}

export async function logout(req: Request, res: Response): Promise<void> {
  if (req.auth?.sessionId) {
    await authService.logoutCurrentSession(req.auth.sessionId);
  } else {
    const rawRefreshToken = req.cookies?.[REFRESH_TOKEN_COOKIE] as string | undefined;
    await authService.logoutByRefreshToken(rawRefreshToken);
  }

  clearAuthCookies(res);
  sendSuccess(res, req, { loggedOut: true });
}

export async function me(req: Request, res: Response): Promise<void> {
  const context = await authService.getCurrentUserContext(req.auth!.userId);
  sendSuccess(res, req, context);
}

export async function updateProfile(req: Request, res: Response): Promise<void> {
  const input = updateProfileSchema.parse(req.body);
  const user = await authService.updateUserProfile(req.auth!.userId, input);
  sendSuccess(res, req, { user });
}

export async function verifyEmail(req: Request, res: Response): Promise<void> {
  const input = verifyEmailSchema.parse(req.body);
  const user = await authService.verifyEmailToken(input.token);
  sendSuccess(res, req, { user, verified: true });
}

export async function resendVerification(req: Request, res: Response): Promise<void> {
  const delivery = await authService.resendVerificationEmail(req.auth!.userId);
  sendSuccess(res, req, { emailDelivery: delivery });
}

export async function forgotPassword(req: Request, res: Response): Promise<void> {
  const input = forgotPasswordSchema.parse(req.body);
  await authService.requestPasswordReset(input.email);
  sendSuccess(res, req, {
    message: "If an account exists for that email, password reset instructions have been issued.",
  });
}

export async function resetPassword(req: Request, res: Response): Promise<void> {
  const input = resetPasswordSchema.parse(req.body);
  await authService.resetPasswordWithToken(input.token, input.password);
  clearAuthCookies(res);
  sendSuccess(res, req, { reset: true });
}

export async function listSessions(req: Request, res: Response): Promise<void> {
  const sessions = await authService.listActiveSessions(
    req.auth!.userId,
    req.auth!.sessionId
  );
  sendSuccess(res, req, { sessions });
}

export async function revokeSession(req: Request, res: Response): Promise<void> {
  const sessionId = Array.isArray(req.params.sessionId)
    ? req.params.sessionId[0]
    : req.params.sessionId;
  await authService.revokeSessionById(req.auth!.userId, sessionId ?? "");
  if (sessionId === req.auth!.sessionId) {
    clearAuthCookies(res);
  }
  sendSuccess(res, req, { revoked: true });
}

export async function logoutAllSessions(req: Request, res: Response): Promise<void> {
  const revokedCount = await authService.revokeAllUserSessions(req.auth!.userId);
  clearAuthCookies(res);
  sendSuccess(res, req, { revokedCount });
}
