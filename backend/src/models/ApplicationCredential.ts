import mongoose, { type Document, Schema } from "mongoose";

export type CredentialStatus = "active" | "revoked";

export interface ApplicationCredentialDocument extends Document {
  _id: mongoose.Types.ObjectId;
  workspaceId: mongoose.Types.ObjectId;
  applicationId: mongoose.Types.ObjectId;
  environmentId: mongoose.Types.ObjectId;
  label: string;
  publicKey: string;
  secretHash: string;
  keyPrefix: string;
  lastFour: string;
  status: CredentialStatus;
  lastUsedAt: Date | null;
  createdBy: mongoose.Types.ObjectId;
  revokedAt: Date | null;
  revokedBy: mongoose.Types.ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
}

const applicationCredentialSchema = new Schema<ApplicationCredentialDocument>(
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
    label: {
      type: String,
      default: "Primary SDK Key",
      trim: true,
      maxlength: 60,
    },
    publicKey: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    secretHash: {
      type: String,
      required: true,
      select: false,
    },
    keyPrefix: {
      type: String,
      required: true,
      trim: true,
    },
    lastFour: {
      type: String,
      required: true,
      trim: true,
    },
    status: {
      type: String,
      enum: ["active", "revoked"],
      default: "active",
      index: true,
    },
    lastUsedAt: {
      type: Date,
      default: null,
    },
    createdBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    revokedAt: {
      type: Date,
      default: null,
    },
    revokedBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
  },
  {
    timestamps: true,
    collection: "applicationCredentials",
  }
);

applicationCredentialSchema.index({ environmentId: 1, status: 1, createdAt: -1 });
applicationCredentialSchema.index({ secretHash: 1 }, { unique: true });

export const ApplicationCredential = mongoose.model<ApplicationCredentialDocument>(
  "ApplicationCredential",
  applicationCredentialSchema
);
