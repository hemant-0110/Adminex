import mongoose from "mongoose";
import {
  Notification,
  type NotificationCategory,
  type NotificationSeverity,
} from "../models/Notification.js";
import {
  NotificationChannel,
  type NotificationChannelType,
} from "../models/NotificationChannel.js";
import { BadRequestError, NotFoundError } from "../utils/AppError.js";
import { sendAlertNotificationEmail } from "./email.service.js";

const SEVERITY_RANK: Record<NotificationSeverity, number> = {
  info: 1,
  warning: 2,
  critical: 3,
};

async function dispatchExternalChannel(
  channel: {
    _id: mongoose.Types.ObjectId;
    type: NotificationChannelType;
    target: string;
    lastDispatchedAt: Date | null;
    lastError: string | null;
    save: () => Promise<unknown>;
  },
  payload: {
    category: NotificationCategory;
    severity: NotificationSeverity;
    title: string;
    message: string;
  }
): Promise<boolean> {
  try {
    if (channel.type === "email") {
      await sendAlertNotificationEmail(
        channel.target,
        payload.title,
        payload.message,
        payload.severity
      );
    } else if (channel.type === "slack") {
      const res = await fetch(channel.target, {
        method: "POST",
        signal: AbortSignal.timeout(5000),
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: `*[Adminex ${payload.severity.toUpperCase()}]* ${payload.title}\n${payload.message}`,
        }),
      });
      if (!res.ok) throw new Error(`Slack webhook returned HTTP ${res.status}`);
    } else if (channel.type === "discord") {
      const res = await fetch(channel.target, {
        method: "POST",
        signal: AbortSignal.timeout(5000),
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          content: `**[Adminex ${payload.severity.toUpperCase()}]** ${payload.title}\n${payload.message}`,
        }),
      });
      if (!res.ok) throw new Error(`Discord webhook returned HTTP ${res.status}`);
    } else if (channel.type === "webhook") {
      const res = await fetch(channel.target, {
        method: "POST",
        signal: AbortSignal.timeout(5000),
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          source: "adminex",
          category: payload.category,
          severity: payload.severity,
          title: payload.title,
          message: payload.message,
          timestamp: new Date().toISOString(),
        }),
      });
      if (!res.ok) throw new Error(`Webhook returned HTTP ${res.status}`);
    }

    channel.lastDispatchedAt = new Date();
    channel.lastError = null;
    await channel.save();
    return true;
  } catch (err) {
    channel.lastError = err instanceof Error ? err.message : "Channel dispatch failed";
    await channel.save();
    return false;
  }
}

export async function emitWorkspaceNotification(input: {
  workspaceId: mongoose.Types.ObjectId;
  applicationId?: mongoose.Types.ObjectId | null;
  incidentId?: mongoose.Types.ObjectId | null;
  category: NotificationCategory;
  severity: NotificationSeverity;
  title: string;
  message: string;
}) {
  const channelsDelivered = ["in_app"];
  const configuredChannels = await NotificationChannel.find({
    workspaceId: input.workspaceId,
    enabled: true,
  });

  for (const ch of configuredChannels) {
    if (SEVERITY_RANK[input.severity] >= SEVERITY_RANK[ch.minSeverity]) {
      const ok = await dispatchExternalChannel(ch, input);
      if (ok) {
        channelsDelivered.push(ch.type);
      }
    }
  }

  const notification = await Notification.create({
    workspaceId: input.workspaceId,
    applicationId: input.applicationId ?? null,
    incidentId: input.incidentId ?? null,
    category: input.category,
    severity: input.severity,
    title: input.title,
    message: input.message,
    readByUserIds: [],
    channelsDelivered: Array.from(new Set(channelsDelivered)),
  });

  return notification;
}

export async function listWorkspaceNotifications(
  workspaceId: mongoose.Types.ObjectId,
  userId: string,
  options: { unreadOnly?: boolean; limit?: number }
) {
  const userObjId = new mongoose.Types.ObjectId(userId);
  const query: Record<string, unknown> = { workspaceId };
  if (options.unreadOnly) {
    query.readByUserIds = { $ne: userObjId };
  }

  const [notifications, unreadCount] = await Promise.all([
    Notification.find(query)
      .sort({ createdAt: -1 })
      .limit(Math.min(50, Math.max(1, options.limit ?? 25))),
    Notification.countDocuments({
      workspaceId,
      readByUserIds: { $ne: userObjId },
    }),
  ]);

  return {
    unreadCount,
    notifications: notifications.map((n) => ({
      id: n._id.toString(),
      category: n.category,
      severity: n.severity,
      title: n.title,
      message: n.message,
      applicationId: n.applicationId ? n.applicationId.toString() : null,
      incidentId: n.incidentId ? n.incidentId.toString() : null,
      isRead: n.readByUserIds.some((id) => id.equals(userObjId)),
      channelsDelivered: n.channelsDelivered,
      createdAt: n.createdAt,
    })),
  };
}

export async function markNotificationRead(
  workspaceId: mongoose.Types.ObjectId,
  notificationId: string,
  userId: string
): Promise<void> {
  if (!mongoose.Types.ObjectId.isValid(notificationId)) {
    throw new BadRequestError("Invalid notificationId");
  }
  const updated = await Notification.updateOne(
    { _id: notificationId, workspaceId },
    { $addToSet: { readByUserIds: new mongoose.Types.ObjectId(userId) } }
  );
  if (updated.matchedCount === 0) {
    throw new NotFoundError("Notification not found");
  }
}

export async function markAllNotificationsRead(
  workspaceId: mongoose.Types.ObjectId,
  userId: string
): Promise<number> {
  const userObjId = new mongoose.Types.ObjectId(userId);
  const res = await Notification.updateMany(
    { workspaceId, readByUserIds: { $ne: userObjId } },
    { $addToSet: { readByUserIds: userObjId } }
  );
  return res.modifiedCount;
}

export async function listNotificationChannels(workspaceId: mongoose.Types.ObjectId) {
  const channels = await NotificationChannel.find({ workspaceId }).sort({ createdAt: -1 });
  return channels.map((ch) => ({
    id: ch._id.toString(),
    name: ch.name,
    type: ch.type,
    target: ch.target,
    minSeverity: ch.minSeverity,
    enabled: ch.enabled,
    lastDispatchedAt: ch.lastDispatchedAt,
    lastError: ch.lastError,
    createdAt: ch.createdAt,
  }));
}

export async function createNotificationChannel(
  workspaceId: mongoose.Types.ObjectId,
  actorId: string,
  input: {
    name: string;
    type: NotificationChannelType;
    target: string;
    minSeverity: NotificationSeverity;
  }
) {
  const ch = await NotificationChannel.create({
    workspaceId,
    name: input.name.trim(),
    type: input.type,
    target: input.target.trim(),
    minSeverity: input.minSeverity,
    enabled: true,
    createdBy: actorId,
  });

  return {
    id: ch._id.toString(),
    name: ch.name,
    type: ch.type,
    target: ch.target,
    minSeverity: ch.minSeverity,
    enabled: ch.enabled,
  };
}

export async function deleteNotificationChannel(
  workspaceId: mongoose.Types.ObjectId,
  channelId: string
): Promise<void> {
  if (!mongoose.Types.ObjectId.isValid(channelId)) {
    throw new BadRequestError("Invalid channelId");
  }
  const res = await NotificationChannel.deleteOne({ _id: channelId, workspaceId });
  if (res.deletedCount === 0) {
    throw new NotFoundError("Notification channel not found");
  }
}
