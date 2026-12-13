# Adminex — Deployment & Operations Guide

## 1. Environment Preparation

Copy `.env.example` and provide strong production secrets (minimum 32 random characters for signing and encryption keys):

- `NODE_ENV=production`
- `MONGODB_URI` — Managed MongoDB 7+ connection string (TLS enabled)
- `JWT_ACCESS_SECRET` & `JWT_REFRESH_SECRET` — Distinct random 64-hex / 32+ char secrets
- `INTEGRATION_ENCRYPTION_KEY` — 32+ char random secret for AES-256-GCM integration credential encryption
- `CORS_ORIGIN` & `APP_BASE_URL` — Exact frontend origin(s), e.g. `https://app.adminex.io`
- `COOKIE_SECURE=true` — Required under HTTPS
- `COOKIE_SAME_SITE=none` — Set to `none` (requires `COOKIE_SECURE=true`) when Frontend (e.g. `*.vercel.app`) and Backend (e.g. `*.onrender.com`) are hosted on separate domains; keep default `lax` when sharing a root domain or Nginx proxy
- `RESEND_API_KEY` & `EMAIL_FROM` — Required for live email verification, password resets, invitations, and alert emails

---

## 2. Option A: Docker Compose (Self-Hosted)

Run MongoDB 7, Node API (`backend/Dockerfile`), and Nginx SPA (`frontend/Dockerfile`) together:

```bash
export JWT_ACCESS_SECRET="$(openssl rand -hex 32)"
export JWT_REFRESH_SECRET="$(openssl rand -hex 32)"
export INTEGRATION_ENCRYPTION_KEY="$(openssl rand -hex 32)"
export CORS_ORIGIN="http://localhost:8080"
export APP_BASE_URL="http://localhost:8080"

docker compose up -d --build
```

Verify readiness:
- Backend health & readiness: `GET http://localhost:5000/api/v1/health/ready`
- Frontend & API proxy: `http://localhost:8080`

---

## 3. Option B: Managed Cloud Hosting (Vercel + Node API + MongoDB Atlas)

### Frontend (`frontend/` on Vercel)
1. Set Vercel Root Directory to `frontend`.
2. Build Command: `npm run build` | Output Directory: `dist`.
3. Configure environment variable: `VITE_API_BASE_URL=https://api.yourdomain.com/api/v1`.
4. `frontend/vercel.json` handles client-side React Router rewrites (`/* -> /index.html`).

### Backend (`backend/` on Render / Railway / Fly.io)
1. Build Command: `npm --prefix backend ci && npm --prefix backend run build`.
2. Start Command: `npm --prefix backend start`.
3. Configure Health Check Path: `/api/v1/health/ready`.

---

## 4. Database Indexing, Retention & Backups

- **Indexes & TTL Policies:** Mongoose schemas declare compound tenant indexes and TTL retention indexes across high-volume collections (`applicationHealthChecks`, `applicationEvents`, `errorEvents`, `apiMetrics`, `alertEvents`, `aiUsageRecords`, `notifications`, `loginEvents`, `automationExecutions`, and `sessions`).
- **Backups:** Schedule daily automated snapshots on MongoDB Atlas (or `mongodump --uri="$MONGODB_URI" --archive=adminex-$(date +%F).gz --gzip` prior to upgrades).

---

## 5. Rollback Strategy

1. Deployments build immutable TypeScript (`backend/dist`, `sdk/dist`) and versioned Docker images.
2. All schema changes preserve backward-compatible defaults; no destructive migrations run automatically at startup.
3. To roll back, redeploy the previous tagged commit (`git checkout <tag>`) or container image digest and restore the pre-deploy MongoDB snapshot if a data rollback is required.

---

## 6. Troubleshooting

- **`CORS` blocked error (`403`):** Ensure browser origin matches an entry in comma-separated `CORS_ORIGIN`.
- **Cookies not persisting in production:** Verify `COOKIE_SECURE=true` is only enabled over HTTPS, and `COOKIE_DOMAIN` matches the deployed domain (or omit for single-host deployment).
- **`/api/v1/health/ready` returns `503`:** Check `MONGODB_URI` network allowlists and credentials; check structured logs via `requestId`.
