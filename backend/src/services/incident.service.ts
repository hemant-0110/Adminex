import mongoose from "mongoose";
import { Application } from "../models/Application.js";
import type { EnvironmentName } from "../models/ApplicationEnvironment.js";
import {
  Incident,
  type IncidentSeverity,
  type IncidentStatus,
} from "../models/Incident.js";
import { User } from "../models/User.js";
import { WorkspaceActivity } from "../models/WorkspaceActivity.js";
import { WorkspaceMember } from "../models/WorkspaceMember.js";
import { BadRequestError, NotFoundError } from "../utils/AppError.js";
import { recordAuditEvent } from "./audit.service.js";
import { emitWorkspaceNotification } from "./notification.service.js";

export async function listIncidents(
  workspaceId: mongoose.Types.ObjectId,
  filters: {
    status?: IncidentStatus;
    severity?: IncidentSeverity;
    applicationId?: string;
  }
) {
  const query: Record<string, unknown> = { workspaceId };
  if (filters.status) query.status = filters.status;
  if (filters.severity) query.severity = filters.severity;
  if (filters.applicationId) {
    if (!mongoose.Types.ObjectId.isValid(filters.applicationId)) {
      throw new BadRequestError("Invalid applicationId filter");
    }
    query.applicationId = new mongoose.Types.ObjectId(filters.applicationId);
  }

  const [incidents, apps, members] = await Promise.all([
    Incident.find(query).sort({ createdAt: -1 }).limit(100),
    Application.find({ workspaceId }).select("_id name"),
    WorkspaceMember.find({ workspaceId }).select("userId role"),
  ]);

  const memberUserIds = members.map((m) => m.userId);
  const users = await User.find({ _id: { $in: memberUserIds } }).select("_id name email");

  const appMap = new Map(apps.map((a) => [a._id.toString(), a.name]));
  const userMap = new Map(users.map((u) => [u._id.toString(), u]));

  return {
    incidents: incidents.map((inc) => {
      const assignee = inc.assigneeId ? userMap.get(inc.assigneeId.toString()) : null;
      return {
        id: inc._id.toString(),
        applicationId: inc.applicationId ? inc.applicationId.toString() : null,
        applicationName: inc.applicationId
          ? (appMap.get(inc.applicationId.toString()) ?? "Application")
          : "Workspace",
        environment: inc.environment,
        title: inc.title,
        description: inc.description,
        severity: inc.severity,
        status: inc.status,
        source: inc.source,
        assignee: assignee
          ? { id: assignee._id.toString(), name: assignee.name, email: assignee.email }
          : null,
        resolutionSummary: inc.resolutionSummary,
        notes: inc.notes,
        timeline: inc.timeline,
        resolvedAt: inc.resolvedAt,
        createdAt: inc.createdAt,
        updatedAt: inc.updatedAt,
      };
    }),
    applications: apps.map((a) => ({ id: a._id.toString(), name: a.name })),
    members: users.map((u) => ({ id: u._id.toString(), name: u.name, email: u.email })),
  };
}

export async function createIncident(
  workspaceId: mongoose.Types.ObjectId,
  actorId: string,
  actorName: string,
  input: {
    title: string;
    description?: string;
    severity: IncidentSeverity;
    applicationId?: string | null;
    environment?: EnvironmentName | null;
    assigneeId?: string | null;
  }
) {
  let appObjId: mongoose.Types.ObjectId | null = null;
  if (input.applicationId) {
    if (!mongoose.Types.ObjectId.isValid(input.applicationId)) {
      throw new BadRequestError("Invalid applicationId");
    }
    const app = await Application.findOne({ _id: input.applicationId, workspaceId });
    if (!app) {
      throw new NotFoundError("Application not found in this workspace");
    }
    appObjId = app._id;
  }

  let assigneeObjId: mongoose.Types.ObjectId | null = null;
  if (input.assigneeId) {
    if (!mongoose.Types.ObjectId.isValid(input.assigneeId)) {
      throw new BadRequestError("Invalid assigneeId");
    }
    const member = await WorkspaceMember.findOne({
      workspaceId,
      userId: input.assigneeId,
    });
    if (!member) {
      throw new BadRequestError("Assignee must be a member of this workspace");
    }
    assigneeObjId = member.userId;
  }

  const incident = await Incident.create({
    workspaceId,
    applicationId: appObjId,
    environment: input.environment ?? null,
    title: input.title.trim(),
    description: input.description?.trim() ?? "",
    severity: input.severity,
    status: "open",
    source: "manual",
    assigneeId: assigneeObjId,
    createdBy: actorId,
    timeline: [
      {
        actorName,
        event: `Opened incident (${input.severity})`,
        createdAt: new Date(),
      },
    ],
  });

  await Promise.all([
    emitWorkspaceNotification({
      workspaceId,
      applicationId: appObjId,
      incidentId: incident._id,
      category: "incident",
      severity:
        input.severity === "critical" || input.severity === "high" ? "critical" : "warning",
      title: `Incident Opened: ${incident.title}`,
      message: incident.description || `Severity: ${incident.severity}`,
    }),
    WorkspaceActivity.create({
      workspaceId,
      actorId,
      actorName,
      action: "incident.created",
      summary: `Opened incident "${incident.title}" (${incident.severity})`,
      metadata: { incidentId: incident._id.toString() },
    }),
    recordAuditEvent({
      workspaceId,
      applicationId: appObjId,
      actorId,
      actorName,
      action: "incident.created",
      resource: "incident",
      resourceId: incident._id.toString(),
      severity: input.severity === "critical" || input.severity === "high" ? "warning" : "info",
      summary: `Opened incident "${incident.title}" (${incident.severity})`,
      metadata: { environment: input.environment ?? null, severity: input.severity },
    }),
  ]);

  return {
    id: incident._id.toString(),
    title: incident.title,
    status: incident.status,
    severity: incident.severity,
  };
}

