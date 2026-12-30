import jwt from "jsonwebtoken";
import Notification from "../models/Notification.js";
import NewsletterSubscriber from "../models/NewsletterSubscriber.js";
import User from "../models/User.js";
import Event from "../models/Event.js";
import Booking from "../models/Booking.js";
import ScannerAccess from "../models/ScannerAccess.js";
import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { AUTH_COOKIE_NAME, parseCookies } from "../utils/cookies.js";
import { isStrictObjectId } from "../utils/objectId.js";
import {
    registerSseClient,
    handleWebRtcSignal,
    removeUserFromWebRtcRooms,
    issueSseTicket,
    consumeSseTicket,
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
        if (!notifId || !isStrictObjectId(notifId)) {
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
        if (!notifId || !isStrictObjectId(notifId)) {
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
 * POST /api/notifications/stream-ticket
 * Issues a short-lived (60s), single-use opaque ticket for EventSource SSE auth.
 */
export const createStreamTicket = (req, res, next) => {
    try {
        if (!req.user?._id) {
            throw new ApiError(401, "Not authorized");
        }
        const ticketPayload = issueSseTicket({
            userId: req.user._id,
            sessionId: req.sessionId || null,
            role: req.user.role || "user",
        });
        return res.status(200).json(
            new ApiResponse(200, ticketPayload, "Stream ticket issued successfully")
        );
    } catch (error) {
        next(error);
    }
};

async function loadStreamPrincipal({ userId, sessionId, role }) {
    if (role === "scanner") {
        const scanner = await ScannerAccess.findById(userId).lean();
        if (!scanner || !scanner.isActive || scanner.revokedAt) {
            return { error: { status: 401, message: "Scanner access has been revoked or disabled" } };
        }
        if (scanner.scope === "temporary" && scanner.expiresAt && new Date(scanner.expiresAt) <= new Date()) {
            return { error: { status: 401, message: "Temporary scanner access has expired" } };
        }
        const parentOrganizer = await User.findById(scanner.organizer)
            .select("security.accountDeleted")
            .lean();
        if (!parentOrganizer || parentOrganizer.security?.accountDeleted) {
            return { error: { status: 403, message: "Organizer account is unavailable" } };
        }
        return {
            user: {
                _id: scanner._id,
                id: String(scanner._id),
                userId: scanner.accessCode,
                role: "scanner",
                accountType: "scanner",
                isScannerAccount: true,
                organizerId: scanner.organizer,
                scope: scanner.scope,
                allowedEventId: scanner.event ? String(scanner.event) : null,
                permissions: { ticket_verify: true },
            },
            sessionId,
        };
    }

    const user = await User.findById(userId).select("-password");
    if (!user) {
        return { error: { status: 401, message: "User not found" } };
    }
    if (user.security?.accountDeleted) {
        return {
            error: {
                status: 403,
                message: "Your account has been suspended. Please contact support.",
                code: "ACCOUNT_SUSPENDED",
            },
        };
    }
    if (sessionId && user.sessions?.length > 0) {
        const currentSession = user.sessions.find((s) => s.sessionId === sessionId);
        if (!currentSession || currentSession.isRevoked) {
            return { error: { status: 401, message: "Session expired or revoked" } };
        }
        if (currentSession.expiresAt && new Date(currentSession.expiresAt) < new Date()) {
            return { error: { status: 401, message: "Session expired or revoked" } };
        }
    }
    return { user, sessionId };
}

/**
 * Authenticates SSE stream connections via either single-use `?ticket=` or valid `eh_auth_token` cookie.
 * Explicitly rejects raw `?token=<jwt>` query strings with 401.
 */
export const authenticateStream = async (req, res, next) => {
    try {
        if (typeof req.query?.token === "string" && req.query.token.trim()) {
            return res.status(401).json({ message: "Query JWT tokens are not permitted; use a stream ticket or cookie" });
        }

        const rawTicket = typeof req.query?.ticket === "string" ? req.query.ticket.trim() : "";
        let principalRef = null;

        if (rawTicket) {
            const consumed = consumeSseTicket(rawTicket);
            if (!consumed) {
                return res.status(401).json({ message: "Invalid or expired stream ticket" });
            }
            principalRef = {
                userId: consumed.userId,
                sessionId: consumed.sessionId,
                role: consumed.role,
            };
        } else {
            const cookies = parseCookies(req);
            const cookieToken = cookies[AUTH_COOKIE_NAME] || cookies.authToken || null;
            if (!cookieToken) {
                return res.status(401).json({ message: "Not authorized" });
            }
            let decoded;
            try {
                decoded = jwt.verify(cookieToken, process.env.JWT_SECRET, { algorithms: ["HS256"] });
            } catch {
                return res.status(401).json({ message: "Invalid token" });
            }
            principalRef = {
                userId: decoded.id,
                sessionId: decoded.sessionId || null,
                role: decoded.accountType === "scanner" || decoded.role === "scanner" ? "scanner" : decoded.role,
            };
        }

        const resolved = await loadStreamPrincipal(principalRef);
        if (resolved.error) {
            return res.status(resolved.error.status).json({
                message: resolved.error.message,
                ...(resolved.error.code ? { code: resolved.error.code } : {}),
            });
        }

        req.user = resolved.user;
        req.sessionId = resolved.sessionId;
        return next();
    } catch {
        return res.status(401).json({ message: "Invalid stream authentication" });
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

    let cleaned = false;
    const cleanup = () => {
        if (cleaned) return;
        cleaned = true;
        clearInterval(heartbeat);
        removeUserFromWebRtcRooms(req.user._id);
    };

    req.on("close", cleanup);
    res.on("close", cleanup);
};

async function authorizeWebRtcRoom(user, rawRoom) {
    const room = String(rawRoom || "").trim();
    if (!room || room.length > 120) {
        throw new ApiError(400, "Valid signaling room is required");
    }

    const isAdmin = user?.role === "headAdmin" || user?.role === "admin";
    if (isAdmin) return room;

    const userIdStr = String(user._id);

    if (room === `user:${userIdStr}`) {
        return room;
    }

    if (room.startsWith("session:")) {
        const targetSid = room.slice("session:".length).trim();
        const ownsSession =
            Boolean(targetSid) &&
            Array.isArray(user.sessions) &&
            user.sessions.some((s) => s.sessionId === targetSid && !s.isRevoked);
        if (!ownsSession) {
            throw new ApiError(403, "Not authorized for this session signaling room");
        }
        return room;
    }

    const eventMatch = room.match(/^(?:event[_:-])?([0-9a-fA-F]{24})$/);
    if (eventMatch) {
        const eventId = eventMatch[1];
        const event = await Event.findOne({ _id: eventId, isDeleted: false })
            .select("_id organizer")
            .lean();
        if (!event) {
            throw new ApiError(404, "Event signaling room not found");
        }
        if (String(event.organizer) === userIdStr) {
            return room;
        }
        if (user.isScannerAccount && String(user.organizerId) === String(event.organizer)) {
            if (!user.allowedEventId || String(user.allowedEventId) === String(event._id)) {
                return room;
            }
        }
        const hasBooking = await Booking.exists({
            event: event._id,
            user: user._id,
            status: "confirmed",
        });
        if (!hasBooking) {
            throw new ApiError(403, "Not authorized to join or signal in this event room");
        }
        return room;
    }

    throw new ApiError(403, "Not authorized to access this signaling room");
}

/**
 * POST /api/notifications/signal (and /api/notifications/webrtc-signal)
 * WebRTC signaling endpoint (offers, answers, ICE candidates)
 */
export const webrtcSignal = async (req, res, next) => {
    try {
        const body = req.body || {};
        const requestedRoom = body.room || `user:${req.user._id}`;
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

        const room = await authorizeWebRtcRoom(req.user, requestedRoom);

        const result = handleWebRtcSignal(req.user._id, {
            room,
            targetPeerId,
            type,
            signalData,
        });

        if (!result.success) {
            throw new ApiError(400, result.error || "Invalid signaling request");
        }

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

        if (!targetEmail && userId && isStrictObjectId(String(userId))) {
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

        if (!targetEmail && !token && userId && isStrictObjectId(String(userId))) {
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

        if (userId && isStrictObjectId(String(userId))) {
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
