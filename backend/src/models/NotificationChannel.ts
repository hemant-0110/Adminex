import mongoose, { type Document, Schema } from "mongoose";
import type { NotificationSeverity } from "./Notification.js";

export type NotificationChannelType = "email" | "slack" | "discord" | "webhook";

export interface NotificationChannelDocument extends Document {
  _id: mongoose.Types.ObjectId;
  workspaceId: mongoose.Types.ObjectId;
  name: string;
  type: NotificationChannelType;
  target: string;
  minSeverity: NotificationSeverity;
  enabled: boolean;
  lastDispatchedAt: Date | null;
  lastError: string | null;
  createdBy: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const notificationChannelSchema = new Schema<NotificationChannelDocument>(
  {
    workspaceId: {
      type: Schema.Types.ObjectId,
      ref: "Workspace",
      required: true,
      index: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80,
    },
    type: {
      type: String,
      enum: ["email", "slack", "discord", "webhook"],
      required: true,
    },
    target: {
      type: String,
      required: true,
      trim: true,
      maxlength: 300,
    },
    minSeverity: {
      type: String,
      enum: ["info", "warning", "critical"],
      default: "warning",
    },
    enabled: {
      type: Boolean,
      default: true,
    },
    lastDispatchedAt: {
      type: Date,
      default: null,
    },
    lastError: {
      type: String,
      default: null,
    },
    createdBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
  },
  {
    timestamps: true,
    collection: "notificationChannels",
  }
);

notificationChannelSchema.index({ workspaceId: 1, enabled: 1 });

export const NotificationChannel = mongoose.model<NotificationChannelDocument>(
  "NotificationChannel",
  notificationChannelSchema
);
