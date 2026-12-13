import dotenv from "dotenv";
import { z } from "zod";

dotenv.config();

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().min(1).max(65535).default(5000),
  CORS_ORIGIN: z.string().default("http://localhost:5173"),
  APP_BASE_URL: z.string().url().default("http://localhost:5173"),
  LOG_LEVEL: z.enum(["debug", "info", "warn", "error"]).default("info"),
  MONGODB_URI: z.string().optional().default(""),
  USE_IN_MEMORY_DB: z
    .enum(["true", "false"])
    .optional()
    .default("false")
    .transform((v) => v === "true"),
  JWT_ACCESS_SECRET: z.string().optional().default(""),
  JWT_REFRESH_SECRET: z.string().optional().default(""),
  INTEGRATION_ENCRYPTION_KEY: z.string().optional().default(""),
  JWT_ACCESS_EXPIRES_IN: z.string().default("15m"),
  JWT_REFRESH_EXPIRES_IN: z.string().default("7d"),
  COOKIE_DOMAIN: z.string().optional().default(""),
  COOKIE_SAME_SITE: z.enum(["lax", "strict", "none"]).optional().default("lax"),
  COOKIE_SECURE: z
    .enum(["true", "false"])
    .optional()
    .default("false")
    .transform((v) => v === "true"),
  RESEND_API_KEY: z.string().optional().default(""),
  EMAIL_FROM: z.string().default("Adminex <no-reply@adminex.local>"),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error("Invalid backend environment configuration:", parsed.error.flatten().fieldErrors);
  process.exit(1);
}

const data = parsed.data;
const isProduction = data.NODE_ENV === "production";

if (isProduction) {
  if (!data.MONGODB_URI) {
    console.error("MONGODB_URI is required in production");
    process.exit(1);
  }
  if (data.JWT_ACCESS_SECRET.length < 32 || data.JWT_REFRESH_SECRET.length < 32) {
    console.error("JWT_ACCESS_SECRET and JWT_REFRESH_SECRET must be at least 32 characters in production");
    process.exit(1);
  }
}

export const env = {
  ...data,
  isProduction,
  isTest: data.NODE_ENV === "test",
  jwtAccessSecret:
    data.JWT_ACCESS_SECRET || "adminex-dev-access-secret-do-not-use-in-production-32chars",
  jwtRefreshSecret:
    data.JWT_REFRESH_SECRET || "adminex-dev-refresh-secret-do-not-use-in-production-32chars",
  usingDevFallbackJwtSecrets: !data.JWT_ACCESS_SECRET || !data.JWT_REFRESH_SECRET,
  corsOrigins: data.CORS_ORIGIN.split(",")
    .map((origin) => origin.trim())
    .filter(Boolean),
};
