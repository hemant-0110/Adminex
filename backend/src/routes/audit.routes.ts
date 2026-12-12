import { Router } from "express";
import * as securityController from "../controllers/security.controller.js";
import {
  requireWorkspaceMember,
  requireWorkspacePermission,
} from "../middleware/workspace.js";
import { asyncHandler } from "../utils/asyncHandler.js";

const router = Router({ mergeParams: true });

router.use(requireWorkspaceMember);

router.get("/", requireWorkspacePermission("security:read"), asyncHandler(securityController.listAuditLogs));
router.patch("/:auditId", requireWorkspacePermission("security:manage"), securityController.rejectAuditMutation);
router.delete("/:auditId", requireWorkspacePermission("security:manage"), securityController.rejectAuditMutation);

export default router;
