import type { Request, Response } from "express";
import { z } from "zod";
import { hasWorkspacePermission, type WorkspaceRole } from "../config/rbac.js";
import * as applicationService from "../services/application.service.js";
import * as ingestionService from "../services/ingestion.service.js";
import { sendSuccess } from "../utils/apiResponse.js";

const appTypeEnum = z.enum([
  "web",
  "backend_api",
  "mobile_backend",
  "saas",
  "internal_tool",
  "other",
]);

const environmentEnum = z.enum(["development", "staging", "production"]);

const optionalUrlSchema = z
  .string()
  .trim()
  .url("Must be a valid URL (including https://)")
  .or(z.literal(""))
  .nullable()
  .optional()
  .transform((val) => (val === "" ? null : val));

const createApplicationSchema = z.object({
  name: z.string().trim().min(2, "Application name must be at least 2 characters").max(80),
  description: z.string().trim().max(500).optional(),
  logoUrl: optionalUrlSchema,
  appUrl: optionalUrlSchema,
  type: appTypeEnum.default("web"),
  techStack: z.array(z.string().trim().min(1).max(32)).max(15).optional(),
  version: z.string().trim().min(1).max(32).optional(),
  environments: z.array(environmentEnum).min(1).max(3).optional(),
});

const updateApplicationSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  description: z.string().trim().max(500).optional(),
  logoUrl: optionalUrlSchema,
  appUrl: optionalUrlSchema,
  type: appTypeEnum.optional(),
  techStack: z.array(z.string().trim().min(1).max(32)).max(15).optional(),
  version: z.string().trim().min(1).max(32).optional(),
  ownerId: z.string().trim().optional(),
});

const updateEnvironmentSchema = z.object({
  healthCheckUrl: optionalUrlSchema,
  healthCheckIntervalSec: z.coerce.number().int().min(15).max(3600).optional(),
  allowedOrigins: z.array(z.string().trim().min(1).max(200)).max(20).optional(),
});

const createCredentialSchema = z.object({
  label: z.string().trim().min(2).max(60).optional(),
});

const deleteApplicationSchema = z.object({
  confirmName: z.string().trim().min(1, "Confirmation name is required"),
});

const updateManagementSchema = z.object({
  managementWebhookUrl: optionalUrlSchema.transform((v) => v ?? null),
  rotateSecret: z.boolean().optional(),
});

function getParam(req: Request, key: string): string {
  const val = req.params[key];
  return Array.isArray(val) ? (val[0] ?? "") : (val ?? "");
}

export async function listApplications(req: Request, res: Response): Promise<void> {
  const status =
    req.query.status === "active" || req.query.status === "archived"
      ? req.query.status
      : undefined;
  const typeParse = appTypeEnum.safeParse(req.query.type);
  const search = typeof req.query.search === "string" ? req.query.search : undefined;

  const applications = await applicationService.listApplications(req.workspace!._id, {
    status,
    type: typeParse.success ? typeParse.data : undefined,
    search,
  });

  sendSuccess(res, req, { applications });
}

export async function createApplication(req: Request, res: Response): Promise<void> {
  const input = createApplicationSchema.parse(req.body);
  const result = await applicationService.createApplication(
    req.workspace!,
    req.auth!.userId,
    req.auth!.name,
    input
  );
  sendSuccess(res, req, result, 201);
}

export async function getApplication(req: Request, res: Response): Promise<void> {
  const role = req.workspaceMembership!.role as WorkspaceRole;
  const includeCredentialMetadata = hasWorkspacePermission(role, "credential:read");
  const detail = await applicationService.getApplicationDetail(
    req.workspace!._id,
    getParam(req, "applicationId"),
    includeCredentialMetadata
  );
  sendSuccess(res, req, detail);
}

