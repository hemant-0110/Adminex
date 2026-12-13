import type { PlanTier } from "../models/Workspace.js";

export type EntitlementResource =
  | "applications"
  | "members"
  | "integrations"
  | "automations";

export interface PlanDefinition {
  id: PlanTier;
  name: string;
  tagline: string;
  monthlyPriceUsd: number | null;
  yearlyPriceUsd: number | null;
  trialDays: number;
  limits: {
    applications: number | null;
    members: number | null;
    integrations: number | null;
    automations: number | null;
    monthlyApiEvents: number | null;
    apiRequestsPerMinute: number;
    retentionDays: number;
  };
  features: {
    aiAnalytics: boolean;
    monitoring: boolean;
    webhooks: boolean;
    advancedRbac: boolean;
    auditExport: boolean;
    prioritySupport: boolean;
  };
  highlights: string[];
}

export const PLAN_CATALOG: Record<PlanTier, PlanDefinition> = {
  free: {
    id: "free",
    name: "Free",
    tagline: "Core telemetry and minimum starter API allowance for solo builders.",
    monthlyPriceUsd: 0,
    yearlyPriceUsd: 0,
    trialDays: 0,
    limits: {
      applications: 3,
      members: 2,
      integrations: 2,
      automations: 3,
      monthlyApiEvents: 10_000,
      apiRequestsPerMinute: 60,
      retentionDays: 7,
    },
    features: {
      aiAnalytics: true,
      monitoring: true,
      webhooks: true,
      advancedRbac: false,
      auditExport: false,
      prioritySupport: false,
    },
    highlights: [
      "Up to 3 connected applications",
      "10,000 monthly API & telemetry events (60 req/min)",
      "2 workspace members & 7-day retention",
      "Basic monitoring, alerts & @adminex/sdk",
    ],
  },
  pro: {
    id: "pro",
    name: "Pro",
    tagline: "Extended monitoring, AI cost intelligence, and automation for growing builders.",
    monthlyPriceUsd: 29,
    yearlyPriceUsd: 290,
    trialDays: 14,
    limits: {
      applications: 15,
      members: 5,
      integrations: 10,
      automations: 20,
      monthlyApiEvents: 250_000,
      apiRequestsPerMinute: 300,
      retentionDays: 30,
    },
    features: {
      aiAnalytics: true,
      monitoring: true,
      webhooks: true,
      advancedRbac: true,
      auditExport: true,
      prioritySupport: false,
    },
    highlights: [
      "Up to 15 connected applications",
      "250,000 monthly API & telemetry events (300 req/min)",
      "5 workspace members & 14-day free trial",
      "30-day retention, AI budgets & 20 automations",
    ],
  },
  team: {
    id: "team",
    name: "Team",
    tagline: "Collaborative multi-app operations with team RBAC and extended history.",
    monthlyPriceUsd: 79,
    yearlyPriceUsd: 790,
    trialDays: 14,
    limits: {
      applications: 50,
      members: 25,
      integrations: 50,
      automations: 100,
      monthlyApiEvents: 2_000_000,
      apiRequestsPerMinute: 1_000,
      retentionDays: 90,
    },
    features: {
      aiAnalytics: true,
      monitoring: true,
      webhooks: true,
      advancedRbac: true,
      auditExport: true,
      prioritySupport: false,
    },
    highlights: [
      "Up to 50 connected applications",
      "2,000,000 monthly API & telemetry events (1,000 req/min)",
      "25 team members & granular RBAC enforcement",
      "90-day retention & 100 automation workflows",
    ],
  },
  enterprise: {
    id: "enterprise",
    name: "Enterprise",
    tagline: "Unbounded scale, year-long audit retention, and custom operational SLAs.",
    monthlyPriceUsd: 249,
    yearlyPriceUsd: 2490,
    trialDays: 14,
    limits: {
      applications: null,
      members: null,
      integrations: null,
      automations: null,
      monthlyApiEvents: null,
      apiRequestsPerMinute: 3_000,
      retentionDays: 365,
    },
    features: {
      aiAnalytics: true,
      monitoring: true,
      webhooks: true,
      advancedRbac: true,
      auditExport: true,
      prioritySupport: true,
    },
    highlights: [
      "Unlimited applications, members & API events (3,000 req/min)",
      "365-day append-only audit & security log retention",
      "Unlimited event-driven automation rules",
      "Dedicated onboarding & priority operational support",
    ],
  },
};

export const ORDERED_PLAN_TIERS: readonly PlanTier[] = ["free", "pro", "team", "enterprise"];
