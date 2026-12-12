import type { Request, Response } from "express";
import { z } from "zod";
import * as auditService from "../services/audit.service.js";
import * as incidentService from "../services/incident.service.js";
import * as notificationService from "../services/notification.service.js";
import { sendSuccess } from "../utils/apiResponse.js";

const createIncidentSchema = z.object({
  title: z.string().trim().min(3).max(160),
  description: z.string().trim().max(2000).optional(),
  severity: z.enum(["low", "medium", "high", "critical"]).default("medium"),
  applicationId: z.string().trim().nullable().optional(),
  environment: z.enum(["development", "staging", "production"]).nullable().optional(),
  assigneeId: z.string().trim().nullable().optional(),
});

const updateIncidentSchema = z.object({
  status: z.enum(["open", "investigating", "identified", "resolved"]).optional(),
  severity: z.enum(["low", "medium", "high", "critical"]).optional(),
  assigneeId: z.string().trim().nullable().optional(),
  resolutionSummary: z.string().trim().max(2000).nullable().optional(),
});

const addNoteSchema = z.object({
  body: z.string().trim().min(1, "Note cannot be empty").max(1500),
});

const createChannelSchema = z.object({
  name: z.string().trim().min(2).max(80),
  type: z.enum(["email", "slack", "discord", "webhook"]),
  target: z.string().trim().min(3).max(300),
  minSeverity: z.enum(["info", "warning", "critical"]).default("warning"),
});

function getParam(req: Request, key: string): string {
  const val = req.params[key];
  return Array.isArray(val) ? (val[0] ?? "") : (val ?? "");
}

export async function listIncidents(req: Request, res: Response): Promise<void> {
  const status =
    req.query.status === "open" ||
    req.query.status === "investigating" ||
    req.query.status === "identified" ||
    req.query.status === "resolved"
      ? req.query.status
      : undefined;
  const severity =
    req.query.severity === "low" ||
    req.query.severity === "medium" ||
    req.query.severity === "high" ||
    req.query.severity === "critical"
      ? req.query.severity
      : undefined;
  const applicationId =
    typeof req.query.applicationId === "string" && req.query.applicationId.trim()
      ? req.query.applicationId.trim()
      : undefined;

  const data = await incidentService.listIncidents(req.workspace!._id, {
    status,
    severity,
    applicationId,
  });
  sendSuccess(res, req, data);
}

export async function createIncident(req: Request, res: Response): Promise<void> {
  const input = createIncidentSchema.parse(req.body);
  const incident = await incidentService.createIncident(
    req.workspace!._id,
    req.auth!.userId,
    req.auth!.name,
    input
  );
  sendSuccess(res, req, { incident }, 201);
}

export async function updateIncident(req: Request, res: Response): Promise<void> {
  const input = updateIncidentSchema.parse(req.body);
  const incident = await incidentService.updateIncident(
    req.workspace!._id,
    getParam(req, "incidentId"),
    req.auth!.userId,
    req.auth!.name,
    input
  );
  sendSuccess(res, req, { incident });
}

export async function addIncidentNote(req: Request, res: Response): Promise<void> {
  const { body } = addNoteSchema.parse(req.body);
  const result = await incidentService.addIncidentNote(
    req.workspace!._id,
    getParam(req, "incidentId"),
    req.auth!.userId,
    req.auth!.name,
    body
  );
  sendSuccess(res, req, result, 201);
}

export async function listNotifications(req: Request, res: Response): Promise<void> {
  const unreadOnly = req.query.unreadOnly === "true";
  const data = await notificationService.listWorkspaceNotifications(
    req.workspace!._id,
    req.auth!.userId,
    { unreadOnly }
  );
  sendSuccess(res, req, data);
}

export async function markNotificationRead(req: Request, res: Response): Promise<void> {
  await notificationService.markNotificationRead(
    req.workspace!._id,
    getParam(req, "notificationId"),
    req.auth!.userId
  );
  sendSuccess(res, req, { read: true });
}

export async function markAllNotificationsRead(req: Request, res: Response): Promise<void> {
  const updatedCount = await notificationService.markAllNotificationsRead(
    req.workspace!._id,
    req.auth!.userId
  );
  sendSuccess(res, req, { updatedCount });
}

export async function listChannels(req: Request, res: Response): Promise<void> {
  const channels = await notificationService.listNotificationChannels(req.workspace!._id);
  sendSuccess(res, req, { channels });
}

export async function createChannel(req: Request, res: Response): Promise<void> {
  const input = createChannelSchema.parse(req.body);
  const channel = await notificationService.createNotificationChannel(
    req.workspace!._id,
    req.auth!.userId,
    input
  );
  await auditService.recordAuditEvent({
    workspaceId: req.workspace!._id,
    actorId: req.auth!.userId,
    actorEmail: req.auth!.email,
    actorName: req.auth!.name,
    action: "notification_channel.created",
    resource: "notification_channel",
    resourceId: channel.id,
    summary: `Configured ${channel.type} notification channel "${channel.name}"`,
    metadata: { type: channel.type, minSeverity: channel.minSeverity },
  });
  sendSuccess(res, req, { channel }, 201);
}

export async function deleteChannel(req: Request, res: Response): Promise<void> {
  const channelId = getParam(req, "channelId");
  await notificationService.deleteNotificationChannel(req.workspace!._id, channelId);
  await auditService.recordAuditEvent({
    workspaceId: req.workspace!._id,
    actorId: req.auth!.userId,
    actorEmail: req.auth!.email,
    actorName: req.auth!.name,
    action: "notification_channel.deleted",
    resource: "notification_channel",
    resourceId: channelId,
    severity: "warning",
    summary: `Deleted notification delivery channel (${channelId})`,
  });
  sendSuccess(res, req, { deleted: true });
}
