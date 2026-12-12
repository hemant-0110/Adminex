# Adminex

> **Your entire digital ecosystem. One control center.**

Adminex is a universal application and business operations management platform designed to help individuals, developers, startups, freelancers, and businesses connect, monitor, manage, and understand multiple external applications from one centralized, multi-tenant workspace.

---

## Architecture Overview

Adminex follows a **modular monolith** architecture split into cleanly separated packages:

- `frontend/` — React + TypeScript + Vite + Tailwind CSS + TanStack Query + React Router + Recharts + Lucide Icons
- `backend/` — Node.js + Express + TypeScript + Mongoose (MongoDB) REST API (`/api/v1`)
- `sdk/` — Reserved for the `@adminex/sdk` developer package (Phase 3)
- `docs/` — Extended technical and integration guides

---

## Prerequisites

- **Node.js** >= 20 LTS (verified on Node v26.13.1)
- **npm** >= 10 (verified on npm 11.20.0)
- **MongoDB** >= 7.0 (optional during Phase 0 initialization; required starting Phase 1)

---

## Quick Start

### 1. Configure Environment Variables

Copy `.env.example` values into `backend/.env` and `frontend/.env` (or use the included `.env.example` templates in each directory):

```bash
# Backend
cp backend/.env.example backend/.env

# Frontend
cp frontend/.env.example frontend/.env
```

### 2. Install Dependencies

From the project root:

```bash
npm install
npm --prefix backend install
npm --prefix frontend install
```

### 3. Run Development Servers

Run backend and frontend in separate terminals (or together via root dev script):

```bash
# Terminal 1 — Backend API (http://localhost:5000)
npm --prefix backend run dev

# Terminal 2 — Frontend UI (http://localhost:5173)
npm --prefix frontend run dev
```

Or run both concurrently from the root:

```bash
npm run dev
```

### 4. Verify Connectivity

- Backend health endpoint: `GET http://localhost:5000/api/v1/health`
- Frontend workspace shell: `http://localhost:5173` (displays live API connectivity status in the Overview panel)

---

## Available Scripts

| Location | Command | Purpose |
| --- | --- | --- |
| Root | `npm run dev` | Start backend and frontend concurrently |
| Root | `npm run typecheck` | Type-check `sdk`, `backend`, and `frontend` |
| Root | `npm run lint` | Run ESLint on `frontend` |
| Root | `npm run build` | Build `sdk`, `backend`, and production `frontend` bundle |
| Root | `npm test` | Run Vitest suites across `@adminex/sdk` and `@adminex/backend` |
| Backend | `npm --prefix backend run dev` | Start Express API with hot reload (`tsx watch`) |
| Frontend | `npm --prefix frontend run dev` | Start Vite dev server |

---

## Project Documentation

- [PROJECT_PLAN.md](./PROJECT_PLAN.md) — Complete 12-phase roadmap & execution plan
- [ARCHITECTURE.md](./ARCHITECTURE.md) — System boundaries, stack choices, and design patterns
- [PROGRESS.md](./PROGRESS.md) — Live phase-by-phase implementation status
- [DATABASE_SCHEMA.md](./DATABASE_SCHEMA.md) — Multi-tenant MongoDB/Mongoose schema design
- [API_DOCUMENTATION.md](./API_DOCUMENTATION.md) — Versioned REST API conventions and endpoints
- [SECURITY.md](./SECURITY.md) — Security architecture, threat mitigations, and policies
- [CHANGELOG.md](./CHANGELOG.md) — Release and phase milestone history
- [docs/SDK_INTEGRATION_GUIDE.md](./docs/SDK_INTEGRATION_GUIDE.md) — Connecting React, Node.js, and REST apps via `@adminex/sdk`
- [docs/DEPLOYMENT_GUIDE.md](./docs/DEPLOYMENT_GUIDE.md) — Docker, Vercel, MongoDB backup, and rollback guide
