import { Router } from "express";
import * as monitoringController from "../controllers/monitoring.controller.js";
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
  requireWorkspacePermission("monitoring:read"),
  asyncHandler(monitoringController.getMonitoringOverview)
);

router.patch(
  "/errors/:errorId",
  requireWorkspacePermission("monitoring:manage"),
  asyncHandler(monitoringController.updateErrorStatus)
);

router.post(
  "/alerts",
  requireWorkspacePermission("monitoring:manage"),
  asyncHandler(monitoringController.createAlertRule)
);

router.patch(
  "/alerts/:ruleId",
  requireWorkspacePermission("monitoring:manage"),
  asyncHandler(monitoringController.toggleAlertRule)
);

router.delete(
  "/alerts/:ruleId",
  requireWorkspacePermission("monitoring:manage"),
  asyncHandler(monitoringController.deleteAlertRule)
);

router.post(
  "/probes/:environmentId/run",
  requireWorkspacePermission("monitoring:manage"),
  asyncHandler(monitoringController.triggerHealthProbe)
);

export default router;
