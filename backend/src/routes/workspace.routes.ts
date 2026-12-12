import { Router } from "express";
import * as workspaceController from "../controllers/workspace.controller.js";
import aiRoutes from "./ai.routes.js";
import appUserRoutes from "./appUser.routes.js";
import applicationRoutes from "./application.routes.js";
import auditRoutes from "./audit.routes.js";
import automationRoutes from "./automation.routes.js";
import billingRoutes from "./billing.routes.js";
import incidentRoutes from "./incident.routes.js";
import integrationRoutes from "./integration.routes.js";
import monitoringRoutes from "./monitoring.routes.js";
import notificationRoutes from "./notification.routes.js";
import revenueRoutes from "./revenue.routes.js";
import securityRoutes from "./security.routes.js";
import { requireAuth } from "../middleware/auth.js";
import { requireDatabaseMiddleware } from "../middleware/requireDatabase.js";
import {
  requireWorkspaceMember,
  requireWorkspacePermission,
} from "../middleware/workspace.js";
import { asyncHandler } from "../utils/asyncHandler.js";

const router = Router();

router.use(requireDatabaseMiddleware, requireAuth);

router.get("/", asyncHandler(workspaceController.listWorkspaces));
router.post("/", asyncHandler(workspaceController.createWorkspace));
router.post("/invitations/accept", asyncHandler(workspaceController.acceptInvitation));

router.get(
  "/:workspaceId",
  requireWorkspaceMember,
  requireWorkspacePermission("workspace:read"),
  asyncHandler(workspaceController.getWorkspace)
);

router.patch(
  "/:workspaceId",
  requireWorkspaceMember,
  requireWorkspacePermission("workspace:update"),
  asyncHandler(workspaceController.updateWorkspace)
);

router.delete(
  "/:workspaceId",
  requireWorkspaceMember,
  requireWorkspacePermission("workspace:delete"),
  asyncHandler(workspaceController.deleteWorkspace)
);

router.get(
  "/:workspaceId/overview",
  requireWorkspaceMember,
  requireWorkspacePermission("overview:read"),
  asyncHandler(workspaceController.getOverview)
);

router.get(
  "/:workspaceId/members",
  requireWorkspaceMember,
  requireWorkspacePermission("member:read"),
  asyncHandler(workspaceController.listMembers)
);

router.patch(
  "/:workspaceId/members/:memberId",
  requireWorkspaceMember,
  requireWorkspacePermission("member:update_role"),
  asyncHandler(workspaceController.updateMemberRole)
);

router.delete(
  "/:workspaceId/members/:memberId",
  requireWorkspaceMember,
  requireWorkspacePermission("member:remove"),
  asyncHandler(workspaceController.removeMember)
);

router.get(
  "/:workspaceId/invitations",
  requireWorkspaceMember,
  requireWorkspacePermission("member:invite"),
  asyncHandler(workspaceController.listInvitations)
);

router.post(
  "/:workspaceId/invitations",
  requireWorkspaceMember,
  requireWorkspacePermission("member:invite"),
  asyncHandler(workspaceController.createInvitation)
);

router.delete(
  "/:workspaceId/invitations/:invitationId",
  requireWorkspaceMember,
  requireWorkspacePermission("member:invite"),
  asyncHandler(workspaceController.revokeInvitation)
);

router.use("/:workspaceId/applications", applicationRoutes);
router.use("/:workspaceId/monitoring", monitoringRoutes);
router.use("/:workspaceId/ai", aiRoutes);
router.use("/:workspaceId/app-users", appUserRoutes);
router.use("/:workspaceId/revenue", revenueRoutes);
router.use("/:workspaceId/incidents", incidentRoutes);
router.use("/:workspaceId/notifications", notificationRoutes);
router.use("/:workspaceId/audit", auditRoutes);
router.use("/:workspaceId/security", securityRoutes);
router.use("/:workspaceId/integrations", integrationRoutes);
router.use("/:workspaceId/automations", automationRoutes);
router.use("/:workspaceId/billing", billingRoutes);

export default router;
