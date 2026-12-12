import mongoose, { type Document, Schema } from "mongoose";

export type ExternalUserAdminAction = "suspend" | "reactivate" | "revoke_sessions";

export interface ExternalUserActionDocument extends Document {
  _id: mongoose.Types.ObjectId;
  workspaceId: mongoose.Types.ObjectId;
  applicationId: mongoose.Types.ObjectId;
  externalAppUserId: mongoose.Types.ObjectId;
  externalUserId: string;
  actorId: mongoose.Types.ObjectId;
  actorName: string;
  action: ExternalUserAdminAction;
  reason: string | null;
  webhookStatus: number;
  createdAt: Date;
}

const externalUserActionSchema = new Schema<ExternalUserActionDocument>(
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
    externalAppUserId: {
      type: Schema.Types.ObjectId,
      ref: "ExternalAppUser",
      required: true,
      index: true,
    },
    externalUserId: {
      type: String,
      required: true,
      trim: true,
    },
    actorId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    actorName: {
      type: String,
      required: true,
      trim: true,
    },
    action: {
      type: String,
      enum: ["suspend", "reactivate", "revoke_sessions"],
      required: true,
    },
    reason: {
      type: String,
      default: null,
      maxlength: 300,
    },
    webhookStatus: {
      type: Number,
      required: true,
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    collection: "externalUserActions",
  }
);

externalUserActionSchema.index({ externalAppUserId: 1, createdAt: -1 });

export const ExternalUserAction = mongoose.model<ExternalUserActionDocument>(
  "ExternalUserAction",
  externalUserActionSchema
);
