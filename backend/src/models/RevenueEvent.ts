import mongoose, { type Document, Schema } from "mongoose";

export type RevenueProvider = "stripe" | "razorpay" | "app_sdk" | "manual";
export type RevenueVerificationLevel = "provider_confirmed" | "app_reported" | "estimated";
export type RevenueEventType =
  | "payment_succeeded"
  | "payment_failed"
  | "subscription_created"
  | "subscription_updated"
  | "subscription_cancelled"
  | "refund";

export interface RevenueEventDocument extends Document {
  _id: mongoose.Types.ObjectId;
  workspaceId: mongoose.Types.ObjectId;
  applicationId: mongoose.Types.ObjectId;
  provider: RevenueProvider;
  externalEventId: string;
  eventType: RevenueEventType;
  amountCents: number;
  currency: string;
  verificationLevel: RevenueVerificationLevel;
  externalCustomerId: string | null;
  externalSubscriptionId: string | null;
  planName: string | null;
  billingInterval: "monthly" | "yearly" | "one_time";
  recordedAt: Date;
  createdAt: Date;
}

const revenueEventSchema = new Schema<RevenueEventDocument>(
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
    provider: {
      type: String,
      enum: ["stripe", "razorpay", "app_sdk", "manual"],
      required: true,
    },
    externalEventId: {
      type: String,
      required: true,
      trim: true,
      maxlength: 160,
    },
    eventType: {
      type: String,
      enum: [
        "payment_succeeded",
        "payment_failed",
        "subscription_created",
        "subscription_updated",
        "subscription_cancelled",
        "refund",
      ],
      required: true,
      index: true,
    },
    amountCents: {
      type: Number,
      required: true,
      min: 0,
    },
    currency: {
      type: String,
      default: "USD",
      uppercase: true,
      trim: true,
      maxlength: 8,
    },
    verificationLevel: {
      type: String,
      enum: ["provider_confirmed", "app_reported", "estimated"],
      required: true,
      index: true,
    },
    externalCustomerId: {
      type: String,
      default: null,
      trim: true,
    },
    externalSubscriptionId: {
      type: String,
      default: null,
      trim: true,
    },
    planName: {
      type: String,
      default: null,
      trim: true,
    },
    billingInterval: {
      type: String,
      enum: ["monthly", "yearly", "one_time"],
      default: "one_time",
    },
    recordedAt: {
      type: Date,
      default: Date.now,
      index: true,
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    collection: "revenueEvents",
  }
);

revenueEventSchema.index({ provider: 1, externalEventId: 1 }, { unique: true });
revenueEventSchema.index({ workspaceId: 1, recordedAt: -1 });

export const RevenueEvent = mongoose.model<RevenueEventDocument>(
  "RevenueEvent",
  revenueEventSchema
);
