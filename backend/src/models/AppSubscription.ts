import mongoose, { type Document, Schema } from "mongoose";
import type { RevenueProvider, RevenueVerificationLevel } from "./RevenueEvent.js";

export type AppSubscriptionStatus = "active" | "cancelled" | "past_due";

export interface AppSubscriptionDocument extends Document {
  _id: mongoose.Types.ObjectId;
  workspaceId: mongoose.Types.ObjectId;
  applicationId: mongoose.Types.ObjectId;
  provider: RevenueProvider;
  externalSubscriptionId: string;
  externalCustomerId: string | null;
  planName: string;
  status: AppSubscriptionStatus;
  billingInterval: "monthly" | "yearly";
  amountCents: number;
  mrrCents: number;
  currency: string;
  verificationLevel: RevenueVerificationLevel;
  startedAt: Date;
  cancelledAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const appSubscriptionSchema = new Schema<AppSubscriptionDocument>(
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
    externalSubscriptionId: {
      type: String,
      required: true,
      trim: true,
      maxlength: 160,
    },
    externalCustomerId: {
      type: String,
      default: null,
      trim: true,
    },
    planName: {
      type: String,
      default: "Standard",
      trim: true,
      maxlength: 100,
    },
    status: {
      type: String,
      enum: ["active", "cancelled", "past_due"],
      default: "active",
      index: true,
    },
    billingInterval: {
      type: String,
      enum: ["monthly", "yearly"],
      default: "monthly",
    },
    amountCents: {
      type: Number,
      required: true,
      min: 0,
    },
    mrrCents: {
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
    },
    startedAt: {
      type: Date,
      default: Date.now,
    },
    cancelledAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    collection: "appSubscriptions",
  }
);

appSubscriptionSchema.index(
  { applicationId: 1, externalSubscriptionId: 1 },
  { unique: true }
);
appSubscriptionSchema.index({ workspaceId: 1, status: 1 });

export const AppSubscription = mongoose.model<AppSubscriptionDocument>(
  "AppSubscription",
  appSubscriptionSchema
);
