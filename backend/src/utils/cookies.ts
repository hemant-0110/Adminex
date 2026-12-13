import type { CookieOptions, Response } from "express";
import { env } from "../config/env.js";
import { parseDurationToMs } from "./crypto.js";

export const ACCESS_TOKEN_COOKIE = "adminex_access_token";
export const REFRESH_TOKEN_COOKIE = "adminex_refresh_token";

function baseCookieOptions(): CookieOptions {
  const secure = env.isProduction || env.COOKIE_SECURE || env.COOKIE_SAME_SITE === "none";
  return {
    httpOnly: true,
    sameSite: env.COOKIE_SAME_SITE,
    secure,
    path: "/",
    ...(env.COOKIE_DOMAIN ? { domain: env.COOKIE_DOMAIN } : {}),
  };
}

export function setAuthCookies(
  res: Response,
  accessToken: string,
  refreshToken: string
): void {
  const accessMaxAge = parseDurationToMs(env.JWT_ACCESS_EXPIRES_IN, 15 * 60 * 1000);
  const refreshMaxAge = parseDurationToMs(env.JWT_REFRESH_EXPIRES_IN, 7 * 24 * 60 * 60 * 1000);

  res.cookie(ACCESS_TOKEN_COOKIE, accessToken, {
    ...baseCookieOptions(),
    maxAge: accessMaxAge,
  });

  res.cookie(REFRESH_TOKEN_COOKIE, refreshToken, {
    ...baseCookieOptions(),
    maxAge: refreshMaxAge,
  });
}

export function clearAuthCookies(res: Response): void {
  res.clearCookie(ACCESS_TOKEN_COOKIE, baseCookieOptions());
  res.clearCookie(REFRESH_TOKEN_COOKIE, baseCookieOptions());
}
