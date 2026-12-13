import { Router } from "express";
import * as ingestController from "../controllers/ingest.controller.js";
import { enforceIngestPlanLimit } from "../middleware/planApiLimit.js";
import { ingestRateLimiter } from "../middleware/rateLimiter.js";
import { requireDatabaseMiddleware } from "../middleware/requireDatabase.js";
import { requireSdkAuth } from "../middleware/sdkAuth.js";
import { asyncHandler } from "../utils/asyncHandler.js";

const router = Router();

router.use(
  requireDatabaseMiddleware,
  ingestRateLimiter,
  requireSdkAuth,
  enforceIngestPlanLimit
);

router.get("/metadata", asyncHandler(ingestController.getApplicationMetadata));
router.get("/stats", asyncHandler(ingestController.getSdkStats));
router.post("/health", asyncHandler(ingestController.ingestHealth));
router.post("/events", asyncHandler(ingestController.ingestEvents));
router.post("/errors", asyncHandler(ingestController.ingestErrors));
router.post("/metrics", asyncHandler(ingestController.ingestMetrics));
router.post("/ai-usage", asyncHandler(ingestController.ingestAiUsage));
router.post("/users", asyncHandler(ingestController.ingestUsers));
router.post("/revenue", asyncHandler(ingestController.ingestRevenue));
router.post("/batch", asyncHandler(ingestController.ingestBatch));

export default router;
