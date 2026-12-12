import { Router } from "express";
import * as aiController from "../controllers/ai.controller.js";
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
  "/analytics",
  requireWorkspacePermission("ai:read"),
  asyncHandler(aiController.getAiAnalytics)
);

router.post(
  "/budgets",
  requireWorkspacePermission("ai:manage"),
  asyncHandler(aiController.createBudget)
);

router.delete(
  "/budgets/:budgetId",
  requireWorkspacePermission("ai:manage"),
  asyncHandler(aiController.deleteBudget)
);

router.post(
  "/assistant",
  requireWorkspacePermission("ai:read"),
  asyncHandler(aiController.askAssistant)
);

export default router;
