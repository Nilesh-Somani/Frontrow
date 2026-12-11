import mongoose from "mongoose";
import Notification from "../models/Notification.js";
import NewsletterSubscriber from "../models/NewsletterSubscriber.js";
import User from "../models/User.js";
import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import {
    registerSseClient,
    handleWebRtcSignal,
    removeUserFromWebRtcRooms,
    subscribeToNewsletter,
    unsubscribeFromNewsletter,
} from "../services/notification.service.js";

/**
 * GET /api/notifications
 * Get paginated notifications for current authenticated user
 */
export const getNotifications = async (req, res, next) => {
    try {
        let { page = 1, limit = 20, unreadOnly } = req.query;
        page = Math.max(1, Number(page));
        limit = Math.min(50, Math.max(1, Number(limit)));

        const query = { recipient: req.user._id };
        if (unreadOnly === "true") {
            query.isRead = false;
        }

        const notifications = await Notification.find(query)
            .sort({ createdAt: -1 })
            .skip((page - 1) * limit)
            .limit(limit)
            .populate("sender", "profile.firstName profile.lastName role");

        const total = await Notification.countDocuments(query);
        const unreadCount = await Notification.countDocuments({
            recipient: req.user._id,
            isRead: false,
        });

        const pageCount = Math.ceil(total / limit);

        return res.status(200).json(
            new ApiResponse(
                200,
                {
                    notifications,
                    unreadCount,
                    pagination: { total, page, pageCount, limit },
                },
                "Notifications retrieved successfully"
            )
        );
    } catch (error) {
        next(error);
    }
};

/**
 * GET /api/notifications/unread-count
 * Returns the unread notification count
 */
export const getUnreadCount = async (req, res, next) => {
    try {
        const count = await Notification.countDocuments({
            recipient: req.user._id,
            isRead: false,
        });

        return res.status(200).json(
            new ApiResponse(200, { unreadCount: count }, "Unread count retrieved successfully")
        );
    } catch (error) {
        next(error);
    }
};

/**
 * PATCH /api/notifications/:id/read
 * Mark a single notification as read (with IDOR protection)
 */
export const markAsRead = async (req, res, next) => {
    try {
        const notifId = String(req.params.id || "").trim();
        if (!notifId || !mongoose.Types.ObjectId.isValid(notifId)) {
            throw new ApiError(400, "Invalid notification ID");
        }

        const notification = await Notification.findOne({
            _id: notifId,
            recipient: req.user._id, // Enforce authorization
        });

        if (!notification) {
            throw new ApiError(404, "Notification not found or access denied");
        }

        notification.isRead = true;
        notification.readAt = new Date();
        await notification.save();

        const unreadCount = await Notification.countDocuments({
            recipient: req.user._id,
            isRead: false,
        });

        return res.status(200).json(
            new ApiResponse(200, { notification, unreadCount }, "Notification marked as read")
        );
    } catch (error) {
        next(error);
    }
};

/**
 * PATCH /api/notifications/read-all
 * Mark all notifications as read for current user
 */
export const markAllAsRead = async (req, res, next) => {
    try {
        await Notification.updateMany(
            { recipient: req.user._id, isRead: false },
            { $set: { isRead: true, readAt: new Date() } }
        );

        return res.status(200).json(
            new ApiResponse(200, { unreadCount: 0 }, "All notifications marked as read")
        );
    } catch (error) {
        next(error);
    }
};

/**
 * DELETE /api/notifications/:id
 * Delete a notification (with IDOR protection)
 */
export const deleteNotification = async (req, res, next) => {
    try {
        const notifId = String(req.params.id || "").trim();
        if (!notifId || !mongoose.Types.ObjectId.isValid(notifId)) {
            throw new ApiError(400, "Invalid notification ID");
        }

        const notification = await Notification.findOneAndDelete({
            _id: notifId,
            recipient: req.user._id,
        });

        if (!notification) {
            throw new ApiError(404, "Notification not found or access denied");
        }

        const unreadCount = await Notification.countDocuments({
            recipient: req.user._id,
            isRead: false,
        });

        return res.status(200).json(
            new ApiResponse(200, { unreadCount }, "Notification deleted successfully")
        );
    } catch (error) {
        next(error);
    }
};

/**
 * GET /api/notifications/stream
 * Real-time SSE stream for notifications & WebRTC signaling
 */
export const streamNotifications = (req, res) => {
    res.status(200);
    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Connection", "keep-alive");
    res.setHeader("X-Accel-Buffering", "no");
    req.socket?.setTimeout?.(0);
    res.flushHeaders?.();

    registerSseClient(req.user._id, res);

    // Keep-alive heartbeat every 25 seconds to prevent timeout
    const heartbeat = setInterval(() => {
        try {
            res.write(": heartbeat\n\n");
        } catch {
            clearInterval(heartbeat);
        }
    }, 25000);
    heartbeat.unref?.();

    const cleanup = () => {
        clearInterval(heartbeat);
        removeUserFromWebRtcRooms(req.user._id);
    };

    req.on("close", cleanup);
    res.on("close", cleanup);
};

