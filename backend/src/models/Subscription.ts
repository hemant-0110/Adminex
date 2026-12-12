import mongoose, { type Document, Schema } from "mongoose";
import type { PlanTier } from "./Workspace.js";

export type SubscriptionStatus = "active" | "trialing" | "past_due" | "cancelled";
export type BillingCycle = "monthly" | "yearly";

export interface SubscriptionHistoryEntry {
  action: "initialized" | "upgraded" | "downgraded" | "trial_started" | "cancelled";
  fromPlan: PlanTier | null;
  toPlan: PlanTier;
  note: string;
  actorName: string;
  createdAt: Date;
}

export interface SubscriptionDocument extends Document {
  _id: mongoose.Types.ObjectId;
  workspaceId: mongoose.Types.ObjectId;
  planTier: PlanTier;
  status: SubscriptionStatus;
  billingCycle: BillingCycle;
  trialEndsAt: Date | null;
  currentPeriodStart: Date;
  currentPeriodEnd: Date;
  cancelAtPeriodEnd: boolean;
  cancelledAt: Date | null;
  billingEmail: string | null;
  history: SubscriptionHistoryEntry[];
  createdAt: Date;
  updatedAt: Date;
}

const historyEntrySchema = new Schema<SubscriptionHistoryEntry>(
  {
    action: {
      type: String,
      enum: ["initialized", "upgraded", "downgraded", "trial_started", "cancelled"],
      required: true,
    },
    fromPlan: {
      type: String,
      enum: ["free", "pro", "team", "enterprise", null],
      default: null,
    },
    toPlan: {
      type: String,
      enum: ["free", "pro", "team", "enterprise"],
      required: true,
    },
    note: { type: String, default: "", maxlength: 240 },
    actorName: { type: String, default: "System", maxlength: 120 },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const subscriptionSchema = new Schema<SubscriptionDocument>(
  {
    workspaceId: {
      type: Schema.Types.ObjectId,
      ref: "Workspace",
      required: true,
      unique: true,
    },
    planTier: {
      type: String,
      enum: ["free", "pro", "team", "enterprise"],
      default: "free",
    },
    status: {
      type: String,
      enum: ["active", "trialing", "past_due", "cancelled"],
      default: "active",
    },
    billingCycle: {
      type: String,
      enum: ["monthly", "yearly"],
      default: "monthly",
    },
    trialEndsAt: {
      type: Date,
      default: null,
    },
    currentPeriodStart: {
      type: Date,
      default: Date.now,
    },
    currentPeriodEnd: {
      type: Date,
      default: () => new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
    },
    cancelAtPeriodEnd: {
      type: Boolean,
      default: false,
    },
    cancelledAt: {
      type: Date,
      default: null,
    },
    billingEmail: {
      type: String,
      default: null,
      trim: true,
      lowercase: true,
    },
    history: {
      type: [historyEntrySchema],
      default: [],
    },
  },
  {
    timestamps: true,
    collection: "subscriptions",
  }
);

export const Subscription = mongoose.model<SubscriptionDocument>("Subscription", subscriptionSchema);
