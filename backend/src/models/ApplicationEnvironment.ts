import mongoose, { type Document, Schema } from "mongoose";

export type EnvironmentName = "development" | "staging" | "production";

export interface ApplicationEnvironmentDocument extends Document {
  _id: mongoose.Types.ObjectId;
  workspaceId: mongoose.Types.ObjectId;
  applicationId: mongoose.Types.ObjectId;
  name: EnvironmentName;
  healthCheckUrl: string | null;
  healthCheckIntervalSec: number;
  allowedOrigins: string[];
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