/**
 * POST /api/notifications/signal (and /api/notifications/webrtc-signal)
 * WebRTC signaling endpoint (offers, answers, ICE candidates)
 */
export const webrtcSignal = (req, res, next) => {
    try {
        const body = req.body || {};
        const room = body.room || "global";
        const nestedSignal = body.signal && typeof body.signal === "object" ? body.signal : null;
        const type =
            body.type ||
            nestedSignal?.type ||
            (nestedSignal?.candidate ? "candidate" : body.signal ? "offer" : "");
        const targetPeerId = body.targetPeerId || nestedSignal?.targetPeerId || body.to;
        const signalData = body.signalData ?? nestedSignal?.signalData ?? body.signal;

        if (!type) {
            throw new ApiError(400, "Signal type is required");
        }

        const result = handleWebRtcSignal(req.user._id, {
            room,
            targetPeerId,
            type,
            signalData,
        });

        return res.status(200).json(new ApiResponse(200, result, "Signal processed"));
    } catch (error) {
        next(error);
    }
};

/**
 * POST /api/notifications/newsletter/subscribe
 * Public + Optional-Auth endpoint to subscribe an email address to Frontrow updates.
 * If the caller is authenticated and does not pass `email`, automatically uses their account email.
 */
export const subscribeNewsletter = async (req, res, next) => {
    try {
        let targetEmail = req.body?.email ? String(req.body.email).trim().toLowerCase() : "";
        const userId = req.user?._id || req.user?.id || null;

        if (!targetEmail && userId && mongoose.Types.ObjectId.isValid(userId)) {
            const userDoc = await User.findById(userId).select("email");
            if (userDoc?.email) {
                targetEmail = userDoc.email.trim().toLowerCase();
            }
        }

        if (!targetEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(targetEmail)) {
            throw new ApiError(400, "Please provide a valid email address to subscribe.");
        }

        const subscriber = await subscribeToNewsletter({
            email: targetEmail,
            userId,
            source: req.body?.source || "home_page",
            preferences: req.body?.preferences,
        });

        return res.status(200).json(
            new ApiResponse(
                200,
                {
                    email: subscriber.email,
                    status: subscriber.status,
                    isSubscribed: subscriber.status === "subscribed",
                    subscribedAt: subscriber.subscribedAt,
                },
                "Subscribed to Frontrow updates successfully"
            )
        );
    } catch (error) {
        next(error);
    }
};

/**
 * POST /api/notifications/newsletter/unsubscribe
 * Public + Optional-Auth endpoint to unsubscribe from Frontrow email updates.
 */
export const unsubscribeNewsletter = async (req, res, next) => {
    try {
        let targetEmail = req.body?.email ? String(req.body.email).trim().toLowerCase() : "";
        const token = req.body?.token ? String(req.body.token).trim() : "";
        const userId = req.user?._id || req.user?.id || null;

        if (!targetEmail && !token && userId && mongoose.Types.ObjectId.isValid(userId)) {
            const userDoc = await User.findById(userId).select("email");
            if (userDoc?.email) {
                targetEmail = userDoc.email.trim().toLowerCase();
            }
        }

        if (!targetEmail && !token) {
            throw new ApiError(400, "Email address or unsubscribe token is required.");
        }

        const subscriber = await unsubscribeFromNewsletter({
            email: targetEmail,
            token,
            userId,
        });

        return res.status(200).json(
            new ApiResponse(
                200,
                {
                    email: subscriber?.email || targetEmail,
                    status: "unsubscribed",
                    isSubscribed: false,
                },
                "Unsubscribed from Frontrow updates"
            )
        );
    } catch (error) {
        next(error);
    }
};

/**
 * GET /api/notifications/newsletter/status
 * Checks whether the current authenticated user (or queried email) is subscribed.
 */
export const getNewsletterStatus = async (req, res, next) => {
    try {
        const userId = req.user?._id || req.user?.id || null;
        let email = req.query?.email ? String(req.query.email).trim().toLowerCase() : "";
        let userDoc = null;

        if (userId && mongoose.Types.ObjectId.isValid(userId)) {
            userDoc = await User.findById(userId).select("email settings.notifications");
            if (!email && userDoc?.email) {
                email = userDoc.email.trim().toLowerCase();
            }
        }

        if (!email) {
            return res.status(200).json(
                new ApiResponse(200, { isSubscribed: false, email: "" }, "No email specified")
            );
        }

        const subscriber = await NewsletterSubscriber.findOne({ email }).lean();
        let isSubscribed = false;

        if (subscriber) {
            isSubscribed = subscriber.status === "subscribed";
        } else if (userDoc && userDoc.email?.toLowerCase() === email) {
            isSubscribed = Boolean(userDoc.settings?.notifications?.email?.marketing);
        }

        return res.status(200).json(
            new ApiResponse(
                200,
                {
                    email,
                    isSubscribed,
                    status: isSubscribed ? "subscribed" : "unsubscribed",
                },
                "Newsletter subscription status retrieved"
            )
        );
    } catch (error) {
        next(error);
    }
};
