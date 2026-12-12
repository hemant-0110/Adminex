import mongoose, { type Document, Schema } from "mongoose";

export type InvitableRole = "admin" | "member" | "viewer";

export interface WorkspaceInvitationDocument extends Document {
  _id: mongoose.Types.ObjectId;
  workspaceId: mongoose.Types.ObjectId;
  email: string;
  role: InvitableRole;
  tokenHash: string;
  invitedBy: mongoose.Types.ObjectId;
  expiresAt: Date;
  acceptedAt: Date | null;
  revokedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const workspaceInvitationSchema = new Schema<WorkspaceInvitationDocument>(
  {
    workspaceId: {
      type: Schema.Types.ObjectId,
      ref: "Workspace",
      required: true,
      index: true,
    },
    email: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    role: {
      type: String,
      enum: ["admin", "member", "viewer"],
      required: true,
      default: "member",
    },
    tokenHash: {
      type: String,
      required: true,
      unique: true,
    },
    invitedBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    expiresAt: {
      type: Date,
      required: true,
    },
    acceptedAt: {
      type: Date,
      default: null,
    },
    revokedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    collection: "workspaceInvitations",
  }
);

workspaceInvitationSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
workspaceInvitationSchema.index({ workspaceId: 1, email: 1, acceptedAt: 1, revokedAt: 1 });

export const WorkspaceInvitation = mongoose.model<WorkspaceInvitationDocument>(
  "WorkspaceInvitation",
  workspaceInvitationSchema
);
