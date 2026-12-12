import mongoose, { type Document, Schema } from "mongoose";

export type AutomationTriggerType =
  | "application.unavailable"
  | "application.recovered"
  | "ai.budget_exceeded"
  | "monitoring.alert_triggered"
  | "security.suspicious_activity";

export type AutomationOperator = "eq" | "neq" | "gte" | "lte" | "contains";

export type AutomationActionType =
  | "create_incident"
  | "notify_admins"
  | "notify_owner"
  | "notify_workspace"
  | "record_event"
  | "dispatch_integration";

export interface AutomationCondition {
  field: string;
  operator: AutomationOperator;
  value: string | number;
}

export interface AutomationAction {
  type: AutomationActionType;
  severity?: "info" | "warning" | "critical" | "low" | "medium" | "high";
  titleTemplate?: string;
  messageTemplate?: string;
  integrationId?: string;
}

export interface AutomationRuleDocument extends Document {
  _id: mongoose.Types.ObjectId;
  workspaceId: mongoose.Types.ObjectId;
  name: string;
  description: string;
  triggerType: AutomationTriggerType;
  conditions: AutomationCondition[];
  actions: AutomationAction[];
  enabled: boolean;
  executionCount: number;
  lastExecutedAt: Date | null;
  lastStatus: "succeeded" | "partial_failure" | "failed" | null;
  lastError: string | null;
  createdBy: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const automationConditionSchema = new Schema<AutomationCondition>(
  {
    field: { type: String, required: true, trim: true, maxlength: 64 },
    operator: {
      type: String,
      enum: ["eq", "neq", "gte", "lte", "contains"],
      required: true,
    },
    value: { type: Schema.Types.Mixed, required: true },
  },
  { _id: false }
);

const automationActionSchema = new Schema<AutomationAction>(
  {
    type: {
      type: String,
      enum: [
        "create_incident",
        "notify_admins",
        "notify_owner",
        "notify_workspace",
        "record_event",
        "dispatch_integration",
      ],
      required: true,
    },
    severity: {
      type: String,
      enum: ["info", "warning", "critical", "low", "medium", "high"],
    },
    titleTemplate: { type: String, trim: true, maxlength: 180 },
    messageTemplate: { type: String, trim: true, maxlength: 600 },
    integrationId: { type: String, trim: true, maxlength: 64 },
  },
  { _id: false }
);

const automationRuleSchema = new Schema<AutomationRuleDocument>(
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
      maxlength: 120,
    },
    description: {
      type: String,
      default: "",
      trim: true,
      maxlength: 400,
    },
    triggerType: {
      type: String,
      enum: [
        "application.unavailable",
        "application.recovered",
        "ai.budget_exceeded",
        "monitoring.alert_triggered",
        "security.suspicious_activity",
      ],
      required: true,
      index: true,
    },
    conditions: {
      type: [automationConditionSchema],
      default: [],
    },
    actions: {
      type: [automationActionSchema],
      required: true,
      validate: {
        validator: (arr: AutomationAction[]) => arr.length >= 1 && arr.length <= 10,
        message: "Automation rule must define between 1 and 10 safe actions",
      },
    },
    enabled: {
      type: Boolean,
      default: true,
      index: true,
    },
    executionCount: {
      type: Number,
      default: 0,
    },
    lastExecutedAt: {
      type: Date,
      default: null,
    },
    lastStatus: {
      type: String,
      enum: ["succeeded", "partial_failure", "failed", null],
      default: null,
    },
    lastError: {
      type: String,
      default: null,
      maxlength: 300,
    },
    createdBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
  },
  {
    timestamps: true,
    collection: "automationRules",
  }
);

automationRuleSchema.index({ workspaceId: 1, triggerType: 1, enabled: 1 });

export const AutomationRule = mongoose.model<AutomationRuleDocument>(
  "AutomationRule",
  automationRuleSchema
);
