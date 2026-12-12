import mongoose, { type Document, Schema } from "mongoose";
import type { EnvironmentName } from "./ApplicationEnvironment.js";

export type HealthReportStatus = "healthy" | "degraded" | "unhealthy";

export interface ApplicationHealthCheckDocument extends Document {
  _id: mongoose.Types.ObjectId;
  workspaceId: mongoose.Types.ObjectId;
  applicationId: mongoose.Types.ObjectId;
  environmentId: mongoose.Types.ObjectId;
  environment: EnvironmentName;
  source: "sdk" | "probe";
  status: HealthReportStatus;
  latencyMs: number | null;
  uptimeSeconds: number | null;
  version: string | null;
  checks: Record<string, unknown>;
  recordedAt: Date;
  createdAt: Date;
}

const applicationHealthCheckSchema = new Schema<ApplicationHealthCheckDocument>(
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
      required: true,
      index: true,
    },
    environmentId: {
      type: Schema.Types.ObjectId,
      ref: "ApplicationEnvironment",
      required: true,
      index: true,
    },
    environment: {
      type: String,
      enum: ["development", "staging", "production"],
      required: true,
    },
    source: {
      type: String,
      enum: ["sdk", "probe"],
      default: "sdk",
    },
    status: {
      type: String,
      enum: ["healthy", "degraded", "unhealthy"],
      required: true,
    },
    latencyMs: {
      type: Number,
      default: null,
    },
    uptimeSeconds: {
      type: Number,
      default: null,
    },
    version: {
      type: String,
      default: null,
    },
    checks: {
      type: Schema.Types.Mixed,
      default: {},
    },
    recordedAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    collection: "applicationHealthChecks",
  }
);

applicationHealthCheckSchema.index({ applicationId: 1, environmentId: 1, recordedAt: -1 });
applicationHealthCheckSchema.index({ recordedAt: 1 }, { expireAfterSeconds: 30 * 24 * 60 * 60 });

export const ApplicationHealthCheck = mongoose.model<ApplicationHealthCheckDocument>(
  "ApplicationHealthCheck",
  applicationHealthCheckSchema
);
