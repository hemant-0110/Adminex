import type { Request, Response } from "express";
import { getDatabaseHealth } from "../config/database.js";
import { env } from "../config/env.js";
import { sendSuccess } from "../utils/apiResponse.js";

export function getHealth(req: Request, res: Response): void {
  const database = getDatabaseHealth();

  sendSuccess(res, req, {
    service: "adminex-api",
    status: database.status === "connected" ? "ok" : "degraded",
    version: "0.11.0",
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
      number: 10,
      name: "Integrations & Automation",
      status: "active",
    },
    capabilities: {
      auth: true,
      workspaces: true,
      rbac: true,
      applications: true,
      sdkIngestion: true,
      monitoring: true,
      aiIntelligence: true,
      appUsers: true,
      revenue: true,
      incidents: true,
      notifications: true,
      audit: true,
      integrations: true,
      automations: true,
    },
  });
}
