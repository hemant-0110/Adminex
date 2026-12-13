import mongoose, { type Document, Schema } from "mongoose";

export interface UsageRecordDocument extends Document {
  _id: mongoose.Types.ObjectId;
  workspaceId: mongoose.Types.ObjectId;
  periodKey: string;
  applicationsCount: number;
  membersCount: number;
  integrationsCount: number;
  automationsCount: number;
  monthlyEventsCount: number;
  apiCallsCount: number;
  syncedAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

const usageRecordSchema = new Schema<UsageRecordDocument>(
  {
    workspaceId: {
      type: Schema.Types.ObjectId,
      ref: "Workspace",
      required: true,
    },
    periodKey: {
      type: String,
      required: true,
      match: /^\d{4}-\d{2}$/,
    },
    applicationsCount: { type: Number, default: 0, min: 0 },
    membersCount: { type: Number, default: 0, min: 0 },
    integrationsCount: { type: Number, default: 0, min: 0 },
    automationsCount: { type: Number, default: 0, min: 0 },
    monthlyEventsCount: { type: Number, default: 0, min: 0 },
    apiCallsCount: { type: Number, default: 0, min: 0 },
    syncedAt: { type: Date, default: Date.now },
  },
  {
    timestamps: true,
    collection: "usageRecords",
  }
);

usageRecordSchema.index({ workspaceId: 1, periodKey: 1 }, { unique: true });

export const UsageRecord = mongoose.model<UsageRecordDocument>("UsageRecord", usageRecordSchema);
