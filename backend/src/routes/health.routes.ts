import { Router } from "express";
import { getHealth, getPlatformMeta, getReadiness } from "../controllers/health.controller.js";

const router = Router();

router.get("/health", getHealth);
router.get("/health/ready", getReadiness);
router.get("/meta", getPlatformMeta);

export default router;
