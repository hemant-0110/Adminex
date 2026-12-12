import { useMutation, useQuery } from "@tanstack/react-query";
import {
  Activity,
  AppWindow,
  ArrowRight,
  BellRing,
  BookOpen,
  Check,
  CheckCircle2,
  Code2,
  Cpu,
  DollarSign,
  Plug,
  Send,
  ShieldCheck,
  Users,
  Workflow,
} from "lucide-react";
import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { Badge } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import { Card, CardBody, CardHeader } from "../../components/ui/Card";
import { useAuth } from "../../context/AuthContext";
import { fetchPublicPlans, submitContactInquiry } from "../../services/billingService";
import type { BillingCycle } from "../../types/api";

const CAPABILITY_PILLARS = [
  {
    icon: AppWindow,
    title: "Multi-Application Registry",
    desc: "Manage web apps, SaaS platforms, backend APIs, and mobile backends across Development, Staging, and Production with scoped credentials.",
  },
  {
    icon: Activity,
    title: "Real-Time Health & API Telemetry",
    desc: "Automated health probes, P95/P99 latency tracking, grouped stack traces, and real downtime thresholds via @adminex/sdk.",
  },
  {
    icon: Cpu,
    title: "AI & API Cost Intelligence",
    desc: "Monitor OpenAI, Gemini, Anthropic, and Groq token consumption, estimated vs verified billing, monthly budgets, and a grounded assistant.",
  },
  {
    icon: Users,
    title: "Isolated External User Governance",
    desc: "Inspect per-application users safely with HMAC-signed suspension and session revocation without sharing external database access.",
  },
  {
    icon: DollarSign,
    title: "Verified Revenue Analytics",
    desc: "Verify Stripe and Razorpay webhooks with HMAC-SHA256 signatures, enforce idempotency, and separate provider-confirmed MRR from estimates.",
  },
  {
    icon: BellRing,
    title: "Incident Response & Alerting",
    desc: "Automatically open incidents from failing probes, coordinate status & notes, and route alerts to In-App, Email, Slack, Discord, and Webhooks.",
  },
  {
    icon: ShieldCheck,
    title: "Append-Only Security & Audit",
    desc: "Immutable audit trails protected against tampering, repeated failed login detection, active session revocation, and server-enforced RBAC.",
  },
  {
    icon: Workflow,
    title: "Rule-Based Automation",
    desc: "Connect verified tools with AES-256-GCM secrets and automate WHEN → IF → THEN responses with zero arbitrary code execution.",
  },
];

const PUBLIC_INTEGRATIONS = [
  { name: "GitHub", category: "SCM", desc: "Token verification & repository operations sync." },
  { name: "GitLab", category: "SCM", desc: "Private token authorization & CI/CD context." },
  { name: "Vercel", category: "Cloud", desc: "Verify deployment teams and edge frontend projects." },
  { name: "AWS", category: "Cloud", desc: "Encrypted IAM access metadata by region." },
  { name: "Google Cloud", category: "Cloud", desc: "Project-scoped service credentials vault." },
  { name: "MongoDB Atlas", category: "Database", desc: "Project group & API credential registry." },
  { name: "Sentry", category: "Observability", desc: "Cross-platform issue & trace correlation." },
  { name: "Slack", category: "Messaging", desc: "Real-time outage and escalation alerts." },
  { name: "Discord", category: "Messaging", desc: "Operational channel notifications & webhooks." },
  { name: "Stripe", category: "Payments", desc: "Signed webhook ingestion + API verification." },
  { name: "Razorpay", category: "Payments", desc: "HMAC webhook verification + Basic Auth check." },
];

