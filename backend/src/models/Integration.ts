import mongoose, { type Document, Schema } from "mongoose";

export type IntegrationProviderId =
  | "github"
  | "gitlab"
  | "vercel"
  | "aws"
  | "gcp"
  | "mongodb_atlas"
  | "sentry"
  | "slack"
  | "discord"
  | "stripe"
  | "razorpay";

export type IntegrationStatus = "connected" | "error";

export interface IntegrationDocument extends Document {
  _id: mongoose.Types.ObjectId;
  workspaceId: mongoose.Types.ObjectId;
  provider: IntegrationProviderId;
  name: string;
  status: IntegrationStatus;
  encryptedCredentials: string;
  credentialHint: string;
  config: Record<string, string>;
  verificationSummary: string;
  lastVerifiedAt: Date | null;
  lastError: string | null;
  connectedBy: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const integrationSchema = new Schema<IntegrationDocument>(
  {
    workspaceId: {
      type: Schema.Types.ObjectId,
      ref: "Workspace",
      required: true,
      index: true,
    },
    provider: {
      type: String,
      enum: [
        "github",
        "gitlab",
        "vercel",
        "aws",
        "gcp",
        "mongodb_atlas",
        "sentry",
        "slack",
        "discord",
        "stripe",
        "razorpay",
      ],
      required: true,
      index: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 80,
    },
    status: {
      type: String,
      enum: ["connected", "error"],
      default: "error",
      index: true,
    },
    encryptedCredentials: {
      type: String,
      required: true,
      select: false,
    },
    credentialHint: {
      type: String,
      default: "••••••",
      maxlength: 64,
    },
    config: {
      type: Schema.Types.Mixed,
      default: {},
    },
    verificationSummary: {
      type: String,
      default: "",
      maxlength: 240,
    },
    lastVerifiedAt: {
      type: Date,
      default: null,
    },
    lastError: {
      type: String,
      default: null,
      maxlength: 300,
    },
    connectedBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
  },
  {
    timestamps: true,
    collection: "integrations",
  }
);

integrationSchema.index({ workspaceId: 1, provider: 1 });

export const Integration = mongoose.model<IntegrationDocument>("Integration", integrationSchema);
