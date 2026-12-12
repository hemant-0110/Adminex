# Adminex SDK & Integration Guide (`@adminex/sdk`)

Connect any application—Node.js services, Express APIs, React frontends, or REST-compatible backends—to Adminex in minutes.

---

## 1. Prerequisites
1. Register an application in **Adminex → Applications**.
2. Copy your **Application ID** (`adx_app_...`) and environment-specific **Secret API Key** (`sk_dev_*`, `sk_stg_*`, or `sk_prd_*`).
3. Store them in your host application's environment variables (never commit secrets).

---

## 2. Node.js Application Integration

```typescript
import Adminex from "@adminex/sdk";

export const adminex = new Adminex({
  appId: process.env.ADMINEX_APP_ID!,
  apiKey: process.env.ADMINEX_API_KEY!,
  environment: (process.env.NODE_ENV as "development" | "staging" | "production") || "development",
  baseUrl: process.env.ADMINEX_BASE_URL || "http://localhost:5000/api/v1",
  sampleRate: 1.0, // 0.0 - 1.0 for events & metrics (errors & health are never sampled out)
});

// Report service health
await adminex.reportHealth({
  status: "healthy",
  checks: { database: "ok" },
});

// Track custom domain event (sensitive fields like password/token are auto-redacted)
adminex.trackEvent("user_registered", { plan: "pro" }, { userId: "usr_123" });

// Capture exception
try {
  // ...
} catch (error) {
  adminex.captureError(error, {
    category: "billing",
    severity: "high",
    context: { invoiceId: "inv_99" },
  });
}

// Graceful shutdown flush
process.on("SIGTERM", async () => {
  await adminex.shutdown();
  process.exit(0);
});
```

---

## 3. Express API Integration

Use `adminex.expressMiddleware()` to record request throughput, HTTP status codes, and response latency automatically without blocking responses:

```typescript
import express from "express";
import Adminex from "@adminex/sdk";

const app = express();
const adminex = new Adminex({
  appId: process.env.ADMINEX_APP_ID!,
  apiKey: process.env.ADMINEX_API_KEY!,
  environment: "production",
  baseUrl: process.env.ADMINEX_BASE_URL,
});

app.use(adminex.expressMiddleware());

app.get("/health", async (_req, res) => {
  void adminex.reportHealth({ status: "healthy" });
  res.json({ ok: true });
});

app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  adminex.captureError(err, { category: "http", severity: "high" });
  res.status(500).json({ error: "Internal Server Error" });
});
```

---

## 4. React / Browser Integration

> **Security Note:** Never embed a secret API key (`sk_*`) in client-side browser bundles. For browser SPAs, route telemetry through your own backend BFF proxy or use a dedicated low-privilege ingest relay that attaches `ADMINEX_API_KEY` server-side.

When proxying through your backend (`/api/telemetry`), forward events/errors to `/api/v1/ingest/batch` with your server-side `ADMINEX_API_KEY`.

---

## 5. REST API Integration (Any Language: Python, Go, Rust, PHP, Ruby)

Send authenticated JSON requests directly to `/api/v1/ingest/*`:

### Headers
- `X-Adminex-App-Id: adx_app_...`
- `X-Adminex-Api-Key: sk_prd_...` (or `Authorization: Bearer sk_prd_...`)
- `X-Adminex-Environment: production`
- `Content-Type: application/json`

### Endpoints
- `GET /api/v1/ingest/metadata` — Verify connectivity & inspect app metadata
- `POST /api/v1/ingest/health` — `{ "status": "healthy", "latencyMs": 12 }`
- `POST /api/v1/ingest/events` — `{ "name": "order_paid", "properties": { "tier": "pro" } }`
- `POST /api/v1/ingest/errors` — `{ "message": "Timeout", "severity": "high" }`
- `POST /api/v1/ingest/metrics` — `{ "endpoint": "/orders", "method": "POST", "statusCode": 201, "durationMs": 42 }`
- `POST /api/v1/ingest/batch` — Combined `{ health?, events?, errors?, metrics? }`