export function LandingPage() {
  const { isAuthenticated } = useAuth();

  return (
    <div>
      {/* Hero */}
      <section className="border-b border-slate-200 bg-gradient-to-b from-slate-950 via-[#08152b] to-[#0a1b36] py-20 text-white dark:border-[#182949]">
        <div className="mx-auto max-w-6xl px-4 text-center sm:px-6 lg:px-8">
          <div className="inline-flex items-center gap-2 rounded-full border border-blue-400/30 bg-blue-500/10 px-3 py-1 text-xs font-medium text-blue-200">
            <span>Universal Application &amp; Operations Platform</span>
          </div>
          <h1 className="mx-auto mt-6 max-w-3xl text-3xl font-bold tracking-tight sm:text-5xl">
            Your entire digital ecosystem.{" "}
            <span className="text-blue-400">One control center.</span>
          </h1>
          <p className="mx-auto mt-5 max-w-2xl text-sm leading-relaxed text-slate-300 sm:text-base">
            Connect React frontends, Node.js microservices, AI products, and payment pipelines
            across stacks into one secure, multi-tenant operational workspace — backed by real
            telemetry, never fabricated statistics.
          </p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <Link to={isAuthenticated ? "/" : "/register"}>
              <Button variant="primary" className="h-10 px-5 text-sm">
                {isAuthenticated ? "Open Your Workspace" : "Create Free Workspace"}
                <ArrowRight className="h-4 w-4" />
              </Button>
            </Link>
            <Link to="/pricing">
              <Button variant="secondary" className="h-10 px-5 text-sm">
                View Plans &amp; Pricing
              </Button>
            </Link>
          </div>
        </div>
      </section>

      {/* Capabilities Grid */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="text-center">
          <h2 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
            Engineered for Multi-App Teams &amp; Builders
          </h2>
          <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
            Every core operational capability built with API-first isolation and transparent
            telemetry.
          </p>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {CAPABILITY_PILLARS.map((item) => {
            const Icon = item.icon;
            return (
              <Card key={item.title}>
                <CardBody className="space-y-2.5">
                  <div className="flex h-9 w-9 items-center justify-center rounded-md bg-blue-50 text-blue-600 dark:bg-blue-500/15 dark:text-blue-400">
                    <Icon className="h-4 w-4" />
                  </div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    {item.title}
                  </h3>
                  <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                    {item.desc}
                  </p>
                </CardBody>
              </Card>
            );
          })}
        </div>
      </section>
    </div>
  );
}

export function FeaturesPage() {
  return (
    <div className="mx-auto max-w-7xl space-y-10 px-4 py-14 sm:px-6 lg:px-8">
      <div>
        <Badge variant="accent">Platform Architecture</Badge>
        <h1 className="mt-3 text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
          Everything You Need to Operate Connected Applications
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-slate-500 dark:text-slate-400">
          From SDK event ingestion and latency percentiles to append-only security audit trails and
          verified billing analytics, Adminex unifies engineering and business visibility.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        {CAPABILITY_PILLARS.map((item) => {
          const Icon = item.icon;
          return (
            <Card key={item.title}>
              <CardBody className="flex items-start gap-4">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600 dark:bg-blue-500/15 dark:text-blue-400">
                  <Icon className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                    {item.title}
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                    {item.desc}
                  </p>
                </div>
              </CardBody>
            </Card>
          );
        })}
      </div>
    </div>
  );
}

export function PublicIntegrationsPage() {
  return (
    <div className="mx-auto max-w-7xl space-y-10 px-4 py-14 sm:px-6 lg:px-8">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <Badge variant="accent">Extensible Ecosystem</Badge>
          <h1 className="mt-3 text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            Verified Third-Party Integrations &amp; @adminex/sdk
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-slate-500 dark:text-slate-400">
            Adminex verifies authorization before reporting an integration connected and encrypts all
            stored tokens with AES-256-GCM.
          </p>
        </div>
        <Link to="/register">
          <Button variant="primary" size="sm">
            Connect Your Stack
          </Button>
        </Link>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {PUBLIC_INTEGRATIONS.map((item) => (
          <Card key={item.name}>
            <CardBody className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                  <Plug className="h-4 w-4 text-blue-500" />
                  {item.name}
                </span>
                <Badge variant="neutral">{item.category}</Badge>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">{item.desc}</p>
            </CardBody>
          </Card>
        ))}
      </div>
    </div>
  );
}

export function PricingPage() {
  const { isAuthenticated } = useAuth();
  const [cycle, setCycle] = useState<BillingCycle>("monthly");
  const plansQuery = useQuery({
    queryKey: ["public", "plans"],
    queryFn: fetchPublicPlans,
  });

  const plans = plansQuery.data?.plans ?? [];

  return (
    <div className="mx-auto max-w-7xl space-y-10 px-4 py-14 sm:px-6 lg:px-8">
      <div className="text-center">
        <Badge variant="accent">Transparent SaaS Tiers</Badge>
        <h1 className="mt-3 text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
          Plans Built to Scale With Your Ecosystem
        </h1>
        <p className="mx-auto mt-2 max-w-2xl text-sm text-slate-500 dark:text-slate-400">
          Start free with up to 3 connected applications. Upgrade anytime with a 14-day trial on
          Pro, Team, or Enterprise.
        </p>

        <div className="mt-6 inline-flex rounded-lg border border-slate-200 bg-white p-1 dark:border-[#233a63] dark:bg-[#0b162c]">
          <button
            type="button"
            onClick={() => setCycle("monthly")}
            className={`cursor-pointer rounded-md px-3 py-1.5 text-xs font-semibold ${
              cycle === "monthly"
                ? "bg-blue-600 text-white"
                : "text-slate-600 dark:text-slate-300"
            }`}
          >
            Monthly
          </button>
          <button
            type="button"
            onClick={() => setCycle("yearly")}
            className={`cursor-pointer rounded-md px-3 py-1.5 text-xs font-semibold ${
              cycle === "yearly"
                ? "bg-blue-600 text-white"
                : "text-slate-600 dark:text-slate-300"
            }`}
          >
            Yearly (2 months free)
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-4">
        {plans.map((plan) => {
          const price = cycle === "yearly" ? plan.yearlyPriceUsd : plan.monthlyPriceUsd;
          return (
            <Card
              key={plan.id}
              className={
                plan.id === "pro" ? "ring-2 ring-blue-500 dark:ring-blue-400" : undefined
              }
            >
              <CardBody className="flex h-full flex-col justify-between space-y-6">
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                      {plan.name}
                    </h2>
                    {plan.id === "pro" ? <Badge variant="accent">Popular</Badge> : null}
                  </div>
                  <div className="flex items-baseline gap-1">
                    <span className="text-3xl font-bold text-slate-900 dark:text-white">
                      ${price ?? 0}
                    </span>
                    <span className="text-xs text-slate-500">
                      /{cycle === "yearly" ? "year" : "month"}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">{plan.tagline}</p>

                  <ul className="space-y-2 border-t border-slate-100 pt-4 text-xs dark:border-[#182949]">
                    {plan.highlights.map((item) => (
                      <li key={item} className="flex items-start gap-2 text-slate-700 dark:text-slate-300">
                        <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-500" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <Link to={isAuthenticated ? "/billing" : "/register"}>
                  <Button
                    variant={plan.id === "pro" ? "primary" : "secondary"}
                    size="sm"
                    className="w-full"
                  >
                    {isAuthenticated
                      ? `Manage ${plan.name}`
                      : plan.trialDays > 0
                        ? `Start ${plan.trialDays}-Day Trial`
                        : "Get Started Free"}
                  </Button>
                </Link>
              </CardBody>
            </Card>
          );
        })}
      </div>
    </div>
  );
}

export function DocsPage() {
  return (
    <div className="mx-auto max-w-5xl space-y-8 px-4 py-14 sm:px-6 lg:px-8">
      <div>
        <Badge variant="accent">Developer Reference</Badge>
        <h1 className="mt-3 text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
          Adminex SDK &amp; API Quickstart
        </h1>
        <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
          Connect any Node.js, Express, React, or REST-compatible service in under five minutes.
        </p>
      </div>

      <Card>
        <CardHeader
          title="1. Connect with @adminex/sdk"
          description="Non-blocking telemetry with automatic secret scrubbing and retry backoff"
        />
        <CardBody>
          <pre className="overflow-x-auto rounded-md bg-slate-950 p-4 font-mono text-xs text-slate-100">
{`import Adminex from "@adminex/sdk";

const adminex = new Adminex({
  appId: process.env.ADMINEX_APP_ID,
  apiKey: process.env.ADMINEX_API_KEY,
  environment: "production",
});

adminex.reportHealth({ status: "healthy", latencyMs: 18 });
adminex.trackEvent("subscription_activated", { plan: "pro" });
adminex.trackAiUsage({ provider: "openai", model: "gpt-4o", inputTokens: 800, outputTokens: 250 });
adminex.captureError(new Error("Gateway timeout"));`}
          </pre>
        </CardBody>
      </Card>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Card>
          <CardBody className="space-y-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
              <Code2 className="h-4 w-4 text-blue-500" />
              Versioned REST Namespaces
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              All APIs live under <code>/api/v1/workspaces/:workspaceId/*</code> for applications,
              monitoring, AI cost intelligence, incidents, audit logs, integrations, automations,
              and billing.
            </p>
          </CardBody>
        </Card>
        <Card>
          <CardBody className="space-y-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
              <BookOpen className="h-4 w-4 text-blue-500" />
              Tenant Isolation &amp; Security
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Every workspace call verifies authenticated `WorkspaceMember` permissions server-side,
              scrubs sensitive fields, and records append-only `AuditLog` trails.
            </p>
          </CardBody>
        </Card>
      </div>
    </div>
  );
}

export function ContactPage() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [company, setCompany] = useState("");
  const [message, setMessage] = useState("");
  const [referenceId, setReferenceId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: () =>
      submitContactInquiry({
        name: name.trim(),
        email: email.trim(),
        company: company.trim() || undefined,
        message: message.trim(),
      }),
    onSuccess: (res) => {
      setReferenceId(res.referenceId);
      setErrorMsg(null);
      setName("");
      setEmail("");
      setCompany("");
      setMessage("");
    },
    onError: (err: Error) => {
      setErrorMsg(err.message || "Unable to send inquiry right now.");
    },
  });

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    mutation.mutate();
  };

  return (
    <div className="mx-auto max-w-2xl px-4 py-14 sm:px-6 lg:px-8">
      <Card>
        <CardHeader
          title="Contact Adminex"
          description="Questions about Enterprise retention, custom integrations, or onboarding? Reach our engineering team."
        />
        <CardBody>
          {referenceId ? (
            <div className="space-y-3 rounded-md border border-emerald-200 bg-emerald-50 p-4 text-xs text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200">
              <div className="flex items-center gap-2 font-semibold">
                <CheckCircle2 className="h-4 w-4" />
                Inquiry Received
              </div>
              <p>
                Thank you for reaching out. Reference ID: <code>{referenceId}</code>
              </p>
              <Button variant="secondary" size="sm" onClick={() => setReferenceId(null)}>
                Send Another Message
              </Button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-3 text-xs">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300">
                    Your Name
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Alex Rivera"
                    className="mt-1 h-9 w-full rounded-md border border-slate-200 bg-white px-3 text-slate-900 dark:border-[#233a63] dark:bg-[#071124] dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300">
                    Work Email
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="alex@company.com"
                    className="mt-1 h-9 w-full rounded-md border border-slate-200 bg-white px-3 text-slate-900 dark:border-[#233a63] dark:bg-[#071124] dark:text-slate-100"
                  />
                </div>
              </div>
              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300">
                  Company / Organization (Optional)
                </label>
                <input
                  type="text"
                  value={company}
                  onChange={(e) => setCompany(e.target.value)}
                  placeholder="Acme Digital"
                  className="mt-1 h-9 w-full rounded-md border border-slate-200 bg-white px-3 text-slate-900 dark:border-[#233a63] dark:bg-[#071124] dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300">
                  How Can We Help?
                </label>
                <textarea
                  rows={4}
                  required
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Tell us about your applications, volume, and requirements..."
                  className="mt-1 w-full rounded-md border border-slate-200 bg-white p-3 text-slate-900 dark:border-[#233a63] dark:bg-[#071124] dark:text-slate-100"
                />
              </div>
              {errorMsg ? (
                <p className="text-rose-600 dark:text-rose-400">{errorMsg}</p>
              ) : null}
              <Button type="submit" variant="primary" size="sm" disabled={mutation.isPending}>
                <Send className="h-3.5 w-3.5" />
                {mutation.isPending ? "Sending..." : "Submit Inquiry"}
              </Button>
            </form>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
