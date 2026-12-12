import { Router } from "express";
import * as revenueController from "../controllers/revenue.controller.js";
import { requireDatabaseMiddleware } from "../middleware/requireDatabase.js";
import { asyncHandler } from "../utils/asyncHandler.js";

const router = Router();

router.use(requireDatabaseMiddleware);

router.post(
  "/payments/:provider/:webhookEndpointId",
  asyncHandler(revenueController.receivePaymentWebhook)
);

export default router;
