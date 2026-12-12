import mongoose, { type Document, Schema } from "mongoose";
import type { EnvironmentName } from "./ApplicationEnvironment.js";

export type AlertRuleMetric = "downtime" | "error_rate" | "high_latency" | "traffic_spike";

export interface AlertRuleDocument extends Document {
  _id: mongoose.Types.ObjectId;
  workspaceId: mongoose.Types.ObjectId;
  applicationId: mongoose.Types.ObjectId | null;
  environment: EnvironmentName | "all";
  name: string;
  metric: AlertRuleMetric;
  threshold: number;
  windowMinutes: number;
  enabled: boolean;
  lastTriggeredAt: Date | null;
  createdBy: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const alertRuleSchema = new Schema<AlertRuleDocument>(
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
    environment: {
      type: String,
      enum: ["all", "development", "staging", "production"],
      default: "all",
    },
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 100,
    },
    metric: {
      type: String,
      enum: ["downtime", "error_rate", "high_latency", "traffic_spike"],
      required: true,
    },
    threshold: {
      type: Number,
      required: true,
      min: 1,
    },
    windowMinutes: {
      type: Number,
      default: 15,
      min: 1,
      max: 1440,
    },
    enabled: {
      type: Boolean,
      default: true,
    },
    lastTriggeredAt: {
      type: Date,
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
    collection: "alertRules",
  }
);

alertRuleSchema.index({ workspaceId: 1, enabled: 1 });

export const AlertRule = mongoose.model<AlertRuleDocument>("AlertRule", alertRuleSchema);
