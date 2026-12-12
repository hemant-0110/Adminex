import type { LucideIcon } from "lucide-react";
import {
  Activity,
  AppWindow,
  BellRing,
  Cpu,
  DollarSign,
  LayoutDashboard,
  Plug,
  Settings,
  ShieldCheck,
  Users,
} from "lucide-react";

export interface WorkspaceModule {
  id: string;
  label: string;
  path: string;
  icon: LucideIcon;
  phase: number;
  implemented: boolean;
  description: string;
  plannedFeatures: string[];
}

export const WORKSPACE_MODULES: WorkspaceModule[] = [
  {
    id: "overview",
    label: "Overview",
    path: "/",
    icon: LayoutDashboard,
    phase: 1,
    implemented: true,
    description:
      "Centralized control plane summarizing workspace members, recent activity, and connected ecosystem readiness.",
    plannedFeatures: [
      "Live workspace membership and activity telemetry (Phase 1)",
      "Connected applications & health summary (Phase 2 & 4)",
      "Active incidents and notification feeds (Phase 8)",
    ],
  },
  {
    id: "applications",
    label: "Applications",
    path: "/applications",
    icon: AppWindow,
    phase: 2,
    implemented: false,
    description:
      "Register, configure, and manage external web apps, APIs, mobile backends, and SaaS services across environments.",
    plannedFeatures: [
      "Multi-environment isolation (development, staging, production)",
      "App IDs, public keys, and hashed secret API credentials",
      "Credential rotation, revocation, archiving, and lifecycle management",
    ],
  },
  {
    id: "users",
    label: "Users & Access",
    path: "/users",
    icon: Users,
    phase: 1,
    implemented: true,
    description:
      "Manage Adminex workspace members, invitations, and role-based access control (Owner, Admin, Member, Viewer).",
    plannedFeatures: [
      "Workspace invitations and role-based access control (Phase 1)",
      "Connected application end-user directory with strict identity isolation (Phase 6)",
    ],
  },
  {
    id: "monitoring",
    label: "Monitoring",
    path: "/monitoring",
    icon: Activity,
    phase: 4,
    implemented: false,
    description:
      "Real-time uptime checks, API throughput, P95/P99 latency distributions, and grouped error tracking.",
    plannedFeatures: [
      "Configurable health-check probes and failure recovery tracking",
      "Endpoint response times, HTTP status breakdown, and error grouping",
      "Threshold alerting rules for downtime and high error rates",
    ],
  },
  {
    id: "ai-intelligence",
    label: "AI Intelligence",
    path: "/ai-intelligence",
    icon: Cpu,
    phase: 5,
    implemented: false,
    description:
      "Track LLM token consumption, provider costs, monthly budgets, and query the grounded AI operational assistant.",
    plannedFeatures: [
      "Token & estimated vs verified cost tracking across OpenAI, Gemini, Anthropic, and Groq",
      "Workspace, application, and provider budget guardrails",
      "Data-grounded AI operational assistant with zero fabricated metrics",
    ],
  },
  {
    id: "revenue",
    label: "Revenue & Costs",
    path: "/revenue",
    icon: DollarSign,
    phase: 7,
    implemented: false,
    description:
      "Unified revenue, MRR/ARR, subscription lifecycle, and payment failure analytics across Stripe and Razorpay.",
    plannedFeatures: [
      "Verified payment provider webhook ingestion and idempotency",
      "MRR, ARR, churn, and payment failure visibility",
      "Clear separation of provider-confirmed, app-reported, and estimated revenue",
    ],
  },
  {
    id: "incidents",
    label: "Incidents & Alerts",
    path: "/incidents",
    icon: BellRing,
    phase: 8,
    implemented: false,
    description:
      "Centralized operational alerting and incident response workflow from detection through resolution.",
    plannedFeatures: [
      "In-app and email alert delivery (extensible to Slack, Discord, and webhooks)",
      "Incident lifecycle tracking: Open, Investigating, Identified, Resolved",
      "Assignee ownership, investigation notes, and timeline history",
    ],
  },
  {
    id: "security",
    label: "Security & Audit",
    path: "/security",
    icon: ShieldCheck,
    phase: 9,
    implemented: false,
    description:
      "Immutable audit trails, active session governance, login history, and workspace security posture.",
    plannedFeatures: [
      "Append-only audit log for authentication, role changes, and key rotations",
      "Active session management and suspicious activity logging",
      "Strict cross-tenant access verification",
    ],
  },
  {
    id: "integrations",
    label: "Integrations",
    path: "/integrations",
    icon: Plug,
    phase: 10,
    implemented: false,
    description:
      "Connect third-party infrastructure, version control, error tracking, and event-driven automation workflows.",
    plannedFeatures: [
      "Integration registry (GitHub, Vercel, AWS, GCP, MongoDB Atlas, Sentry, Slack, Stripe)",
      "Rule-based automation engine (Trigger -> Conditions -> Safe Actions)",
      "Execution history and failure diagnostics",
    ],
  },
  {
    id: "settings",
    label: "Settings",
    path: "/settings",
    icon: Settings,
    phase: 1,
    implemented: true,
    description:
      "Configure your profile, active sessions, workspace identity, and platform theme preferences.",
    plannedFeatures: [
      "User profile, verification, and session revocation (Phase 1)",
      "Workspace identity and deletion controls (Phase 1)",
      "Centralized subscription plans and usage entitlements (Phase 11)",
    ],
  },
];
