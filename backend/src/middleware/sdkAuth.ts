import type { NextFunction, Request, Response } from "express";
import { Application, type ApplicationDocument } from "../models/Application.js";
import {
  ApplicationCredential,
  type ApplicationCredentialDocument,
} from "../models/ApplicationCredential.js";
import {
  ApplicationEnvironment,
  type ApplicationEnvironmentDocument,
} from "../models/ApplicationEnvironment.js";
import { ForbiddenError, UnauthorizedError } from "../utils/AppError.js";
import { hashToken } from "../utils/crypto.js";

export interface SdkAuthContext {
  workspaceId: ApplicationDocument["workspaceId"];
  application: ApplicationDocument;
  environment: ApplicationEnvironmentDocument;
  credential: ApplicationCredentialDocument;
}

declare global {
  namespace Express {
    interface Request {
      sdkContext?: SdkAuthContext;
    }
  }
}

function extractApiKey(req: Request): string | null {
  const headerKey = req.header("x-adminex-api-key");
  if (headerKey && headerKey.trim().length > 0) {
    return headerKey.trim();
  }
  const authHeader = req.header("authorization");
  if (authHeader && authHeader.startsWith("Bearer ")) {
    return authHeader.slice(7).trim();
  }
  return null;
}

export async function requireSdkAuth(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const rawKey = extractApiKey(req);
    if (!rawKey) {
      throw new UnauthorizedError("Application API key is required");
    }

    const secretHash = hashToken(rawKey);
    const credential = await ApplicationCredential.findOne({ secretHash }).select("+secretHash");
    if (!credential) {
      throw new UnauthorizedError("Invalid application API key");
    }
    if (credential.status !== "active") {
      throw new UnauthorizedError("This application API key has been revoked");
    }

    const [application, environment] = await Promise.all([
      Application.findById(credential.applicationId),
      ApplicationEnvironment.findById(credential.environmentId),
    ]);

    if (!application || !environment) {
      throw new UnauthorizedError("Application or environment for this key no longer exists");
    }

    if (application.status !== "active") {
      throw new ForbiddenError("Target application is archived");
    }

    const requestedAppId = req.header("x-adminex-app-id")?.trim();
    if (requestedAppId && requestedAppId !== application.publicAppId) {
      throw new ForbiddenError("API key does not belong to the specified application ID");
    }

    const requestedEnv = req.header("x-adminex-environment")?.trim().toLowerCase();
    if (requestedEnv && requestedEnv !== environment.name) {
      throw new ForbiddenError(
        `API key is scoped to '${environment.name}', not '${requestedEnv}'`
      );
    }

    req.sdkContext = {
      workspaceId: application.workspaceId,
      application,
      environment,
      credential,
    };

    next();
  } catch (error) {
    next(error);
  }
}
