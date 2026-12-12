import { Router } from "express";
import * as authController from "../controllers/auth.controller.js";
import { requireAuth } from "../middleware/auth.js";
import { authRateLimiter, loginRateLimiter } from "../middleware/rateLimiter.js";
import { requireDatabaseMiddleware } from "../middleware/requireDatabase.js";
import { asyncHandler } from "../utils/asyncHandler.js";

const router = Router();

router.use(requireDatabaseMiddleware);

router.post("/register", authRateLimiter, asyncHandler(authController.register));
router.post("/login", loginRateLimiter, asyncHandler(authController.login));
router.post("/refresh", authRateLimiter, asyncHandler(authController.refresh));
router.post("/logout", asyncHandler(authController.logout));

router.post("/verify-email", authRateLimiter, asyncHandler(authController.verifyEmail));
router.post("/forgot-password", authRateLimiter, asyncHandler(authController.forgotPassword));
router.post("/reset-password", authRateLimiter, asyncHandler(authController.resetPassword));

router.get("/me", requireAuth, asyncHandler(authController.me));
router.patch("/profile", requireAuth, asyncHandler(authController.updateProfile));
router.post(
  "/resend-verification",
  requireAuth,
  authRateLimiter,
  asyncHandler(authController.resendVerification)
);

router.get("/sessions", requireAuth, asyncHandler(authController.listSessions));
router.delete("/sessions/:sessionId", requireAuth, asyncHandler(authController.revokeSession));
router.post("/logout-all", requireAuth, asyncHandler(authController.logoutAllSessions));

export default router;
