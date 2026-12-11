import express from "express";
import {
    createEvent,
    createEventEdition,
    getApprovedEvents,
    getBaseEventFilters,
    getDependentEventFilters,
    getFeaturedEvents,
    getUpcomingEvents,
    getPlatformStats,
    getEventTags,
    getEventById,
    getMyEvents,
    updateEvent,
    deleteEvent,
    getReviewEligibility,
    addEventReview,
    moderateEventReview,
    inviteEventUsers,
} from "../controllers/event.controller.js";
import {
    getWaitlistStatus,
    joinWaitlist,
    leaveWaitlist,
    getEventWaitlist,
} from "../controllers/waitlist.controller.js";

import { protect } from "../middleware/auth.middleware.js";
import { optionalAuth } from "../middleware/optionalAuth.middleware.js";
import {
    requirePermission,
    requireAnyPermission,
} from "../middleware/permission.middleware.js";
import { validateEventCreate } from "../middleware/validation.middleware.js";
import { asyncHandler } from "../utils/asyncHandler.js";

const router = express.Router();

/**
 * =========================================================
 * PUBLIC ROUTES
 * =========================================================
 */

/**
 * Middleware to parse semantic path-based filters into req.query:
 * /filter/search/:search/category/:category/tag/:tag/date/from/:dateFrom/to/:dateTo/sortBy/:sortBy/page/:page
 */
export function parseSemanticEventFilters(req, res, next) {
    // Prefer raw path from req.url so %2F inside encoded values is not split as a path separator
    const rawFilterMatch = typeof req.url === "string" ? req.url.match(/^\/filter\/([^?#]*)/) : null;
    const rawSegmentString = rawFilterMatch ? rawFilterMatch[1] : req.params[0];

    if (rawSegmentString) {
        const segments = rawSegmentString.split("/").filter(Boolean);
        for (let i = 0; i < segments.length; i++) {
            const key = segments[i];
            if (key === "date") {
                if (i + 1 < segments.length && segments[i + 1] === "from") {
                    i += 2;
                    if (i < segments.length) req.query.dateFrom = decodeURIComponent(segments[i]);
                    if (i + 1 < segments.length && segments[i + 1] === "to") {
                        i += 2;
                        if (i < segments.length) req.query.dateTo = decodeURIComponent(segments[i]);
                    }
                } else if (i + 1 < segments.length && segments[i + 1] === "to") {
                    i += 2;
                    if (i < segments.length) req.query.dateTo = decodeURIComponent(segments[i]);
                } else if (i + 1 < segments.length) {
                    req.query.dateFrom = decodeURIComponent(segments[++i]);
                    if (i + 1 < segments.length && segments[i + 1] === "to") {
                        i += 2;
                        if (i < segments.length) req.query.dateTo = decodeURIComponent(segments[i]);
                    }
                }
            } else if (key === "sort" || key === "sortBy") {
                if (i + 1 < segments.length) req.query.sortBy = decodeURIComponent(segments[++i]);
            } else if (i + 1 < segments.length) {
                req.query[key] = decodeURIComponent(segments[++i]);
            }
        }
        if (req.query.order && !req.query.sortBy) {
            req.query.sortBy = "date";
        }
    }
    next();
}

router.get("/filter/*", optionalAuth, parseSemanticEventFilters, getApprovedEvents);
router.get("/", optionalAuth, getApprovedEvents);
router.get("/featured", getFeaturedEvents);
router.get("/upcoming", getUpcomingEvents);
router.get("/stats", getPlatformStats);
router.get("/tags", getEventTags);
router.get("/filters/base", getBaseEventFilters);
router.get("/filters/dependent", getDependentEventFilters);

/**
 * Get events created by logged-in organizer
 * Includes pending / approved / rejected
 */
router.get(
    "/my/events",
    protect,
    requireAnyPermission(["events_create", "events_edit", "events_delete", "events_manage"]),
    getMyEvents
);

/**
 * Get single event details
 * Public → approved & public events
 * Private/Pending → organizer, invited guest, or authorized admin (handled in controller)
 */
router.get("/:id/reviews/eligibility", optionalAuth, getReviewEligibility);
router.post("/:id/reviews", protect, addEventReview);
router.patch(
    "/:id/reviews/:reviewId/takedown",
    protect,
    requireAnyPermission(["events_manage", "events_approve"]),
    moderateEventReview
);
router.post("/:id/invite", protect, inviteEventUsers);
router.post("/:id/editions", protect, requirePermission("events_create"), createEventEdition);
router.get("/:id/waitlist/status", optionalAuth, getWaitlistStatus);
router.get("/:id/waitlist", protect, requireAnyPermission(["events_edit", "bookings_status", "bookings_manage"]), getEventWaitlist);
router.post("/:id/waitlist", protect, requirePermission("bookings_create"), joinWaitlist);
router.delete("/:id/waitlist", protect, leaveWaitlist);
router.get("/:id", optionalAuth, getEventById);

/**
 * =========================================================
 * EVENT CREATION / MODIFICATION ROUTES
 * =========================================================
 */

/**
 * Create new event
 */
router.post(
    "/",
    protect,
    requirePermission("events_create"),
    asyncHandler(validateEventCreate),
    createEvent
);

/**
 * Update event (only if not approved)
 */
router.put(
    "/:id",
    protect,
    requirePermission("events_edit"),
    updateEvent
);

/**
 * Soft delete event
 */
router.delete(
    "/:id",
    protect,
    requirePermission("events_delete"),
    deleteEvent
);

export default router;