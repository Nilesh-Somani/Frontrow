import express from "express";
import {
    getNotifications,
    getUnreadCount,
    markAsRead,
    markAllAsRead,
    deleteNotification,
    streamNotifications,
    webrtcSignal,
    subscribeNewsletter,
    unsubscribeNewsletter,
    getNewsletterStatus,
} from "../controllers/notification.controller.js";
import { protect } from "../middleware/auth.middleware.js";
import { optionalAuth } from "../middleware/optionalAuth.middleware.js";
import { requirePermission } from "../middleware/permission.middleware.js";

const router = express.Router();

// Public / Optional-Auth Newsletter routes (supports both Guest and Signed-In Users)
router.get("/newsletter/status", optionalAuth, getNewsletterStatus);
router.post("/newsletter/subscribe", optionalAuth, subscribeNewsletter);
router.post("/newsletter/unsubscribe", optionalAuth, unsubscribeNewsletter);

// Protected in-app notification routes
router.use(protect);

router.get("/", requirePermission("notifications_view"), getNotifications);
router.get("/unread-count", requirePermission("notifications_view"), getUnreadCount);
router.get("/stream", requirePermission("notifications_view"), streamNotifications);
router.patch("/read-all", requirePermission("notifications_manage"), markAllAsRead);
router.patch("/:id/read", requirePermission("notifications_manage"), markAsRead);
router.delete("/:id", requirePermission("notifications_manage"), deleteNotification);
router.post("/signal", requirePermission("notifications_manage"), webrtcSignal);
router.post("/webrtc-signal", requirePermission("notifications_manage"), webrtcSignal);

export default router;
