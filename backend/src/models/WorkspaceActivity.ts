import mongoose, { type Document, Schema } from "mongoose";

export interface WorkspaceActivityDocument extends Document {
  _id: mongoose.Types.ObjectId;
  workspaceId: mongoose.Types.ObjectId;
  actorId: mongoose.Types.ObjectId | null;
  actorName: string;
  action: string;
  summary: string;
  metadata: Record<string, unknown>;
  createdAt: Date;
}

const workspaceActivitySchema = new Schema<WorkspaceActivityDocument>(
  {
    workspaceId: {
      type: Schema.Types.ObjectId,
      ref: "Workspace",
      required: true,
      index: true,
    },
    actorId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    actorName: {
      type: String,
      required: true,
      trim: true,
    },
    action: {
      type: String,
      required: true,
      trim: true,
    },
    summary: {
      type: String,
      required: true,
      trim: true,
    },
    metadata: {
      type: Schema.Types.Mixed,
      default: {},
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    collection: "workspaceActivities",
  }
);

workspaceActivitySchema.index({ workspaceId: 1, createdAt: -1 });

export const WorkspaceActivity = mongoose.model<WorkspaceActivityDocument>(
  "WorkspaceActivity",
  workspaceActivitySchema
);
