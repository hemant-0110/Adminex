import mongoose, { type Document, Schema } from "mongoose";
import type { EnvironmentName } from "./ApplicationEnvironment.js";

export interface ApiMetricDocument extends Document {
  _id: mongoose.Types.ObjectId;
  workspaceId: mongoose.Types.ObjectId;
  applicationId: mongoose.Types.ObjectId;
  environmentId: mongoose.Types.ObjectId;
  environment: EnvironmentName;
  endpoint: string;
  method: string;
  statusCode: number;
  durationMs: number;
  recordedAt: Date;
  createdAt: Date;
}

const apiMetricSchema = new Schema<ApiMetricDocument>(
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
    endpoint: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200,
    },
    method: {
      type: String,
      required: true,
      uppercase: true,
      trim: true,
      maxlength: 12,
    },
    statusCode: {
      type: Number,
      required: true,
      min: 100,
      max: 599,
    },
    durationMs: {
      type: Number,
      required: true,
      min: 0,
    },
    recordedAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    collection: "apiMetrics",
  }
);

apiMetricSchema.index({ applicationId: 1, recordedAt: -1 });
apiMetricSchema.index({ recordedAt: 1 }, { expireAfterSeconds: 30 * 24 * 60 * 60 });

export const ApiMetric = mongoose.model<ApiMetricDocument>("ApiMetric", apiMetricSchema);
