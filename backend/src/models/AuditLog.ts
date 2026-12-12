import mongoose, { type Document, Schema } from "mongoose";
import { ForbiddenError } from "../utils/AppError.js";

export type AuditOutcome = "success" | "failure" | "blocked";
export type AuditSeverity = "info" | "warning" | "critical";

export interface AuditRequestContext {
  ipAddress: string;
  userAgent: string;
  requestId: string | null;
}

export interface AuditLogDocument extends Document {
  _id: mongoose.Types.ObjectId;
  workspaceId: mongoose.Types.ObjectId;
  applicationId: mongoose.Types.ObjectId | null;
  actorId: mongoose.Types.ObjectId | null;
  actorEmail: string;
  actorName: string;
  action: string;
  resource: string;
  resourceId: string | null;
  outcome: AuditOutcome;
  severity: AuditSeverity;
  summary: string;
  metadata: Record<string, unknown>;
  requestContext: AuditRequestContext;
  createdAt: Date;
}

const auditLogSchema = new Schema<AuditLogDocument>(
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
      default: null,
      index: true,
    },
    actorId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      default: null,
      index: true,
    },
    actorEmail: {
      type: String,
      default: "system",
      trim: true,
      lowercase: true,
      maxlength: 200,
    },
    actorName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    action: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
      index: true,
    },
    resource: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80,
      index: true,
    },
    resourceId: {
      type: String,
      default: null,
      trim: true,
      maxlength: 120,
    },
    outcome: {
      type: String,
      enum: ["success", "failure", "blocked"],
      default: "success",
      index: true,
    },
    severity: {
      type: String,
      enum: ["info", "warning", "critical"],
      default: "info",
      index: true,
    },
    summary: {
      type: String,
      required: true,
      trim: true,
      maxlength: 400,
    },
    metadata: {
      type: Schema.Types.Mixed,
      default: {},
    },
    requestContext: {
      ipAddress: { type: String, default: "unknown", maxlength: 64 },
      userAgent: { type: String, default: "Unknown client", maxlength: 300 },
      requestId: { type: String, default: null, maxlength: 80 },
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    collection: "auditLogs",
    strict: true,
  }
);

auditLogSchema.index({ workspaceId: 1, createdAt: -1 });
auditLogSchema.index({ workspaceId: 1, action: 1, createdAt: -1 });
auditLogSchema.index({ workspaceId: 1, resource: 1, createdAt: -1 });
auditLogSchema.index({ workspaceId: 1, severity: 1, createdAt: -1 });

// Protect append-only audit records against ordinary modification and deletion.
const IMMUTABLE_OPS = [
  "updateOne",
  "updateMany",
  "findOneAndUpdate",
  "deleteOne",
  "deleteMany",
  "findOneAndDelete",
  "findOneAndReplace",
  "replaceOne",
] as const;

for (const op of IMMUTABLE_OPS) {
  auditLogSchema.pre(op, function rejectAuditMutation() {
    throw new ForbiddenError("Audit logs are append-only and cannot be modified or deleted");
  });
}

export const AuditLog = mongoose.model<AuditLogDocument>("AuditLog", auditLogSchema);
