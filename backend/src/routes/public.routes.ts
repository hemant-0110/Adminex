import { Router } from "express";
import * as billingController from "../controllers/billing.controller.js";
import { authRateLimiter } from "../middleware/rateLimiter.js";
import { asyncHandler } from "../utils/asyncHandler.js";

const router = Router();

router.get("/plans", asyncHandler(billingController.getPublicPlans));
router.post("/contact", authRateLimiter, asyncHandler(billingController.submitContactInquiry));

export default router;
