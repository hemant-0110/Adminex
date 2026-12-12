import { Router } from "express";
import * as integrationsController from "../controllers/integrations.controller.js";
import {
  requireWorkspaceMember,
  requireWorkspacePermission,
} from "../middleware/workspace.js";
import { asyncHandler } from "../utils/asyncHandler.js";

const router = Router({ mergeParams: true });

router.use(requireWorkspaceMember);

router.get(
  "/",
  requireWorkspacePermission("integration:read"),
  asyncHandler(integrationsController.listIntegrations)
);
router.post(
  "/",
  requireWorkspacePermission("integration:manage"),
  asyncHandler(integrationsController.connectIntegration)
);
router.post(
  "/:integrationId/test",
  requireWorkspacePermission("integration:manage"),
  asyncHandler(integrationsController.testIntegration)
);
router.delete(
  "/:integrationId",
  requireWorkspacePermission("integration:manage"),
  asyncHandler(integrationsController.disconnectIntegration)
);

export default router;
