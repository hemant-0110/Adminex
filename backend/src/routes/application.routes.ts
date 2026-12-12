import { Router } from "express";
import * as applicationController from "../controllers/application.controller.js";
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
  requireWorkspacePermission("application:read"),
  asyncHandler(applicationController.listApplications)
);

router.post(
  "/",
  requireWorkspacePermission("application:create"),
  asyncHandler(applicationController.createApplication)
);

router.get(
  "/:applicationId",
  requireWorkspacePermission("application:read"),
  asyncHandler(applicationController.getApplication)
);

router.patch(
  "/:applicationId",
  requireWorkspacePermission("application:update"),
  asyncHandler(applicationController.updateApplication)
);

router.post(
  "/:applicationId/archive",
  requireWorkspacePermission("application:archive"),
  asyncHandler(applicationController.archiveApplication)
);

router.post(
  "/:applicationId/restore",
  requireWorkspacePermission("application:archive"),
  asyncHandler(applicationController.restoreApplication)
);

router.delete(
  "/:applicationId",
  requireWorkspacePermission("application:delete"),
  asyncHandler(applicationController.deleteApplication)
);

router.patch(
  "/:applicationId/environments/:environmentId",
  requireWorkspacePermission("application:update"),
  asyncHandler(applicationController.updateEnvironment)
);

router.post(
  "/:applicationId/environments/:environmentId/credentials",
  requireWorkspacePermission("credential:manage"),
  asyncHandler(applicationController.createCredential)
);

router.post(
  "/:applicationId/credentials/:credentialId/rotate",
  requireWorkspacePermission("credential:manage"),
  asyncHandler(applicationController.rotateCredential)
);

router.post(
  "/:applicationId/credentials/:credentialId/revoke",
  requireWorkspacePermission("credential:manage"),
  asyncHandler(applicationController.revokeCredential)
);

router.get(
  "/:applicationId/telemetry",
  requireWorkspacePermission("application:read"),
  asyncHandler(applicationController.getApplicationTelemetry)
);

router.patch(
  "/:applicationId/management",
  requireWorkspacePermission("credential:manage"),
  asyncHandler(applicationController.updateApplicationManagement)
);

export default router;
