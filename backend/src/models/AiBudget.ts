import mongoose, { type Document, Schema } from "mongoose";
import type { AiProvider } from "./AiUsageRecord.js";

export type AiBudgetScope = "workspace" | "application" | "provider";

export interface AiBudgetDocument extends Document {
  _id: mongoose.Types.ObjectId;
  workspaceId: mongoose.Types.ObjectId;
  name: string;
  scope: AiBudgetScope;
  applicationId: mongoose.Types.ObjectId | null;
  provider: AiProvider | null;
  monthlyLimitUsd: number;
  warningThresholdPct: number;
  enabled: boolean;
  createdBy: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const aiBudgetSchema = new Schema<AiBudgetDocument>(
  {
    workspaceId: {
      type: Schema.Types.ObjectId,
      ref: "Workspace",
      required: true,
      index: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 100,
    },
    scope: {
      type: String,
      enum: ["workspace", "application", "provider"],
      required: true,
    },
    applicationId: {
      type: Schema.Types.ObjectId,
      ref: "Application",
      default: null,
      index: true,
    },
    provider: {
      type: String,
      enum: ["openai", "google", "anthropic", "groq", "other", null],
      default: null,
    },
    monthlyLimitUsd: {
      type: Number,
      required: true,
      min: 0.01,
    },
    warningThresholdPct: {
      type: Number,
      default: 80,
      min: 10,
      max: 100,
    },
    enabled: {
      type: Boolean,
      default: true,
    },
    createdBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
  },
  {
    timestamps: true,
    collection: "aiBudgets",
  }
);

aiBudgetSchema.index({ workspaceId: 1, enabled: 1 });

export const AiBudget = mongoose.model<AiBudgetDocument>("AiBudget", aiBudgetSchema);
