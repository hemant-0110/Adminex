import { Router } from "express";
import * as incidentController from "../controllers/incident.controller.js";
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
  requireWorkspacePermission("incident:read"),
  asyncHandler(incidentController.listNotifications)
);

router.post(
  "/read-all",
  requireWorkspacePermission("incident:read"),
  asyncHandler(incidentController.markAllNotificationsRead)
);

router.post(
  "/:notificationId/read",
  requireWorkspacePermission("incident:read"),
  asyncHandler(incidentController.markNotificationRead)
);

router.get(
  "/channels",
  requireWorkspacePermission("incident:read"),
  asyncHandler(incidentController.listChannels)
);

router.post(
  "/channels",
  requireWorkspacePermission("incident:manage"),
  asyncHandler(incidentController.createChannel)
);

router.delete(
  "/channels/:channelId",
  requireWorkspacePermission("incident:manage"),
  asyncHandler(incidentController.deleteChannel)
);

export default router;
