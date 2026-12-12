import type { NextFunction, Request, Response } from "express";
import { isDatabaseConnected } from "../config/database.js";
import { ServiceUnavailableError } from "../utils/AppError.js";

export function requireDatabaseMiddleware(
  _req: Request,
  _res: Response,
  next: NextFunction
): void {
  if (!isDatabaseConnected()) {
    next(
      new ServiceUnavailableError(
        "Database is not connected. Configure MONGODB_URI (or USE_IN_MEMORY_DB=true in development) to use persistence endpoints."
      )
    );
    return;
  }
  next();
}
