import type { NextFunction, Request, Response } from "express";

function sanitizeValue(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeValue(item));
  }
  if (!value || typeof value !== "object") {
    return value;
  }

  const input = value as Record<string, unknown>;
  const output: Record<string, unknown> = {};

  for (const [key, val] of Object.entries(input)) {
    if (key.startsWith("$") || key === "__proto__" || key === "constructor" || key === "prototype") {
      continue;
    }
    output[key] = sanitizeValue(val);
  }
  return output;
}

/**
 * Strips MongoDB query operator keys (`$...`) and prototype pollution properties
 * from parsed JSON request bodies and query parameters.
 */
export function sanitizeInputMiddleware(req: Request, _res: Response, next: NextFunction): void {
  if (req.body && typeof req.body === "object") {
    req.body = sanitizeValue(req.body);
  }
  if (req.query && typeof req.query === "object") {
    const sanitizedQuery = sanitizeValue(req.query) as Record<string, unknown>;
    for (const key of Object.keys(req.query)) {
      if (!(key in sanitizedQuery)) {
        delete req.query[key];
      }
    }
  }
  next();
}
