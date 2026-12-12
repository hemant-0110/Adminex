import type { NextFunction, Request, Response } from "express";
import { ZodError } from "zod";
import { env } from "../config/env.js";
import { logger } from "../config/logger.js";
import { AppError, NotFoundError } from "../utils/AppError.js";
import { sendError } from "../utils/apiResponse.js";

export function notFoundHandler(req: Request, _res: Response, next: NextFunction): void {
  next(new NotFoundError(`Route ${req.method} ${req.originalUrl} not found`));
}

export function globalErrorHandler(
  err: unknown,
  req: Request,
  res: Response,
  _next: NextFunction
): void {
  if (err instanceof ZodError) {
    sendError(res, req, 400, "VALIDATION_ERROR", "Request validation failed", err.flatten().fieldErrors);
    return;
  }

  if (err instanceof SyntaxError && "status" in err && (err as { status?: number }).status === 400) {
    sendError(res, req, 400, "INVALID_JSON", "Malformed JSON request payload");
    return;
  }

  if (err instanceof AppError) {
    if (!err.isOperational) {
      logger.error("Non-operational AppError", {
        requestId: req.requestId,
        code: err.code,
        message: err.message,
      });
    }
    sendError(res, req, err.statusCode, err.code, err.message, err.details);
    return;
  }

  const message = err instanceof Error ? err.message : "An unexpected error occurred";
  const stack = err instanceof Error ? err.stack : undefined;

  logger.error("Unhandled exception", {
    requestId: req.requestId,
    message,
    ...(stack && !env.isProduction ? { stack } : {}),
  });

  sendError(
    res,
    req,
    500,
    "INTERNAL_SERVER_ERROR",
    env.isProduction ? "Internal server error" : message
  );
}
