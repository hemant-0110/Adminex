import mongoose, { type Document, Schema } from "mongoose";
import type { AlertRuleMetric } from "./AlertRule.js";
import type { EnvironmentName } from "./ApplicationEnvironment.js";

export type AlertEventState = "triggered" | "resolved";

export interface AlertEventDocument extends Document {
  _id: mongoose.Types.ObjectId;
  workspaceId: mongoose.Types.ObjectId;
  ruleId: mongoose.Types.ObjectId;
  applicationId: mongoose.Types.ObjectId;
  environment: EnvironmentName;
  metric: AlertRuleMetric;
  state: AlertEventState;
  observedValue: number;
  threshold: number;
  message: string;
  recordedAt: Date;
  createdAt: Date;
}

const alertEventSchema = new Schema<AlertEventDocument>(
  {
    workspaceId: {
      type: Schema.Types.ObjectId,
      ref: "Workspace",
      required: true,
      index: true,
    },
    ruleId: {
      type: Schema.Types.ObjectId,
      ref: "AlertRule",
      required: true,
      index: true,
    },
    applicationId: {
      type: Schema.Types.ObjectId,
      ref: "Application",
      required: true,
      index: true,
    },
    environment: {
      type: String,
      enum: ["development", "staging", "production"],
      required: true,
    },
    metric: {
      type: String,
      enum: ["downtime", "error_rate", "high_latency", "traffic_spike"],
      required: true,
    },
    state: {
      type: String,
      enum: ["triggered", "resolved"],
      default: "triggered",
    },
    observedValue: {
      type: Number,
      required: true,
    },
    threshold: {
      type: Number,
      required: true,
    },
    message: {
      type: String,
      required: true,
      trim: true,
      maxlength: 300,
    },
    recordedAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    collection: "alertEvents",
  }
);

alertEventSchema.index({ workspaceId: 1, recordedAt: -1 });
alertEventSchema.index({ recordedAt: 1 }, { expireAfterSeconds: 30 * 24 * 60 * 60 });

export const AlertEvent = mongoose.model<AlertEventDocument>("AlertEvent", alertEventSchema);