export async function ensureProbeIncident(
  workspaceId: mongoose.Types.ObjectId,
  applicationId: mongoose.Types.ObjectId,
  appName: string,
  environment: EnvironmentName,
  errorMessage: string
) {
  const existing = await Incident.findOne({
    workspaceId,
    applicationId,
    environment,
    source: "health_probe",
    status: { $in: ["open", "investigating", "identified"] },
  });

  if (existing) {
    existing.timeline.push({
      actorName: "Adminex Monitor",
      event: `Health probe still failing: ${errorMessage}`,
      createdAt: new Date(),
    });
    await existing.save();
    return existing;
  }

  const incident = await Incident.create({
    workspaceId,
    applicationId,
    environment,
    title: `${appName} (${environment}) health check failure`,
    description: `Automated health probe failed: ${errorMessage}`,
    severity: environment === "production" ? "critical" : "high",
    status: "open",
    source: "health_probe",
    timeline: [
      {
        actorName: "Adminex Monitor",
        event: `Incident auto-created from failed health probe (${errorMessage})`,
        createdAt: new Date(),
      },
    ],
  });

  await emitWorkspaceNotification({
    workspaceId,
    applicationId,
    incidentId: incident._id,
    category: "downtime",
    severity: "critical",
    title: `Outage Detected: ${appName} (${environment})`,
    message: `Health check failed (${errorMessage}). Incident #${incident._id.toString().slice(-6)} opened.`,
  });

  return incident;
}

export async function updateIncident(
  workspaceId: mongoose.Types.ObjectId,
  incidentId: string,
  actorId: string,
  actorName: string,
  input: {
    status?: IncidentStatus;
    severity?: IncidentSeverity;
    assigneeId?: string | null;
    resolutionSummary?: string | null;
  }
) {
  if (!mongoose.Types.ObjectId.isValid(incidentId)) {
    throw new BadRequestError("Invalid incidentId");
  }

  const incident = await Incident.findOne({ _id: incidentId, workspaceId });
  if (!incident) {
    throw new NotFoundError("Incident not found in this workspace");
  }

  const timelineEvents: string[] = [];

  if (input.status !== undefined && input.status !== incident.status) {
    timelineEvents.push(`Status changed from ${incident.status} to ${input.status}`);
    incident.status = input.status;
    if (input.status === "resolved") {
      incident.resolvedAt = new Date();
    } else {
      incident.resolvedAt = null;
    }
  }

  if (input.severity !== undefined && input.severity !== incident.severity) {
    timelineEvents.push(`Severity changed to ${input.severity}`);
    incident.severity = input.severity;
  }

  if (input.assigneeId !== undefined) {
    if (!input.assigneeId) {
      incident.assigneeId = null;
      timelineEvents.push("Unassigned incident owner");
    } else {
      if (!mongoose.Types.ObjectId.isValid(input.assigneeId)) {
        throw new BadRequestError("Invalid assigneeId");
      }
      const member = await WorkspaceMember.findOne({
        workspaceId,
        userId: input.assigneeId,
      });
      if (!member) {
        throw new BadRequestError("Assignee must be a member of this workspace");
      }
      const assigneeUser = await User.findById(member.userId).select("name");
      incident.assigneeId = member.userId;
      timelineEvents.push(`Assigned to ${assigneeUser?.name ?? "member"}`);
    }
  }

  if (input.resolutionSummary !== undefined) {
    incident.resolutionSummary = input.resolutionSummary?.trim() || null;
  }

  for (const ev of timelineEvents) {
    incident.timeline.push({ actorName, event: ev, createdAt: new Date() });
  }

  await incident.save();

  if (input.status === "resolved") {
    await emitWorkspaceNotification({
      workspaceId,
      applicationId: incident.applicationId,
      incidentId: incident._id,
      category: "incident",
      severity: "info",
      title: `Incident Resolved: ${incident.title}`,
      message: incident.resolutionSummary || `Marked resolved by ${actorName}.`,
    });
  }

  await WorkspaceActivity.create({
    workspaceId,
    actorId,
    actorName,
    action: "incident.updated",
    summary: `Updated incident "${incident.title}" (${incident.status})`,
    metadata: { incidentId: incident._id.toString() },
  });

  await recordAuditEvent({
    workspaceId,
    applicationId: incident.applicationId,
    actorId,
    actorName,
    action: "incident.updated",
    resource: "incident",
    resourceId: incident._id.toString(),
    summary: `Updated incident "${incident.title}" to status "${incident.status}"`,
    metadata: { status: incident.status, severity: incident.severity },
  });

  return {
    id: incident._id.toString(),
    status: incident.status,
    severity: incident.severity,
    resolvedAt: incident.resolvedAt,
  };
}

export async function addIncidentNote(
  workspaceId: mongoose.Types.ObjectId,
  incidentId: string,
  actorId: string,
  actorName: string,
  body: string
) {
  if (!mongoose.Types.ObjectId.isValid(incidentId)) {
    throw new BadRequestError("Invalid incidentId");
  }
  const incident = await Incident.findOne({ _id: incidentId, workspaceId });
  if (!incident) {
    throw new NotFoundError("Incident not found in this workspace");
  }

  const now = new Date();
  incident.notes.push({
    authorId: new mongoose.Types.ObjectId(actorId),
    authorName: actorName,
    body: body.trim(),
    createdAt: now,
  });
  incident.timeline.push({
    actorName,
    event: `Added investigation note`,
    createdAt: now,
  });
  await incident.save();

  return { notesCount: incident.notes.length };
}