export async function updateApplication(req: Request, res: Response): Promise<void> {
  const input = updateApplicationSchema.parse(req.body);
  const app = await applicationService.updateApplication(
    req.workspace!,
    getParam(req, "applicationId"),
    req.auth!.userId,
    req.auth!.name,
    input
  );
  sendSuccess(res, req, {
    application: {
      id: app._id.toString(),
      name: app.name,
      description: app.description,
      logoUrl: app.logoUrl,
      appUrl: app.appUrl,
      type: app.type,
      techStack: app.techStack,
      version: app.version,
      status: app.status,
      ownerId: app.ownerId.toString(),
    },
  });
}

export async function archiveApplication(req: Request, res: Response): Promise<void> {
  const app = await applicationService.archiveApplication(
    req.workspace!,
    getParam(req, "applicationId"),
    req.auth!.userId,
    req.auth!.name
  );
  sendSuccess(res, req, { status: app.status, archivedAt: app.archivedAt });
}

export async function restoreApplication(req: Request, res: Response): Promise<void> {
  const app = await applicationService.restoreApplication(
    req.workspace!,
    getParam(req, "applicationId"),
    req.auth!.userId,
    req.auth!.name
  );
  sendSuccess(res, req, { status: app.status, archivedAt: app.archivedAt });
}

export async function deleteApplication(req: Request, res: Response): Promise<void> {
  const { confirmName } = deleteApplicationSchema.parse(req.body);
  const detail = await applicationService.getApplicationDetail(
    req.workspace!._id,
    getParam(req, "applicationId"),
    false
  );
  if (detail.application.name !== confirmName) {
    res.status(400).json({
      success: false,
      error: {
        code: "CONFIRMATION_MISMATCH",
        message: "Confirmation text does not match the application name",
      },
      meta: {
        requestId: req.requestId,
        timestamp: new Date().toISOString(),
      },
    });
    return;
  }

  await applicationService.deleteApplication(
    req.workspace!,
    getParam(req, "applicationId"),
    req.auth!.userId,
    req.auth!.name
  );
  sendSuccess(res, req, { deleted: true });
}

export async function updateEnvironment(req: Request, res: Response): Promise<void> {
  const input = updateEnvironmentSchema.parse(req.body);
  const environment = await applicationService.updateEnvironmentConfig(
    req.workspace!._id,
    getParam(req, "applicationId"),
    getParam(req, "environmentId"),
    input
  );
  sendSuccess(res, req, { environment });
}

export async function createCredential(req: Request, res: Response): Promise<void> {
  const input = createCredentialSchema.parse(req.body ?? {});
  const result = await applicationService.createEnvironmentCredential(
    req.workspace!,
    getParam(req, "applicationId"),
    getParam(req, "environmentId"),
    req.auth!.userId,
    req.auth!.name,
    input.label
  );
  sendSuccess(res, req, result, 201);
}

export async function rotateCredential(req: Request, res: Response): Promise<void> {
  const result = await applicationService.rotateEnvironmentCredential(
    req.workspace!,
    getParam(req, "applicationId"),
    getParam(req, "credentialId"),
    req.auth!.userId,
    req.auth!.name
  );
  sendSuccess(res, req, result);
}

export async function revokeCredential(req: Request, res: Response): Promise<void> {
  const credential = await applicationService.revokeEnvironmentCredential(
    req.workspace!,
    getParam(req, "applicationId"),
    getParam(req, "credentialId"),
    req.auth!.userId,
    req.auth!.name
  );
  sendSuccess(res, req, { credential });
}

export async function getApplicationTelemetry(req: Request, res: Response): Promise<void> {
  const envParse = environmentEnum.safeParse(req.query.environment);
  const telemetry = await ingestionService.getApplicationTelemetry(
    req.workspace!._id,
    getParam(req, "applicationId"),
    envParse.success ? envParse.data : undefined
  );
  sendSuccess(res, req, telemetry);
}

export async function updateApplicationManagement(req: Request, res: Response): Promise<void> {
  const input = updateManagementSchema.parse(req.body);
  const config = await applicationService.updateApplicationManagementConfig(
    req.workspace!,
    getParam(req, "applicationId"),
    req.auth!.userId,
    req.auth!.name,
    input
  );
  sendSuccess(res, req, { managementIntegration: config });
}
