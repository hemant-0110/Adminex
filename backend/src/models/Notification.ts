import mongoose, { type Document, Schema } from "mongoose";

export type NotificationCategory =
  | "downtime"
  | "api_error"
  | "high_latency"
  | "ai_budget"
  | "usage_threshold"
  | "security_event"
  | "integration_failure"
  | "incident";

export type NotificationSeverity = "info" | "warning" | "critical";

export interface NotificationDocument extends Document {
  _id: mongoose.Types.ObjectId;
  workspaceId: mongoose.Types.ObjectId;
  applicationId: mongoose.Types.ObjectId | null;
  incidentId: mongoose.Types.ObjectId | null;
  category: NotificationCategory;
  severity: NotificationSeverity;
  title: string;
  message: string;
  readByUserIds: mongoose.Types.ObjectId[];
  channelsDelivered: string[];
  createdAt: Date;
}

const notificationSchema = new Schema<NotificationDocument>(
  {
    workspaceId: {
      type: Schema.Types.ObjectId,
      ref: "Workspace",
      required: true,
      index: true,
    },
    applicationId: {
      type: Schema.Types.ObjectId,
      ref: "Application",
      default: null,
      index: true,
    },
    incidentId: {
      type: Schema.Types.ObjectId,
      ref: "Incident",
      default: null,
    },
    category: {
      type: String,
      enum: [
        "downtime",
        "api_error",
        "high_latency",
        "ai_budget",
        "usage_threshold",
        "security_event",
        "integration_failure",
        "incident",
      ],
      required: true,
      index: true,
    },
    severity: {
      type: String,
      enum: ["info", "warning", "critical"],
      default: "info",
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 140,
    },
    message: {
      type: String,
      required: true,
      trim: true,
      maxlength: 600,
    },
    readByUserIds: {
      type: [Schema.Types.ObjectId],
      default: [],
    },
    channelsDelivered: {
      type: [String],
      default: ["in_app"],
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    collection: "notifications",
  }
);

notificationSchema.index({ workspaceId: 1, createdAt: -1 });
notificationSchema.index({ createdAt: 1 }, { expireAfterSeconds: 60 * 24 * 60 * 60 });

export const Notification = mongoose.model<NotificationDocument>(
  "Notification",
  notificationSchema
);
