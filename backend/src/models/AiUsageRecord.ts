import mongoose, { type Document, Schema } from "mongoose";
import type { EnvironmentName } from "./ApplicationEnvironment.js";

export type AiProvider = "openai" | "google" | "anthropic" | "groq" | "other";
export type AiRequestStatus = "success" | "error" | "rate_limited";
export type AiCostSource = "estimated" | "provider_verified" | "app_reported";

export interface AiUsageRecordDocument extends Document {
  _id: mongoose.Types.ObjectId;
  workspaceId: mongoose.Types.ObjectId;
  applicationId: mongoose.Types.ObjectId;
  environmentId: mongoose.Types.ObjectId;
  environment: EnvironmentName;
  provider: AiProvider;
  modelName: string;
  requestCount: number;
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  estimatedCostUsd: number;
  costSource: AiCostSource;
  pricingKnown: boolean;
  status: AiRequestStatus;
  latencyMs: number | null;
  recordedAt: Date;
  createdAt: Date;
}

const aiUsageRecordSchema = new Schema<AiUsageRecordDocument>(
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
    environmentId: {
      type: Schema.Types.ObjectId,
      ref: "ApplicationEnvironment",
      required: true,
      index: true,
    },
    environment: {
      type: String,
      enum: ["development", "staging", "production"],
      required: true,
    },
    provider: {
      type: String,
      enum: ["openai", "google", "anthropic", "groq", "other"],
      required: true,
      index: true,
    },
    modelName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    requestCount: {
      type: Number,
      default: 1,
      min: 1,
    },
    inputTokens: {
      type: Number,
      required: true,
      min: 0,
    },
    outputTokens: {
      type: Number,
      required: true,
      min: 0,
    },
    totalTokens: {
      type: Number,
      required: true,
      min: 0,
    },
    estimatedCostUsd: {
      type: Number,
      required: true,
      min: 0,
    },
    costSource: {
      type: String,
      enum: ["estimated", "provider_verified", "app_reported"],
      default: "estimated",
    },
    pricingKnown: {
      type: Boolean,
      default: true,
    },
    status: {
      type: String,
      enum: ["success", "error", "rate_limited"],
      default: "success",
    },
    latencyMs: {
      type: Number,
      default: null,
      min: 0,
    },
    recordedAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    collection: "aiUsageRecords",
  }
);

aiUsageRecordSchema.index({ workspaceId: 1, recordedAt: -1 });
aiUsageRecordSchema.index({ applicationId: 1, recordedAt: -1 });
aiUsageRecordSchema.index({ recordedAt: 1 }, { expireAfterSeconds: 90 * 24 * 60 * 60 });

export const AiUsageRecord = mongoose.model<AiUsageRecordDocument>(
  "AiUsageRecord",
  aiUsageRecordSchema
);
