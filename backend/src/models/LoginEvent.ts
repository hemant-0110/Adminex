import mongoose, { type Document, Schema } from "mongoose";

export type LoginEventOutcome = "success" | "failed" | "blocked";

export interface LoginEventDocument extends Document {
  _id: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId | null;
  email: string;
  outcome: LoginEventOutcome;
  failureReason: string | null;
  ipAddress: string;
  userAgent: string;
  requestId: string | null;
  isSuspicious: boolean;
  suspiciousReason: string | null;
  createdAt: Date;
}

const loginEventSchema = new Schema<LoginEventDocument>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      default: null,
      index: true,
    },
    email: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      maxlength: 200,
      index: true,
    },
    outcome: {
      type: String,
      enum: ["success", "failed", "blocked"],
      required: true,
      index: true,
    },
    failureReason: {
      type: String,
      default: null,
      maxlength: 200,
    },
    ipAddress: {
      type: String,
      default: "unknown",
      maxlength: 64,
    },
    userAgent: {
      type: String,
      default: "Unknown client",
      maxlength: 300,
    },
    requestId: {
      type: String,
      default: null,
      maxlength: 80,
    },
    isSuspicious: {
      type: Boolean,
      default: false,
      index: true,
    },
    suspiciousReason: {
      type: String,
      default: null,
      maxlength: 240,
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    collection: "loginEvents",
  }
);

loginEventSchema.index({ email: 1, createdAt: -1 });
loginEventSchema.index({ createdAt: 1 }, { expireAfterSeconds: 60 * 60 * 24 * 90 });

export const LoginEvent = mongoose.model<LoginEventDocument>("LoginEvent", loginEventSchema);
