<div align="center">

# AdminEx

### *Your entire digital ecosystem. One control center.*

A multi-tenant, API-first SaaS platform for engineering teams, startups, and operators to register external applications, monitor health and latency, control AI token spend, isolate end-user governance, verify payment revenue, triage incidents, and audit workspace security from one unified control plane.

<br />

[![Live Demo](https://img.shields.io/badge/Live_Demo-Vercel-6366F1?style=for-the-badge&logo=vercel&logoColor=white)](https://adminex-psi.vercel.app/)
[![Backend API](https://img.shields.io/badge/API-Render_Live-4F46E5?style=for-the-badge&logo=render&logoColor=white)](https://adminex-api.onrender.com/api/v1/health/ready)
[![CI Pipeline](https://img.shields.io/github/actions/workflow/status/hemant-0110/Adminex/ci.yml?branch=main&style=for-the-badge&label=CI&logo=githubactions&logoColor=white)](https://github.com/hemant-0110/Adminex/actions/workflows/ci.yml)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.7-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![MongoDB Atlas](https://img.shields.io/badge/MongoDB-Atlas-13AA52?style=for-the-badge&logo=mongodb&logoColor=white)](https://www.mongodb.com/atlas)

<br />

[**Live Demo**](https://adminex-psi.vercel.app/) · [**GitHub Repository**](https://github.com/hemant-0110/Adminex) · [Plans & Pricing](https://adminex-psi.vercel.app/pricing) · [SDK Docs](https://adminex-psi.vercel.app/docs) · [API Reference](./API_DOCUMENTATION.md) · [Architecture](./ARCHITECTURE.md) · [Security](./SECURITY.md)

</div>

---

## Table of Contents

- [About AdminEx](#about-adminex)
- [Product Preview](#product-preview)
- [Key Features & Implementation Status](#key-features--implementation-status)
- [Screenshots Gallery](#screenshots-gallery)
- [Technology Stack](#technology-stack)
- [System Architecture](#system-architecture)
- [Application Workflow](#application-workflow)
- [Security](#security)
- [Installation & Local Development](#installation--local-development)
- [Environment Variables](#environment-variables)
- [API Documentation](#api-documentation)
- [Deployment](#deployment)
- [Project Structure](#project-structure)
- [Roadmap](#roadmap)
- [Contributing](#contributing)
- [License](#license)

---

## About AdminEx

Modern digital products rarely live in a single repository: a SaaS team might operate a React web client, one or more Express/Node APIs, an AI microservice, and Stripe or Razorpay billing webhooks simultaneously. Checking separate vendor dashboards for uptime, error traces, AI token spend, user access, and security audits fragments operational visibility.

**AdminEx** centralizes those operational workflows into a **multi-tenant control center** designed for solo developers, freelancers, startups, and engineering teams.

### Why AdminEx differs from a generic admin template

- **Server-enforced multi-tenancy & RBAC:** Every workspace-scoped API request validates authenticated `WorkspaceMember` permissions (`owner`, `admin`, `member`, `viewer`) on the backend rather than relying on client route guards.
- **Stack-agnostic connectivity via `@adminex/sdk`:** External applications connect over versioned REST ingestion APIs (`/api/v1/ingest/*`) using environment-scoped (`development`, `staging`, `production`) one-time secret keys with automatic sensitive-field scrubbing and retry backoff.
- **Honest operational telemetry:** Overview, monitoring, AI cost, and revenue dashboards reflect real collected records and empty states rather than fabricated mock metrics, explicitly distinguishing provider-confirmed revenue and AI billing from estimated values.
- **Built-in entitlement & quota engine:** Free, Pro, Team, and Enterprise limits enforce application, member, integration, automation, per-minute API rate caps, and monthly API/event quotas directly in middleware.

---

## Product Preview

<div align="center">
  <a href="https://adminex-psi.vercel.app/features" target="_blank">
    <img src="docs/screenshots/features.png" alt="AdminEx Platform Capabilities Overview on adminex-psi.vercel.app" width="840" />
  </a>
  <p><em>AdminEx operational overview on <a href="https://adminex-psi.vercel.app/features">adminex-psi.vercel.app/features</a> showcasing all eight control-plane capabilities in the Graphite &amp; Electric Indigo theme.</em></p>
</div>

---

## Key Features & Implementation Status

All modules below have been verified directly in the repository (`frontend/src/App.tsx`, `backend/src/routes/`, `backend/src/services/`, and `backend/tests/`).

### Fully Implemented Capabilities

| Domain | Capabilities Verified in Codebase |
| --- | --- |
| **Authentication & Sessions** | Registration, login, logout, email verification, forgot/reset password, active session listing, single-session & logout-all revocation, `bcryptjs` (cost 12), rotating SHA-256 refresh tokens stored in `HttpOnly` cookies. |
| **Multi-Tenant Workspaces & RBAC** | Personal and organization workspaces, multi-workspace switching, token-hashed email invitations, server-side RBAC across `owner`, `admin`, `member`, and `viewer`. |
| **Application Registry & Credentials** | Application lifecycle (create, edit, archive, restore, delete), `development` / `staging` / `production` isolation, one-time secret keys (`sk_dev_*`, `sk_stg_*`, `sk_prd_*`) stored as SHA-256 hashes, credential rotation & revocation. |
| **`@adminex/sdk` & Ingestion API** | Lightweight non-blocking Node/TypeScript SDK (`reportHealth`, `trackEvent`, `captureError`, `trackMetric`, `trackAiUsage`, `syncUser`, `trackRevenue`, `expressMiddleware`) with sampling, retries, batching, and dual client/server secret scrubbing. |
| **Monitoring & Observability** | Background 15-second health probe scheduler, uptime tracking, API latency aggregation (`avg`, `P95`, `P99`), status code breakdowns, grouped errors with triage state, and threshold alert rules. |
| **AI Cost Intelligence & Budgets** | Token and cost tracking across OpenAI, Google Gemini, Anthropic, and Groq (`estimated` vs `provider_verified` vs `app_reported`), workspace/app/provider monthly budgets, and threshold triggers. |
| **Isolated End-User Governance** | Separate `externalAppUsers` collection keyed by `(applicationId, externalUserId)` with search/filtering and HMAC-SHA256 signed remote webhook actions (`suspend`, `reactivate`, `revoke_sessions`). |
| **Revenue & Payment Webhooks** | Verified Stripe (`Stripe-Signature`) and Razorpay (`X-Razorpay-Signature`) webhook ingestion with `crypto.timingSafeEqual`, unique replay deduplication, MRR/ARR/LTV analytics, and SDK revenue events. |
| **Incidents & Notifications** | Automatic incident creation on probe failures/triggers, incident states (`open`, `investigating`, `identified`, `resolved`), owner assignment, timeline notes, and delivery to In-App, Email, Slack, Discord, and webhooks. |
| **Security & Append-Only Audit** | Immutable `AuditLog` protected via Mongoose pre-hooks + `403 AUDIT_LOG_IMMUTABLE` route guards, `AsyncLocalStorage` request context, failed-login anomaly alerts, and admin session revocation. |
| **Integrations & Rule Automations** | 11-provider catalog (`GitHub`, `GitLab`, `Vercel`, `AWS`, `Google Cloud`, `MongoDB Atlas`, `Sentry`, `Slack`, `Discord`, `Stripe`, `Razorpay`) with `AES-256-GCM` secret encryption + declarative `WHEN -> IF -> THEN` automation engine (no `eval` or arbitrary code execution). |
| **Tier Quotas & API Rate Limits** | Centralized Free (`3 apps`, `2 members`, `10,000 monthly API/events`, `60 req/min`), Pro (`250,000/mo`, `300 req/min`), Team (`2,000,000/mo`, `1,000 req/min`), and Enterprise (`Unlimited events`, `3,000 req/min`) enforcement. |

### Partially Implemented / Explicitly Scoped Boundaries

- **SaaS Subscription Checkout (`Partially Implemented`):** Plan upgrades, downgrades, 14-day trials, and cancellations run through AdminEx's built-in MongoDB subscription engine (`billingPortal.provider: "built_in"`). Connecting Stripe/Razorpay Checkout for AdminEx's own SaaS seat billing is designed for future extension (connected customer app Stripe/Razorpay webhooks are already verified in the Revenue module).
- **AI Operational Assistant (`Scoped Implementation`):** `/api/v1/workspaces/:workspaceId/ai/assistant` uses a read-only **deterministic data-grounded query engine** (`providerMode: "grounded_deterministic"`) querying live MongoDB metrics, open errors, health checks, and AI spend rather than an external generative LLM API, and explicitly blocks destructive actions (`actionBlocked: true`).
- **Cloud Verification Probes (`Partially Implemented`):** GitHub, GitLab, Vercel, Sentry, Slack, Discord, Stripe, and Razorpay perform live HTTP API/webhook verification; AWS, Google Cloud, and MongoDB Atlas encrypt and store credentials and accept an optional custom verification endpoint URL (`verifyEndpointUrl`).
- **Transactional Email Sandbox (`Resend`):** Configured via `RESEND_API_KEY`; falls back gracefully to console link previews when `RESEND_API_KEY` is unset or when sandbox sender rules reject unverified recipient domains during development.
- **Redis Caching:** Referenced as an optional scaling path in `.env.example` and architecture docs; active rate limiting uses `express-rate-limit` and in-memory sliding windows without requiring a live Redis server.

---

## Screenshots Gallery

All screenshots below were captured directly from the live Vercel deployment (`https://adminex-psi.vercel.app/`) in a `1440x900` desktop viewport and verified with zero placeholder graphics.

### Main Interface & Capabilities

<table>
  <tr>
    <td align="center" valign="top" width="50%">
      <a href="docs/screenshots/hero.png">
        <img src="docs/screenshots/hero.png" alt="AdminEx Landing Hero" width="420" />
      </a>
      <br />
      <strong>Landing Page (<code>/</code>)</strong>
      <br />
      <sub>Graphite &amp; Electric Indigo hero and core capability overview</sub>
    </td>
    <td align="center" valign="top" width="50%">
      <a href="docs/screenshots/features.png">
        <img src="docs/screenshots/features.png" alt="AdminEx Platform Capabilities" width="420" />
      </a>
      <br />
      <strong>Platform Capabilities (<code>/features</code>)</strong>
      <br />
      <sub>All 8 operational control-plane pillars</sub>
    </td>
  </tr>
</table>

### Plans, Integrations, Docs & Contact

<table>
  <tr>
    <td align="center" valign="top" width="50%">
      <a href="docs/screenshots/pricing.png">
        <img src="docs/screenshots/pricing.png" alt="AdminEx Pricing Tiers" width="420" />
      </a>
      <br />
      <strong>SaaS Plans (<code>/pricing</code>)</strong>
      <br />
      <sub>Live tier definitions and API limits served from Render</sub>
    </td>
    <td align="center" valign="top" width="50%">
      <a href="docs/screenshots/integrations.png">
        <img src="docs/screenshots/integrations.png" alt="AdminEx Integrations Catalog" width="420" />
      </a>
      <br />
      <strong>Integrations Catalog (<code>/integrations-catalog</code>)</strong>
      <br />
      <sub>11 supported SCM, cloud, DB, alerting &amp; payment providers</sub>
    </td>
  </tr>
  <tr>
    <td align="center" valign="top" width="50%">
      <a href="docs/screenshots/docs-quickstart.png">
        <img src="docs/screenshots/docs-quickstart.png" alt="AdminEx SDK Quickstart" width="420" />
      </a>
      <br />
      <strong>Developer Quickstart (<code>/docs</code>)</strong>
      <br />
      <sub>Interactive code usage for <code>@adminex/sdk</code> and REST namespaces</sub>
    </td>
    <td align="center" valign="top" width="50%">
      <a href="docs/screenshots/contact.png">
        <img src="docs/screenshots/contact.png" alt="AdminEx Contact Form" width="420" />
      </a>
      <br />
      <strong>Commercial Contact (<code>/contact</code>)</strong>
      <br />
      <sub>Rate-limited enterprise inquiry workflow</sub>
    </td>
  </tr>
</table>

### Authentication

<table>
  <tr>
    <td align="center" valign="top" width="50%">
      <a href="docs/screenshots/login.png">
        <img src="docs/screenshots/login.png" alt="AdminEx Sign In" width="420" />
      </a>
      <br />
      <strong>Sign In (<code>/login</code>)</strong>
      <br />
      <sub>Cookie-backed JWT authentication flow</sub>
    </td>
    <td align="center" valign="top" width="50%">
      <a href="docs/screenshots/register.png">
        <img src="docs/screenshots/register.png" alt="AdminEx Registration" width="420" />
      </a>
      <br />
      <strong>Account &amp; Workspace Signup (<code>/register</code>)</strong>
      <br />
      <sub>Auto-provisions initial personal workspace</sub>
    </td>
  </tr>
</table>

> **Note on Authenticated Console Views:** Workspace console pages (`/`, `/applications`, `/monitoring`, `/ai-intelligence`, `/revenue`, `/incidents`, `/security`, `/integrations`, `/users`, `/settings`, and `/billing`) require an authenticated session and workspace membership, so screenshots of those live production console screens were not captured without inventing or exposing credentials.

---

## Technology Stack

| Layer | Technologies Used |
| --- | --- |
| **Frontend** | ![React](https://img.shields.io/badge/React_19-20232A?style=flat-square&logo=react&logoColor=61DAFB) ![Vite](https://img.shields.io/badge/Vite_6-646CFF?style=flat-square&logo=vite&logoColor=white) ![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=flat-square&logo=typescript&logoColor=white) React Router v7, TanStack Query v5 |
| **UI & Styling** | ![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS_v4-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white) Recharts, Lucide Icons, Graphite + Electric Indigo CSS variables (Dark &amp; Light themes) |
| **Backend** | ![Node.js](https://img.shields.io/badge/Node.js-339933?style=flat-square&logo=nodedotjs&logoColor=white) ![Express](https://img.shields.io/badge/Express_4-000000?style=flat-square&logo=express&logoColor=white) ![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=flat-square&logo=typescript&logoColor=white) Zod schema validation |
| **Database** | ![MongoDB](https://img.shields.io/badge/MongoDB_Atlas-47A248?style=flat-square&logo=mongodb&logoColor=white) Mongoose 8 (32 domain models) |
| **Authentication & Security** | `jsonwebtoken`, `bcryptjs`, `cookie-parser`, `helmet`, `cors`, `express-rate-limit`, Node `crypto` (`AES-256-GCM`, `HMAC-SHA256`) |
| **Developer SDK** | `@adminex/sdk` (`sdk/`) — zero-dependency ESM TypeScript package (`fetch`-based) |
| **Email & Integrations** | Resend HTTP API (`https://api.resend.com/emails`), Slack/Discord webhooks, Stripe &amp; Razorpay HMAC webhooks |
| **Hosting & Tooling** | ![Vercel](https://img.shields.io/badge/Vercel-000000?style=flat-square&logo=vercel&logoColor=white) ![Render](https://img.shields.io/badge/Render-46E3B7?style=flat-square&logo=render&logoColor=black) ![Docker](https://img.shields.io/badge/Docker-2496ED?style=flat-square&logo=docker&logoColor=white) ![GitHub Actions](https://img.shields.io/badge/GitHub_Actions-2088FF?style=flat-square&logo=githubactions&logoColor=white) Vitest, Supertest, ESLint, `tsx` |

---

## System Architecture

AdminEx runs as a **modular monolith** monorepo (`frontend/`, `backend/`, `sdk/`) deployed across Vercel, Render, and MongoDB Atlas:

```mermaid
flowchart TB
    Browser["User Browser\n(Dark / Light Graphite UI)"]
    ExtApps["External Connected Apps\n(@adminex/sdk / REST)"]
    Payments["Payment Providers\n(Stripe & Razorpay)"]

    subgraph Vercel["Vercel Edge Hosting"]
        FE["React 19 + Vite + TypeScript\nTanStack Query · Recharts · Tailwind v4"]
    end

    subgraph Render["Render Web Service (Node.js)"]
        API["Express REST API (/api/v1)\nAuth · RBAC · Plan Quotas · Rate Limiter"]
        Probe["Background Health Probe Scheduler\n(15s poll interval)"]
        Auto["Automation & Alert Dispatcher\n(WHEN → IF → THEN Rules)"]
    end

    subgraph Data["Persistence & External APIs"]
        Atlas[("MongoDB Atlas\n32 Mongoose Collections")]
        Resend["Resend API\nTransactional & Alert Emails"]
        Integrations["Verified Integrations\nSlack · Discord · GitHub · Vercel · Sentry"]
    end

    Browser -->|HTTPS| FE
    FE -->|CORS + HttpOnly Cookies| API
    ExtApps -->|x-adminex-api-key + Scrubber| API
    Payments -->|HMAC-SHA256 Webhooks| API

    API --> Atlas
    Probe --> Atlas
    Probe --> Auto
    Auto --> Atlas
    API --> Resend
    Auto --> Integrations
```

---

## Application Workflow

1. **Account & Workspace Creation:** A user registers via `/register` (`POST /api/v1/auth/register`). The backend hashes the password with `bcryptjs`, stores a SHA-256 verification token, sets `HttpOnly` access/refresh cookies backed by a `Session` record, and auto-creates an initial **Free-tier Personal Workspace** (`Subscription` + `WorkspaceMember` with `owner` role).
2. **Application Registration:** Inside the workspace, an authorized member creates an application (`POST /api/v1/workspaces/:workspaceId/applications`). AdminEx provisions isolated `development`, `staging`, and `production` `ApplicationEnvironment` records and issues one-time secret keys (`sk_dev_*`, `sk_stg_*`, `sk_prd_*`) stored only as SHA-256 hashes.
3. **External SDK Connectivity:** The host app initializes `@adminex/sdk` with `appId`, `apiKey`, and `environment`. Telemetry calls (`reportHealth`, `trackEvent`, `captureError`, `trackMetric`, `trackAiUsage`, `syncUser`, `trackRevenue`) scrub sensitive keys client-side and post non-blockingly to `/api/v1/ingest/*`.
4. **Plan & Quota Enforcement:** Before handling requests, `applyWorkspacePlanRateLimit` and `enforceIngestPlanLimit` verify active tier limits (`Free`: `60 req/min`, `10,000 monthly API & telemetry events`) and return `X-RateLimit-*` and `X-Monthly-Quota-*` response headers.
5. **Monitoring, Alerts & Audit:** The 15-second health probe scheduler monitors configured endpoint URLs, opens `Incident` records on outages, dispatches configured notifications (`In-App`, `Email`, `Slack`, `Discord`, `Webhook`), runs declarative automation triggers, and writes immutable `AuditLog` entries with request context.

---

## Security

AdminEx enforces multiple defense-in-depth layers implemented across middleware, models, and services (detailed in [SECURITY.md](./SECURITY.md)):

- **Password & Token Hashing:** Passwords use `bcryptjs` (cost factor `12`). Refresh tokens, email verification tokens, password reset tokens, workspace invitation tokens, and application SDK keys (`secretHash`) are stored exclusively as **SHA-256 digests**.
- **Session Revocation:** Every authenticated request checks both JWT signature validity and the MongoDB `Session` record (`revokedAt: null`, `expiresAt > now`), ensuring immediate access revocation upon logout, password reset, or admin termination.
- **Cookie Security:** Access (`15m` default) and refresh (`7d` default) JWTs travel in `HttpOnly` cookies with configurable `COOKIE_SAME_SITE` (`lax` in dev, `none` for cross-origin production) and `COOKIE_SECURE`.
- **Integration Secret Vault:** Third-party integration credentials are encrypted at rest with **`AES-256-GCM`** via `INTEGRATION_ENCRYPTION_KEY`, excluded from default Mongoose queries (`select: false`), and never returned in plaintext after creation.
- **Webhook & Action Verification:** Stripe and Razorpay webhooks and remote application user actions verify `HMAC-SHA256` signatures using constant-time `crypto.timingSafeEqual`.
- **Input & Network Hardening:** `helmet` HTTP security headers, explicit `CORS_ORIGIN` allowlisting (`403` rejection on untrusted origins), `100kb` JSON payload limits, Zod validation, `sanitizeInputMiddleware` (stripping MongoDB `$` operators and prototype pollution keys), layered `express-rate-limit` + plan rate limits, and immutable Mongoose pre-hooks on `AuditLog`.

> *Disclaimer: While AdminEx implements strong application-layer security controls, it has not undergone a third-party penetration test or formal compliance certification (such as SOC 2 or ISO 27001).*

---

## Installation & Local Development

Verified on **Windows (PowerShell)**, **macOS**, and **Linux** (`bash`/`zsh`).

### 1. Prerequisites

- **Node.js** `>= 20 LTS` (SDK requires `>= 18`; CI runs on Node `22`)
- **npm** `>= 10`
- **MongoDB Atlas** URI or local MongoDB `>= 7.0` *(optional in local dev if `USE_IN_MEMORY_DB=true`)*

### 2. Clone & Install Dependencies

```bash
git clone https://github.com/hemant-0110/Adminex.git
cd Adminex

npm install
npm --prefix sdk install
npm --prefix backend install
npm --prefix frontend install
```

### 3. Configure Environment Files

**macOS / Linux:**

```bash
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env
```

**Windows (PowerShell):**

```powershell
Copy-Item backend\.env.example backend\.env
Copy-Item frontend\.env.example frontend\.env
```

Update `backend/.env` with your `MONGODB_URI` (or set `USE_IN_MEMORY_DB=true` for an ephemeral local MongoDB instance during development) and random `32+` character JWT secrets.

### 4. Start Development Servers

Run both API (`http://localhost:5000`) and Vite UI (`http://localhost:5173`) concurrently from the repository root:

```bash
npm run dev
```

Or run them in separate terminals:

```bash
# Terminal 1 — Backend API
npm --prefix backend run dev

# Terminal 2 — Frontend UI
npm --prefix frontend run dev
```

Verify readiness locally: `http://localhost:5000/api/v1/health/ready`

### 5. Build, Lint, Typecheck & Test Commands

```bash
npm run typecheck    # Typecheck sdk, backend, and frontend
npm run lint         # Run ESLint across frontend
npm run build        # Build sdk, backend (tsc), and frontend (vite build)
npm test             # Run Vitest suites across @adminex/sdk and @adminex/backend
```

---

## Environment Variables

### Frontend Variables (`frontend/.env`)

> ⚠️ **Browser Exposure Warning:** Every `VITE_*` variable is statically embedded into the client JavaScript bundle at build time and is publicly visible in the browser. Never put secrets or API keys in `frontend/.env`.

| Variable | Purpose | Required | Example Value |
| --- | --- | --- | --- |
| `VITE_API_BASE_URL` | Base URL for backend `/api/v1` API calls (defaults to `/api/v1` if omitted) | Required in cross-origin prod | `https://adminex-api.onrender.com/api/v1` |
| `VITE_APP_NAME` | Application brand name reference | Optional | `Adminex` |

### Backend Variables (`backend/.env`)

Validated strictly on startup via Zod in [backend/src/config/env.ts](./backend/src/config/env.ts). Never commit real values.

| Variable | Purpose | Required | Example Placeholder |
| --- | --- | --- | --- |
| `NODE_ENV` | Runtime mode (`development`, `test`, `production`) | Yes (default `development`) | `development` |
| `PORT` | Express HTTP port | Yes (default `5000`) | `5000` |
| `CORS_ORIGIN` | Comma-separated allowed frontend origins | Yes | `http://localhost:5173` |
| `APP_BASE_URL` | Frontend base URL used in verification/reset/invite email links | Yes | `http://localhost:5173` |
| `LOG_LEVEL` | Minimum log severity (`debug`, `info`, `warn`, `error`) | Optional (default `info`) | `info` |
| `MONGODB_URI` | MongoDB / MongoDB Atlas connection string | Required in production | `mongodb+srv://user:password@cluster.mongodb.net/adminex` |
| `USE_IN_MEMORY_DB` | Starts ephemeral local `mongodb-memory-server` when `MONGODB_URI` is empty and not in production | Optional (`false`) | `false` |
| `JWT_ACCESS_SECRET` | Signing secret for access tokens (32+ chars required in production) | Required in production | `replace_with_random_32_plus_char_secret` |
| `JWT_REFRESH_SECRET` | Signing secret for refresh tokens (32+ chars required in production) | Required in production | `replace_with_random_32_plus_char_secret` |
| `INTEGRATION_ENCRYPTION_KEY` | Key material for `AES-256-GCM` integration credential encryption | Recommended in production | `replace_with_64_hex_character_key` |
| `JWT_ACCESS_EXPIRES_IN` | Access token lifetime | Optional (`15m`) | `15m` |
| `JWT_REFRESH_EXPIRES_IN` | Refresh token lifetime | Optional (`7d`) | `7d` |
| `COOKIE_DOMAIN` | Optional explicit cookie domain attribute | Optional (`""`) | `` |
| `COOKIE_SAME_SITE` | Cookie `SameSite` policy (`lax`, `strict`, `none`) | Optional (`lax`) | `none` *(cross-origin prod)* |
| `COOKIE_SECURE` | Enforces `Secure` cookie attribute (`true` recommended/enforced in prod) | Optional (`false`) | `true` |
| `RESEND_API_KEY` | Resend API key for live transactional & alert emails | Optional | `re_replace_with_resend_api_key` |
| `EMAIL_FROM` | Sender header for outbound emails | Optional | `Adminex <no-reply@adminex.local>` |

---

## API Documentation

All endpoints are served under `/api/v1` with uniform JSON envelopes (`{ success, data, meta }` or `{ success: false, error, meta }`). Full endpoint contracts live in [API_DOCUMENTATION.md](./API_DOCUMENTATION.md).

| Method & Namespace | Auth | Purpose |
| --- | --- | --- |
| `GET /api/v1/health`, `/health/ready`, `/meta` | Public | Liveness, MongoDB readiness check, and platform metadata |
| `GET /api/v1/public/plans`, `POST /public/contact` | Public | Centralized SaaS tier definitions & commercial inquiry submission |
| `POST /api/v1/auth/register`, `login`, `refresh`, `logout`, `verify-email`, `forgot-password`, `reset-password` | Public / Cookie | Cookie-based authentication lifecycle and token verification |
| `GET /api/v1/auth/me`, `sessions`, `DELETE /sessions/:id`, `POST /logout-all` | Cookie Auth | Authenticated profile and active session governance |
| `GET/POST /api/v1/workspaces`, `/:workspaceId/overview`, `members`, `invitations` | Workspace RBAC | Multi-tenant workspace CRUD, invitations, and role permissions |
| `.../workspaces/:workspaceId/applications`, `environments`, `credentials` | Workspace RBAC | Multi-app registry, one-time API key issuance, rotation & revocation |
| `POST /api/v1/ingest/health`, `events`, `errors`, `metrics`, `ai-usage`, `users`, `revenue`, `batch` | SDK Key (`x-adminex-*`) | External application telemetry ingestion (quota & rate-limit checked) |
| `.../workspaces/:workspaceId/monitoring/*`, `ai/*`, `app-users/*`, `revenue/*` | Workspace RBAC | Uptime/latency analytics, AI spend/assistant, user actions, revenue KPIs |
| `POST /api/v1/webhooks/payments/:provider/:webhookEndpointId` | HMAC Signature | Signed Stripe & Razorpay payment webhook ingestion |
| `.../workspaces/:workspaceId/incidents/*`, `notifications/*`, `audit/*`, `security/*` | Workspace RBAC | Incident triage, multi-channel alerts, immutable audit logs, security posture |
| `.../workspaces/:workspaceId/integrations/*`, `automations/*`, `billing/*` | Workspace RBAC | Verified integration vault, rule automations, and tier metering/upgrades |

<details>
<summary><strong>Example: Integrating an external Node/Express app with <code>@adminex/sdk</code></strong></summary>

```ts
import Adminex from "@adminex/sdk";

const adminex = new Adminex({
  appId: process.env.ADMINEX_APP_ID!,
  apiKey: process.env.ADMINEX_API_KEY!,
  environment: "production",
  baseUrl: "https://adminex-api.onrender.com/api/v1",
});

adminex.reportHealth({ status: "healthy", latencyMs: 18 });
adminex.trackEvent("subscription_activated", { plan: "pro" });
adminex.trackAiUsage({ provider: "openai", model: "gpt-4o", inputTokens: 800, outputTokens: 250 });
```

See [docs/SDK_INTEGRATION_GUIDE.md](./docs/SDK_INTEGRATION_GUIDE.md) for React, Express middleware, sampling, and custom REST examples.

</details>

---

## Deployment

AdminEx runs live in production using split cloud hosting:

- **Frontend (`https://adminex-psi.vercel.app/`):** Deployed on **Vercel** from `frontend/` with SPA rewrites defined in [frontend/vercel.json](./frontend/vercel.json) and `VITE_API_BASE_URL=https://adminex-api.onrender.com/api/v1`.
- **Backend (`https://adminex-api.onrender.com`):** Deployed on **Render** from `backend/` using:
  - Build command: `npm install && npm run build` *(compile-time `typescript` and `@types/*` live in `dependencies` so `NODE_ENV=production` builds cleanly without installing `mongodb-memory-server`)*
  - Start command: `npm start` (`node dist/server.js`)
  - Health check path: `/api/v1/health/ready`
  - Cross-origin cookies enabled via `CORS_ORIGIN=https://adminex-psi.vercel.app`, `COOKIE_SECURE=true`, and `COOKIE_SAME_SITE=none`.
- **Database:** Hosted on **MongoDB Atlas** (`USE_IN_MEMORY_DB=false`).

Self-hosted container definitions (`backend/Dockerfile`, `frontend/Dockerfile`, `frontend/nginx.conf`, and `docker-compose.yml`) and step-by-step cloud deployment/rollback procedures are documented in [docs/DEPLOYMENT_GUIDE.md](./docs/DEPLOYMENT_GUIDE.md).

---

## Project Structure

```text
Adminex/
├── .github/workflows/ci.yml        # GitHub Actions CI (typecheck, lint, build, Vitest)
├── backend/
│   ├── src/
│   │   ├── config/                 # Env Zod validation, MongoDB connection, logger, plans, RBAC
│   │   ├── controllers/            # Express route handlers
│   │   ├── middleware/             # Auth, workspace isolation, SDK auth, rate & quota limits, sanitization
│   │   ├── models/                 # 32 Mongoose schemas (User, Workspace, Application, AuditLog, etc.)
│   │   ├── routes/                 # /api/v1 modular routers
│   │   ├── services/               # Core domain & background probe/automation services
│   │   ├── utils/                  # AppError, crypto/AES-256-GCM, cookies, secret scrubber
│   │   ├── app.ts                  # Express application setup
│   │   └── server.ts               # Server bootstrap & graceful shutdown
│   ├── tests/                      # Phase 1–12 Vitest + Supertest integration suite
│   ├── Dockerfile
│   └── package.json
├── frontend/
│   ├── src/
│   │   ├── components/             # Shared UI design system, billing portal, layout & charts
│   │   ├── config/                 # Navigation and workspace module metadata
│   │   ├── context/                # AuthContext & ThemeContext (Dark/Light Graphite + Indigo)
│   │   ├── layouts/                # AppShell & PublicLayout
│   │   ├── pages/                  # Public site, auth screens, and all workspace pages
│   │   ├── services/               # Typed API client & domain service hooks
│   │   ├── styles/                 # Centralized CSS tokens & Recharts theme helpers
│   │   └── types/                  # Shared frontend TypeScript API models
│   ├── vercel.json
│   ├── Dockerfile
│   └── package.json
├── sdk/
│   ├── src/                        # @adminex/sdk source (client, scrubber, sampling, Express middleware)
│   └── tests/                      # SDK unit/retry tests
├── docs/
│   ├── screenshots/                # Real screenshots captured from adminex-psi.vercel.app
│   ├── DEPLOYMENT_GUIDE.md
│   └── SDK_INTEGRATION_GUIDE.md
├── API_DOCUMENTATION.md
├── ARCHITECTURE.md
├── CHANGELOG.md
├── DATABASE_SCHEMA.md
├── PROGRESS.md
├── PROJECT_PLAN.md
├── SECURITY.md
├── docker-compose.yml
└── package.json
```

---

## Roadmap

### Completed

- [x] Core platform foundation, authentication, `HttpOnly` rotating sessions, workspaces, and RBAC (Phases 0–1)
- [x] Multi-application registry, environments, one-time credentials, `@adminex/sdk`, and `/api/v1/ingest/*` (Phases 2–3)
- [x] Real-time health probes, P95/P99 latency metrics, grouped error triage, and alert rules (Phase 4)
- [x] AI token & cost analytics, monthly budgets, and deterministic read-only operational assistant (Phase 5)
- [x] Isolated application user governance with signed webhooks, Stripe/Razorpay revenue analytics, incidents & notifications (Phases 6–8)
- [x] Append-only audit logs, anomaly detection, verified 11-provider integrations Vault (`AES-256-GCM`), and rule automations (Phases 9–10)
- [x] Public SaaS pages, Free/Pro/Team/Enterprise quotas & per-minute API limits, security hardening, CI/Docker/Vercel/Render deployment, and Graphite + Electric Indigo UI migration (Phases 11–12)

### In Progress / Future Improvements

- [ ] **External SaaS Checkout Integration:** Wire live Stripe Checkout & Customer Portal webhooks for AdminEx platform subscriptions (extending the built-in billing portal)
- [ ] **Distributed Rate Limiting & Caching:** Optional Redis-backed shared rate limiting and caching across horizontally scaled API instances
- [ ] **Live Generative AI Adapter:** Optional LLM provider adapter layered over the existing deterministic data-grounded context fetcher
- [ ] **Dedicated Cloud Provider Verification Adapters:** Native AWS STS / GCP IAM / MongoDB Atlas Admin API verification clients beyond custom verification endpoints

---

## Contributing

Contributions are welcome:

1. **Fork** the repository (`https://github.com/hemant-0110/Adminex`).
2. **Create a feature branch:** `git checkout -b feat/your-feature-name`
3. **Make focused changes** and ensure no `.env` files or secrets are staged.
4. **Verify all checks locally:**
   ```bash
   npm run typecheck
   npm run lint
   npm run build
   npm test
   ```
5. **Commit cleanly** and open a **Pull Request** describing what changed and how it was verified.

---

## License

No `LICENSE` file has been specified in this repository yet. All rights remain reserved by the repository owner until an explicit open-source or commercial license is added.

---

<div align="center">

**AdminEx** — *Your entire digital ecosystem. One control center.*

[Live Demo](https://adminex-psi.vercel.app/) · [GitHub Repository](https://github.com/hemant-0110/Adminex) · [Backend Health](https://adminex-api.onrender.com/api/v1/health/ready)

Maintained by [@hemant-0110](https://github.com/hemant-0110)

</div>
