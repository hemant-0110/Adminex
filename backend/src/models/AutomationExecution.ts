import mongoose, { type Document, Schema } from "mongoose";
import type { AutomationActionType, AutomationTriggerType } from "./AutomationRule.js";

export type AutomationExecutionStatus = "succeeded" | "partial_failure" | "failed";

export interface AutomationActionResult {
  actionType: AutomationActionType;
  status: "succeeded" | "failed";
  detail: string;
  error: string | null;
}

export interface AutomationExecutionDocument extends Document {
  _id: mongoose.Types.ObjectId;
  workspaceId: mongoose.Types.ObjectId;
  ruleId: mongoose.Types.ObjectId;
  ruleName: string;
  triggerType: AutomationTriggerType;
  triggerPayload: Record<string, unknown>;
  status: AutomationExecutionStatus;
  actionResults: AutomationActionResult[];
  durationMs: number;
  executedAt: Date;
}

const actionResultSchema = new Schema<AutomationActionResult>(
  {
    actionType: { type: String, required: true },
    status: { type: String, enum: ["succeeded", "failed"], required: true },
    detail: { type: String, default: "", maxlength: 400 },
    error: { type: String, default: null, maxlength: 300 },
  },
  { _id: false }
);

const automationExecutionSchema = new Schema<AutomationExecutionDocument>(
  {
    workspaceId: {
      type: Schema.Types.ObjectId,
      ref: "Workspace",
      required: true,
      index: true,
    },
    ruleId: {
      type: Schema.Types.ObjectId,
      ref: "AutomationRule",
      required: true,
      index: true,
    },
    ruleName: {
      type: String,
      required: true,
      maxlength: 120,
    },
    triggerType: {
      type: String,
      required: true,
      index: true,
    },
    triggerPayload: {
      type: Schema.Types.Mixed,
      default: {},
    },
    status: {
      type: String,
      enum: ["succeeded", "partial_failure", "failed"],
      required: true,
      index: true,
    },
    actionResults: {
      type: [actionResultSchema],
      default: [],
    },
    durationMs: {
      type: Number,
      default: 0,
    },
    executedAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: false,
    collection: "automationExecutions",
  }
);

automationExecutionSchema.index({ workspaceId: 1, executedAt: -1 });
automationExecutionSchema.index({ executedAt: 1 }, { expireAfterSeconds: 60 * 60 * 24 * 60 });

export const AutomationExecution = mongoose.model<AutomationExecutionDocument>(
  "AutomationExecution",
  automationExecutionSchema
);
