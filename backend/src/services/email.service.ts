import { env } from "../config/env.js";
import { logger } from "../config/logger.js";

export interface EmailDispatchResult {
  delivered: boolean;
  mode: "resend" | "console_preview";
}

interface SendEmailInput {
  to: string;
  subject: string;
  html: string;
  previewText: string;
}

async function sendEmail(input: SendEmailInput): Promise<EmailDispatchResult> {
  if (env.RESEND_API_KEY) {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.RESEND_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: env.EMAIL_FROM,
        to: [input.to],
        subject: input.subject,
        html: input.html,
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      logger.error("Resend email dispatch failed", {
        status: response.status,
        errorText,
      });
      throw new Error("Failed to send transactional email via Resend");
    }

    return { delivered: true, mode: "resend" };
  }

  if (!env.isProduction) {
    logger.info("Email preview (RESEND_API_KEY not configured)", {
      to: input.to,
      subject: input.subject,
      preview: input.previewText,
    });
  } else {
    logger.warn("Email skipped in production because RESEND_API_KEY is not configured", {
      subject: input.subject,
    });
  }

  return { delivered: false, mode: "console_preview" };
}

export function sendVerificationEmail(to: string, name: string, rawToken: string) {
  const verifyUrl = `${env.APP_BASE_URL}/verify-email?token=${encodeURIComponent(rawToken)}`;
  return sendEmail({
    to,
    subject: "Verify your Adminex email address",
    html: `<p>Hi ${name},</p><p>Verify your Adminex email address by visiting <a href="${verifyUrl}">${verifyUrl}</a>.</p>`,
    previewText: `Verify email link: ${verifyUrl}`,
  });
}

export function sendPasswordResetEmail(to: string, name: string, rawToken: string) {
  const resetUrl = `${env.APP_BASE_URL}/reset-password?token=${encodeURIComponent(rawToken)}`;
  return sendEmail({
    to,
    subject: "Reset your Adminex password",
    html: `<p>Hi ${name},</p><p>Reset your Adminex password at <a href="${resetUrl}">${resetUrl}</a>. This link expires in 30 minutes.</p>`,
    previewText: `Password reset link: ${resetUrl}`,
  });
}

export function sendWorkspaceInvitationEmail(
  to: string,
  workspaceName: string,
  inviterName: string,
  role: string,
  rawToken: string
) {
  const inviteUrl = `${env.APP_BASE_URL}/accept-invite?token=${encodeURIComponent(rawToken)}`;
  return sendEmail({
    to,
    subject: `You were invited to ${workspaceName} on Adminex`,
    html: `<p>${inviterName} invited you to join <strong>${workspaceName}</strong> as <strong>${role}</strong>.</p><p>Accept invitation: <a href="${inviteUrl}">${inviteUrl}</a></p>`,
    previewText: `Workspace invite link: ${inviteUrl}`,
  });
}

export function sendAlertNotificationEmail(
  to: string,
  title: string,
  message: string,
  severity: string
) {
  return sendEmail({
    to,
    subject: `[Adminex ${severity.toUpperCase()}] ${title}`,
    html: `<p><strong>Severity:</strong> ${severity}</p><p>${message}</p>`,
    previewText: `${title}: ${message}`,
  });
}
