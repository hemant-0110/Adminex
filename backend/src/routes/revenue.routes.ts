import { Router } from "express";
import * as revenueController from "../controllers/revenue.controller.js";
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
  requireWorkspacePermission("revenue:read"),
  asyncHandler(revenueController.getRevenueDashboard)
);

router.post(
  "/integrations",
  requireWorkspacePermission("revenue:manage"),
  asyncHandler(revenueController.createPaymentIntegration)
);

router.delete(
  "/integrations/:integrationId",
  requireWorkspacePermission("revenue:manage"),
  asyncHandler(revenueController.deletePaymentIntegration)
);

export default router;
