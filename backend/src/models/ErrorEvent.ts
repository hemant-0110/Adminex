import mongoose, { type Document, Schema } from "mongoose";
import type { EnvironmentName } from "./ApplicationEnvironment.js";

export type ErrorSeverity = "low" | "medium" | "high" | "critical";
export type ErrorResolutionStatus = "open" | "acknowledged" | "resolved";

export interface ErrorEventDocument extends Document {
  _id: mongoose.Types.ObjectId;
  workspaceId: mongoose.Types.ObjectId;
  applicationId: mongoose.Types.ObjectId;
  environmentId: mongoose.Types.ObjectId;
  environment: EnvironmentName;
  fingerprintHash: string;
  name: string;
  message: string;
  category: string;
  severity: ErrorSeverity;
  stack: string | null;
  context: Record<string, unknown>;
  occurrenceCount: number;
  resolutionStatus: ErrorResolutionStatus;
  firstSeenAt: Date;
  lastSeenAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

const errorEventSchema = new Schema<ErrorEventDocument>(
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
    fingerprintHash: {
      type: String,
      required: true,
    },
    name: {
      type: String,
      default: "Error",
      trim: true,
      maxlength: 120,
    },
    message: {
      type: String,
      required: true,
      trim: true,
      maxlength: 1000,
    },
    category: {
      type: String,
      default: "application",
      trim: true,
      maxlength: 80,
    },
    severity: {
      type: String,
      enum: ["low", "medium", "high", "critical"],
      default: "medium",
    },
    stack: {
      type: String,
      default: null,
      maxlength: 8000,
    },
    context: {
      type: Schema.Types.Mixed,
      default: {},
    },
    occurrenceCount: {
      type: Number,
      default: 1,
      min: 1,
    },
    resolutionStatus: {
      type: String,
      enum: ["open", "acknowledged", "resolved"],
      default: "open",
      index: true,
    },
    firstSeenAt: {
      type: Date,
      default: Date.now,
    },
    lastSeenAt: {
      type: Date,
      default: Date.now,
      index: true,
    },
  },
  {
    timestamps: true,
    collection: "errorEvents",
  }
);

errorEventSchema.index(
  { applicationId: 1, environmentId: 1, fingerprintHash: 1, resolutionStatus: 1 },
  { unique: false }
);
errorEventSchema.index({ applicationId: 1, lastSeenAt: -1 });

export const ErrorEvent = mongoose.model<ErrorEventDocument>(
  "ErrorEvent",
  errorEventSchema
);
