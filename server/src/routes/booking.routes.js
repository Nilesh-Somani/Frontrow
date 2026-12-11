import express from "express";
import { protect } from "../middleware/auth.middleware.js";
import {
    requirePermission,
    requireAnyPermission,
} from "../middleware/permission.middleware.js";
import {
    getMyBookings,
    getOrganizerBookings,
    bulkUpdateOrganizerBookings,
    messageOrganizerAttendees,
    getAllBookings,
    getTicketPass,
    getOrganizerVerifyEvents,
    verifyTicketQr,
    downloadTicket,
    cancelBooking,
    backfillEventSnapshots,
} from "../controllers/booking.controller.js";

const router = express.Router();

router.get(
    "/my-bookings/status/:status",
    protect,
    requirePermission("bookings_view"),
    (req, res, next) => {
        req.query.status = req.params.status;
        return getMyBookings(req, res, next);
    }
);
router.get("/my-bookings", protect, requirePermission("bookings_view"), getMyBookings);
router.get("/organizer", protect, requireAnyPermission(["bookings_status", "bookings_manage"]), getOrganizerBookings);
router.patch("/organizer/bulk", protect, requireAnyPermission(["bookings_status", "bookings_manage"]), bulkUpdateOrganizerBookings);
router.post("/organizer/message", protect, requireAnyPermission(["bookings_status", "bookings_manage"]), messageOrganizerAttendees);
router.get("/organizer/verify-events", protect, requireAnyPermission(["bookings_status", "bookings_manage", "ticket_verify"]), getOrganizerVerifyEvents);
router.post("/verify-ticket", protect, requireAnyPermission(["bookings_status", "bookings_manage", "ticket_verify"]), verifyTicketQr);
router.get("/admin/all", protect, requirePermission("bookings_manage"), getAllBookings);
// Backfill historicalSnapshot for pre-existing bookings (idempotent)
router.post("/admin/backfill-snapshots", protect, requirePermission("bookings_manage"), backfillEventSnapshots);
router.get("/:id/pass", protect, requirePermission("bookings_view"), getTicketPass);
router.get("/:id/ticket", protect, requirePermission("bookings_view"), downloadTicket);
router.patch("/:id/cancel", protect, requirePermission("bookings_cancel"), cancelBooking);

export default router;
