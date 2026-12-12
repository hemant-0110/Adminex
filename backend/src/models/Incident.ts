import mongoose, { type Document, Schema } from "mongoose";
import type { EnvironmentName } from "./ApplicationEnvironment.js";

export type IncidentStatus = "open" | "investigating" | "identified" | "resolved";
export type IncidentSeverity = "low" | "medium" | "high" | "critical";
export type IncidentSource = "manual" | "health_probe" | "alert_rule";

export interface IncidentNote {
  _id?: mongoose.Types.ObjectId;
  authorId: mongoose.Types.ObjectId | null;
  authorName: string;
  body: string;
  createdAt: Date;
}

export interface IncidentTimelineEntry {
  actorName: string;
  event: string;
  createdAt: Date;
}

export interface IncidentDocument extends Document {
  _id: mongoose.Types.ObjectId;
  workspaceId: mongoose.Types.ObjectId;
  applicationId: mongoose.Types.ObjectId | null;
  environment: EnvironmentName | null;
  title: string;
  description: string;
  severity: IncidentSeverity;
  status: IncidentStatus;
  source: IncidentSource;
  assigneeId: mongoose.Types.ObjectId | null;
  resolutionSummary: string | null;
  notes: IncidentNote[];
  timeline: IncidentTimelineEntry[];
  createdBy: mongoose.Types.ObjectId | null;
  resolvedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const incidentSchema = new Schema<IncidentDocument>(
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
      default: null,
      index: true,
    },
    environment: {
      type: String,
      enum: ["development", "staging", "production", null],
      default: null,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      minlength: 3,
      maxlength: 160,
    },
    description: {
      type: String,
      default: "",
      trim: true,
      maxlength: 2000,
    },
    severity: {
      type: String,
      enum: ["low", "medium", "high", "critical"],
      default: "medium",
    },
    status: {
      type: String,
      enum: ["open", "investigating", "identified", "resolved"],
      default: "open",
      index: true,
    },
    source: {
      type: String,
      enum: ["manual", "health_probe", "alert_rule"],
      default: "manual",
    },
    assigneeId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    resolutionSummary: {
      type: String,
      default: null,
      trim: true,
      maxlength: 2000,
    },
    notes: {
      type: [
        {
          authorId: { type: Schema.Types.ObjectId, ref: "User", default: null },
          authorName: { type: String, required: true },
          body: { type: String, required: true, maxlength: 1500 },
          createdAt: { type: Date, default: Date.now },
        },
      ],
      default: [],
    },
    timeline: {
      type: [
        {
          actorName: { type: String, required: true },
          event: { type: String, required: true },
          createdAt: { type: Date, default: Date.now },
        },
      ],
      default: [],
    },
    createdBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    resolvedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    collection: "incidents",
  }
);

incidentSchema.index({ workspaceId: 1, status: 1, createdAt: -1 });

export const Incident = mongoose.model<IncidentDocument>("Incident", incidentSchema);
