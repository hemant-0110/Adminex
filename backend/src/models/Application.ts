import mongoose, { type Document, Schema } from "mongoose";

export type ApplicationType =
  | "web"
  | "backend_api"
  | "mobile_backend"
  | "saas"
  | "internal_tool"
  | "other";

export type ApplicationStatus = "active" | "archived";

export interface ApplicationDocument extends Document {
  _id: mongoose.Types.ObjectId;
  workspaceId: mongoose.Types.ObjectId;
  publicAppId: string;
  name: string;
  slug: string;
  description: string;
  logoUrl: string | null;
  appUrl: string | null;
  type: ApplicationType;
  techStack: string[];
  version: string;
  status: ApplicationStatus;
  ownerId: mongoose.Types.ObjectId;
  managementWebhookUrl: string | null;
  managementSigningSecret: string | null;
  archivedAt: Date | null;
  lastActivityAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const applicationSchema = new Schema<ApplicationDocument>(
  {
    workspaceId: {
      type: Schema.Types.ObjectId,
      ref: "Workspace",
      required: true,
      index: true,
    },
    publicAppId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 80,
    },
    slug: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
    },
    description: {
      type: String,
      default: "",
      trim: true,
      maxlength: 500,
    },
    logoUrl: {
      type: String,
      default: null,
      trim: true,
    },
    appUrl: {
      type: String,
      default: null,
      trim: true,
    },
    type: {
      type: String,
      enum: ["web", "backend_api", "mobile_backend", "saas", "internal_tool", "other"],
      required: true,
      default: "web",
    },
    techStack: {
      type: [String],
      default: [],
    },
    version: {
      type: String,
      default: "1.0.0",
      trim: true,
      maxlength: 32,
    },
    status: {
      type: String,
      enum: ["active", "archived"],
      default: "active",
      index: true,
    },
    ownerId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    managementWebhookUrl: {
      type: String,
      default: null,
      trim: true,
    },
    managementSigningSecret: {
      type: String,
      default: null,
      select: false,
    },
    archivedAt: {
      type: Date,
      default: null,
    },
    lastActivityAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    collection: "applications",
  }
);

applicationSchema.index({ workspaceId: 1, slug: 1 }, { unique: true });
applicationSchema.index({ workspaceId: 1, status: 1, createdAt: -1 });

export const Application = mongoose.model<ApplicationDocument>(
  "Application",
  applicationSchema
);
