import type { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import { env } from "../config/env.js";
import { Session } from "../models/Session.js";
import { User, type UserStatus } from "../models/User.js";
import { ForbiddenError, UnauthorizedError } from "../utils/AppError.js";
import { ACCESS_TOKEN_COOKIE } from "../utils/cookies.js";

export interface AuthTokenPayload {
  sub: string;
  sid: string;
  email: string;
  type: "access";
}

export interface AuthenticatedContext {
  userId: string;
  sessionId: string;
  email: string;
  name: string;
  status: UserStatus;
}

declare global {
  namespace Express {
    interface Request {
      auth?: AuthenticatedContext;
    }
  }
}

function extractAccessToken(req: Request): string | null {
  const cookieToken = req.cookies?.[ACCESS_TOKEN_COOKIE];
  if (typeof cookieToken === "string" && cookieToken.length > 0) {
    return cookieToken;
  }

  const authHeader = req.header("authorization");
  if (authHeader && authHeader.startsWith("Bearer ")) {
    return authHeader.slice(7).trim();
  }

  return null;
}

export async function requireAuth(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const token = extractAccessToken(req);
    if (!token) {
      throw new UnauthorizedError("Authentication required");
    }

    let payload: AuthTokenPayload;
    try {
      payload = jwt.verify(token, env.jwtAccessSecret) as AuthTokenPayload;
    } catch {
      throw new UnauthorizedError("Invalid or expired session token");
    }

    if (payload.type !== "access" || !payload.sub || !payload.sid) {
      throw new UnauthorizedError("Malformed authentication token");
    }

    const [user, session] = await Promise.all([
      User.findById(payload.sub).select("name email status"),
      Session.findOne({
        _id: payload.sid,
        userId: payload.sub,
        revokedAt: null,
        expiresAt: { $gt: new Date() },
      }).select("_id"),
    ]);

    if (!user) {
      throw new UnauthorizedError("User account no longer exists");
    }
    if (user.status === "suspended") {
      throw new ForbiddenError("Your account has been suspended");
    }
    if (!session) {
      throw new UnauthorizedError("Session has been revoked or expired");
    }

    req.auth = {
      userId: user._id.toString(),
      sessionId: session._id.toString(),
      email: user.email,
      name: user.name,
      status: user.status,
    };

    next();
  } catch (error) {
    next(error);
  }
}
