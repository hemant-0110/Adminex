import mongoose, { type Document, Schema } from "mongoose";

export type WorkspaceType = "personal" | "organization";
export type PlanTier = "free" | "pro" | "team" | "enterprise";

export interface WorkspaceDocument extends Document {
  _id: mongoose.Types.ObjectId;
  name: string;
  slug: string;
  type: WorkspaceType;
  ownerId: mongoose.Types.ObjectId;
  planTier: PlanTier;
  createdAt: Date;
  updatedAt: Date;
}

const workspaceSchema = new Schema<WorkspaceDocument>(
  {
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
      unique: true,
      lowercase: true,
      trim: true,
    },
    type: {
      type: String,
      enum: ["personal", "organization"],
      required: true,
      default: "personal",
    },
    ownerId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    planTier: {
      type: String,
      enum: ["free", "pro", "team", "enterprise"],
      default: "free",
    },
  },
  {
    timestamps: true,
    collection: "workspaces",
  }
);

export const Workspace = mongoose.model<WorkspaceDocument>("Workspace", workspaceSchema);
