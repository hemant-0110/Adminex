import type { Request, Response } from "express";

export function sendSuccess<T>(
  res: Response,
  req: Request,
  data: T,
  statusCode = 200,
  extraMeta?: Record<string, unknown>
): Response {
  return res.status(statusCode).json({
    success: true,
    data,
    meta: {
      requestId: req.requestId,
      timestamp: new Date().toISOString(),
      ...extraMeta,
    },
  });
}

export function sendError(
  res: Response,
  req: Request,
  statusCode: number,
  code: string,
  message: string,
  details?: unknown
): Response {
  return res.status(statusCode).json({
    success: false,
    error: {
      code,
      message,
      ...(details !== undefined ? { details } : {}),
    },
    meta: {
      requestId: req.requestId,
      timestamp: new Date().toISOString(),
    },
  });
}
