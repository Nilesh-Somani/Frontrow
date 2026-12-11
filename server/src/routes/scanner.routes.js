import express from "express";
import { protect } from "../middleware/auth.middleware.js";
import { requireAnyPermission } from "../middleware/permission.middleware.js";
import {
    listOrganizerScanners,
    createOrganizerScanners,
    updateOrganizerScanner,
    deleteOrganizerScanner,
} from "../controllers/scanner.controller.js";

const router = express.Router();

router.get(
    "/",
    protect,
    requireAnyPermission(["bookings_status", "bookings_manage"]),
    listOrganizerScanners
);

router.post(
    "/",
    protect,
    requireAnyPermission(["bookings_status", "bookings_manage"]),
    createOrganizerScanners
);

router.patch(
    "/:id",
    protect,
    requireAnyPermission(["bookings_status", "bookings_manage"]),
    updateOrganizerScanner
);

router.delete(
    "/:id",
    protect,
    requireAnyPermission(["bookings_status", "bookings_manage"]),
    deleteOrganizerScanner
);

export default router;
