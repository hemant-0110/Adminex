import mongoose, { type Document, Schema } from "mongoose";
import type { EnvironmentName } from "./ApplicationEnvironment.js";

export interface ApplicationEventDocument extends Document {
  _id: mongoose.Types.ObjectId;
  workspaceId: mongoose.Types.ObjectId;
  applicationId: mongoose.Types.ObjectId;
  environmentId: mongoose.Types.ObjectId;
  environment: EnvironmentName;
  name: string;
  externalUserId: string | null;
  properties: Record<string, unknown>;
  recordedAt: Date;
  createdAt: Date;
}

const applicationEventSchema = new Schema<ApplicationEventDocument>(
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
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },
    externalUserId: {
      type: String,
      default: null,
      trim: true,
      maxlength: 120,
    },
    properties: {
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
    collection: "applicationEvents",
  }
);

applicationEventSchema.index({ applicationId: 1, recordedAt: -1 });
applicationEventSchema.index({ recordedAt: 1 }, { expireAfterSeconds: 30 * 24 * 60 * 60 });

export const ApplicationEvent = mongoose.model<ApplicationEventDocument>(
  "ApplicationEvent",
  applicationEventSchema
);
