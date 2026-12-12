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
  asyncHandler(incidentController.listIncidents)
);

router.post(
  "/",
  requireWorkspacePermission("incident:manage"),
  asyncHandler(incidentController.createIncident)
);

router.patch(
  "/:incidentId",
  requireWorkspacePermission("incident:manage"),
  asyncHandler(incidentController.updateIncident)
);

router.post(
  "/:incidentId/notes",
  requireWorkspacePermission("incident:manage"),
  asyncHandler(incidentController.addIncidentNote)
);

export default router;
