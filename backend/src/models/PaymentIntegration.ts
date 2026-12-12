import mongoose, { type Document, Schema } from "mongoose";

export type PaymentProvider = "stripe" | "razorpay";

export interface PaymentIntegrationDocument extends Document {
  _id: mongoose.Types.ObjectId;
  workspaceId: mongoose.Types.ObjectId;
  applicationId: mongoose.Types.ObjectId;
  provider: PaymentProvider;
  label: string;
  webhookEndpointId: string;
  webhookSecret: string;
  enabled: boolean;
  lastEventAt: Date | null;
  createdBy: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const paymentIntegrationSchema = new Schema<PaymentIntegrationDocument>(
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
      enum: ["stripe", "razorpay"],
      required: true,
    },
    label: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80,
    },
    webhookEndpointId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    webhookSecret: {
      type: String,
      required: true,
      select: false,
    },
    enabled: {
      type: Boolean,
      default: true,
    },
    lastEventAt: {
      type: Date,
      default: null,
    },
    createdBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
  },
  {
    timestamps: true,
    collection: "paymentIntegrations",
  }
);

paymentIntegrationSchema.index({ workspaceId: 1, provider: 1 });

export const PaymentIntegration = mongoose.model<PaymentIntegrationDocument>(
  "PaymentIntegration",
  paymentIntegrationSchema
);
