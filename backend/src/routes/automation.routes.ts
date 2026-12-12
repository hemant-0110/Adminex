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
  requireWorkspacePermission("automation:read"),
  asyncHandler(integrationsController.listAutomations)
);
router.post(
  "/",
  requireWorkspacePermission("automation:manage"),
  asyncHandler(integrationsController.createAutomation)
);
router.patch(
  "/:ruleId",
  requireWorkspacePermission("automation:manage"),
  asyncHandler(integrationsController.updateAutomation)
);
router.delete(
  "/:ruleId",
  requireWorkspacePermission("automation:manage"),
  asyncHandler(integrationsController.deleteAutomation)
);
router.post(
  "/:ruleId/test",
  requireWorkspacePermission("automation:manage"),
  asyncHandler(integrationsController.testAutomation)
);

export default router;
