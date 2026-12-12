import mongoose, { type Document, Schema } from "mongoose";
import type { EnvironmentName } from "./ApplicationEnvironment.js";

export type ExternalUserStatus = "active" | "suspended" | "pending" | "disabled";

export interface ExternalAppUserDocument extends Document {
  _id: mongoose.Types.ObjectId;
  workspaceId: mongoose.Types.ObjectId;
  applicationId: mongoose.Types.ObjectId;
  environment: EnvironmentName;
  externalUserId: string;
  displayName: string;
  email: string | null;
  status: ExternalUserStatus;
  metadata: Record<string, unknown>;
  registeredAt: Date;
  lastActivityAt: Date | null;
  sessionsRevokedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const externalAppUserSchema = new Schema<ExternalAppUserDocument>(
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
    environment: {
      type: String,
      enum: ["development", "staging", "production"],
      default: "production",
    },
    externalUserId: {
      type: String,
      required: true,
      trim: true,
      maxlength: 160,
    },
    displayName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    email: {
      type: String,
      default: null,
      lowercase: true,
      trim: true,
      maxlength: 160,
    },
    status: {
      type: String,
      enum: ["active", "suspended", "pending", "disabled"],
      default: "active",
      index: true,
    },
    metadata: {
      type: Schema.Types.Mixed,
      default: {},
    },
    registeredAt: {
      type: Date,
      default: Date.now,
    },
    lastActivityAt: {
      type: Date,
      default: null,
    },
    sessionsRevokedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    collection: "externalAppUsers",
  }
);

externalAppUserSchema.index({ applicationId: 1, externalUserId: 1 }, { unique: true });
externalAppUserSchema.index({ workspaceId: 1, status: 1, lastActivityAt: -1 });

export const ExternalAppUser = mongoose.model<ExternalAppUserDocument>(
  "ExternalAppUser",
  externalAppUserSchema
);
