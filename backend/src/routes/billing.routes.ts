import { Router } from "express";
import * as billingController from "../controllers/billing.controller.js";
import {
  requireWorkspaceMember,
  requireWorkspacePermission,
} from "../middleware/workspace.js";
import { asyncHandler } from "../utils/asyncHandler.js";

const router = Router({ mergeParams: true });

router.use(requireWorkspaceMember);

router.get(
  "/",
  requireWorkspacePermission("billing:read"),
  asyncHandler(billingController.getBillingOverview)
);
router.post(
  "/plan",
  requireWorkspacePermission("billing:manage"),
  asyncHandler(billingController.changePlan)
);
router.post(
  "/cancel",
  requireWorkspacePermission("billing:manage"),
  asyncHandler(billingController.cancelSubscription)
);

export default router;
