import express from "express";
import { getAnalytics } from "../controllers/analytics.controller.js";
import { protect } from "../middleware/auth.middleware.js";
import { reportsRateLimiter } from "../middleware/securityGateway.middleware.js";

const router = express.Router();

router.get("/", protect, reportsRateLimiter, getAnalytics);

export default router;