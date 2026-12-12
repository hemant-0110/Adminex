import crypto from "node:crypto";
import type { NextFunction, Request, Response } from "express";
import { runWithRequestContext } from "../utils/requestContext.js";

declare global {
  namespace Express {
    interface Request {
      requestId: string;
    }
  }
}

export function requestIdMiddleware(req: Request, res: Response, next: NextFunction): void {
  const incomingId = req.header("x-request-id");
  const requestId =
    incomingId && /^[a-zA-Z0-9_-]{8,64}$/.test(incomingId) ? incomingId : crypto.randomUUID();

  req.requestId = requestId;
  res.setHeader("X-Request-Id", requestId);

  const ipAddress = (req.ip ?? req.socket.remoteAddress ?? "unknown").slice(0, 64);
  const userAgent = (req.header("user-agent") ?? "Unknown client").slice(0, 300);

  runWithRequestContext({ requestId, ipAddress, userAgent }, () => {
    next();
  });
}
