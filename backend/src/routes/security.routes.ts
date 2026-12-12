import { Router } from "express";
import * as securityController from "../controllers/security.controller.js";
import {
  requireWorkspaceMember,
  requireWorkspacePermission,
} from "../middleware/workspace.js";
import { asyncHandler } from "../utils/asyncHandler.js";

const router = Router({ mergeParams: true });

router.use(requireWorkspaceMember);

router.get(
  "/overview",
  requireWorkspacePermission("security:read"),
  asyncHandler(securityController.getSecurityOverview)
);

router.delete(
  "/sessions/:sessionId",
  requireWorkspacePermission("security:manage"),
  asyncHandler(securityController.revokeMemberSession)
);

export default router;
