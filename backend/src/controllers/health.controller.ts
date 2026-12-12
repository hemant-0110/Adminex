import type { Request, Response } from "express";
import { getDatabaseHealth } from "../config/database.js";
import { env } from "../config/env.js";
import { sendSuccess } from "../utils/apiResponse.js";

export function getHealth(req: Request, res: Response): void {
  const database = getDatabaseHealth();

  sendSuccess(res, req, {
    service: "adminex-api",
    status: database.status === "connected" ? "ok" : "degraded",
    version: "0.2.0",
    environment: env.NODE_ENV,
    uptimeSeconds: Math.floor(process.uptime()),
    database,
  });
}

export function getPlatformMeta(req: Request, res: Response): void {
  sendSuccess(res, req, {
    product: "Adminex",
    tagline: "Your entire digital ecosystem. One control center.",
    currentPhase: {
      number: 1,
      name: "Adminex Core Platform",
      status: "active",
    },
    capabilities: {
      auth: true,
      workspaces: true,
      rbac: true,
      applications: false,
      monitoring: false,
      aiIntelligence: false,
      revenue: false,
      incidents: false,
      audit: false,
      integrations: false,
    },
  });
}
