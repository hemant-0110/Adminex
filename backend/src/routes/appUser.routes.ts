import { Router } from "express";
import * as appUserController from "../controllers/appUser.controller.js";
import { requireAuth } from "../middleware/auth.js";
import { requireDatabaseMiddleware } from "../middleware/requireDatabase.js";
import {
  requireWorkspaceMember,
  requireWorkspacePermission,
} from "../middleware/workspace.js";
import { asyncHandler } from "../utils/asyncHandler.js";

const router = Router({ mergeParams: true });

router.use(requireDatabaseMiddleware, requireAuth, requireWorkspaceMember);

router.get(
  "/",
  requireWorkspacePermission("app_user:read"),
  asyncHandler(appUserController.listAppUsers)
);

router.get(
  "/:appUserId",
  requireWorkspacePermission("app_user:read"),
  asyncHandler(appUserController.getAppUser)
);

router.post(
  "/:appUserId/suspend",
  requireWorkspacePermission("app_user:manage"),
  asyncHandler(appUserController.suspendAppUser)
);

router.post(
  "/:appUserId/reactivate",
  requireWorkspacePermission("app_user:manage"),
  asyncHandler(appUserController.reactivateAppUser)
);

router.post(
  "/:appUserId/revoke-sessions",
  requireWorkspacePermission("app_user:manage"),
  asyncHandler(appUserController.revokeAppUserSessions)
);

export default router;
