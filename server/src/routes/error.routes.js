import express from "express";
import { getErrors, getErrorById, resolveError, updateErrorStatus, toggleErrorMark } from "../controllers/error.controller.js";
import { protect } from "../middleware/auth.middleware.js";
import { requirePermission } from "../middleware/permission.middleware.js";

const router = express.Router();

router.get("/", protect, requirePermission("error_logs_view"), getErrors);
router.get("/:id", protect, requirePermission("error_logs_details"), getErrorById);
router.patch("/:id/status", protect, requirePermission("error_logs_manage"), updateErrorStatus);
router.patch("/:id/resolve", protect, requirePermission("error_logs_manage"), resolveError);
router.patch("/:id/mark", protect, requirePermission("error_logs_manage"), toggleErrorMark);

export default router;
