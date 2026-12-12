import mongoose, { type Document, Schema } from "mongoose";

export type EnvironmentName = "development" | "staging" | "production";
export type EnvironmentHealthState = "unknown" | "healthy" | "degraded" | "unhealthy";

export interface ApplicationEnvironmentDocument extends Document {
  _id: mongoose.Types.ObjectId;
  workspaceId: mongoose.Types.ObjectId;
  applicationId: mongoose.Types.ObjectId;
  name: EnvironmentName;
  healthCheckUrl: string | null;
  healthCheckIntervalSec: number;
  allowedOrigins: string[];
  healthStatus: EnvironmentHealthState;
  consecutiveFailures: number;
  lastCheckedAt: Date | null;
  lastSuccessAt: Date | null;
  lastStatusCode: number | null;
  lastLatencyMs: number | null;
  lastError: string | null;
  createdAt: Date;
  updatedAt: Date;
}

const applicationEnvironmentSchema = new Schema<ApplicationEnvironmentDocument>(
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
    name: {
      type: String,
      enum: ["development", "staging", "production"],
      required: true,
    },
    healthCheckUrl: {
      type: String,
      default: null,
      trim: true,
    },
    healthCheckIntervalSec: {
      type: Number,
      default: 60,
      min: 15,
      max: 3600,
    },
    allowedOrigins: {
      type: [String],
      default: [],
    },
    healthStatus: {
      type: String,
      enum: ["unknown", "healthy", "degraded", "unhealthy"],
      default: "unknown",
    },
    consecutiveFailures: {
      type: Number,
      default: 0,
      min: 0,
    },
    lastCheckedAt: {
      type: Date,
      default: null,
    },
    lastSuccessAt: {
      type: Date,
      default: null,
    },
    lastStatusCode: {
      type: Number,
      default: null,
    },
    lastLatencyMs: {
      type: Number,
      default: null,
    },
    lastError: {
      type: String,
      default: null,
    },
  },
  {
    timestamps: true,
    collection: "applicationEnvironments",
  }
);

applicationEnvironmentSchema.index({ applicationId: 1, name: 1 }, { unique: true });

export const ApplicationEnvironment = mongoose.model<ApplicationEnvironmentDocument>(
  "ApplicationEnvironment",
  applicationEnvironmentSchema
);
