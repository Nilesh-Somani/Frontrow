import crypto from "crypto";
import mongoose from "mongoose";
import Notification from "../models/Notification.js";
import NewsletterSubscriber from "../models/NewsletterSubscriber.js";
import User from "../models/User.js";
import { computeOrganizerLockState } from "../utils/organizerLock.js";
import { isStrictObjectId } from "../utils/objectId.js";

// Active SSE client connections keyed by userId string
// Value: Set of response objects (supports multiple tabs per user)
const sseClients = new Map();

// Active WebRTC peer sessions by room or peerId
// Map of roomId -> Map of peerId -> { userId, joinedAt }
const webrtcRooms = new Map();

// Short-lived, single-use SSE stream tickets (60s TTL)
const SSE_TICKET_TTL_MS = 60 * 1000;
const sseTickets = new Map();

const pruneExpiredSseTickets = (now = Date.now()) => {
    for (const [ticket, entry] of sseTickets.entries()) {
        if (!entry || entry.expiresAt <= now) {
            sseTickets.delete(ticket);
        }
    }
};

export const issueSseTicket = ({ userId, sessionId = null, role = "user" }) => {
    const now = Date.now();
    pruneExpiredSseTickets(now);
    if (sseTickets.size >= 5000) {
        const oldest = sseTickets.keys().next().value;
        if (oldest) sseTickets.delete(oldest);
    }
    const ticket = crypto.randomBytes(24).toString("hex");
    sseTickets.set(ticket, {
        userId: String(userId),
        sessionId: sessionId || null,
        role: String(role || "user"),
        expiresAt: now + SSE_TICKET_TTL_MS,
    });
    return { ticket, expiresIn: 60 };
};

export const consumeSseTicket = (rawTicket) => {
    if (!rawTicket || typeof rawTicket !== "string") return null;
    const clean = rawTicket.trim();
    if (!clean) return null;
    const entry = sseTickets.get(clean);
    sseTickets.delete(clean);
    if (!entry || entry.expiresAt <= Date.now()) {
        return null;
    }
    return entry;
};

export const closeAllSseClients = () => {
    for (const clients of sseClients.values()) {
        for (const res of clients) {
            try {
                res.end?.();
            } catch {
                try {
                    res.destroy?.();
                } catch {
                    // ignore stream cleanup errors during shutdown
                }
            }
        }
        clients.clear();
    }
    sseClients.clear();
    webrtcRooms.clear();
    sseTickets.clear();
};

/**
 * Register an SSE client for real-time notifications
 */
export const registerSseClient = (userId, res) => {
    const idStr = userId.toString();
    if (!sseClients.has(idStr)) {
        sseClients.set(idStr, new Set());
    }
    const userClients = sseClients.get(idStr);
    userClients.add(res);

    // Send initial connected ping
    res.write(`event: connected\ndata: ${JSON.stringify({ type: "connected", userId: idStr, timestamp: new Date() })}\n\n`);

    const cleanup = () => {
        if (sseClients.has(idStr)) {
            const set = sseClients.get(idStr);
            set.delete(res);
            if (set.size === 0) {
                sseClients.delete(idStr);
            }
        }
    };

    res.on("close", cleanup);
    res.on("finish", cleanup);
    res.on("error", cleanup);
};

/**
 * Send real-time notification to a specific user
 * Persists in DB and sends over SSE if connected
 */
export const sendNotification = async ({
    recipient,
    sender = null,
    type,
    title,
    message,
    data = {},
    action = { type: "none", destination: "" },
}) => {
    try {
        if (!recipient) return null;

        const recipientId = recipient.toString();

        // Validate action security: only safe internal first-party destinations
        let safeAction = { type: "none", destination: "" };
        if (
            action &&
            action.type === "internal-navigation" &&
            typeof action.destination === "string"
        ) {
            const dest = action.destination.trim();
            if (
                dest.startsWith("/") &&
                !dest.startsWith("//") &&
                !dest.toLowerCase().includes("javascript:") &&
                !dest.toLowerCase().includes("http:") &&
                !dest.toLowerCase().includes("https:")
            ) {
                safeAction = {
                    type: "internal-navigation",
                    destination: dest,
                };
            }
        }

        // 1. Persist notification to MongoDB
        const notification = await Notification.create({
            recipient,
            sender,
            type,
            title,
            message,
            data,
            action: safeAction,
        });

        // 2. Dispatch real-time event to active SSE listeners
        if (sseClients.has(recipientId)) {
            const clients = sseClients.get(recipientId);
            const payload = `event: notification\ndata: ${JSON.stringify({
                type: "notification",
                notification: {
                    _id: notification._id,
                    recipient: notification.recipient,
                    sender: notification.sender,
                    type: notification.type,
                    title: notification.title,
                    message: notification.message,
                    data: notification.data,
                    action: notification.action,
                    isRead: notification.isRead,
                    createdAt: notification.createdAt,
                },
            })}\n\n`;

            for (const res of clients) {
                try {
                    res.write(payload);
                } catch (err) {
                    clients.delete(res);
                }
            }
        }

        return notification;
    } catch (error) {
        console.error("Failed to send notification:", error.message);
        return null;
    }
};

/**
 * Check if an organizer has an incomplete profile and send a reminder notification.
 * Enforces persistent server-side deduplication (maximum once per day / 24-hour window).
 * Stops reminders once the organizer profile is complete.
 */
export const checkAndSendOrganizerProfileReminder = async (user) => {
    if (!user || user.role !== "organizer") return null;

    const lockState = computeOrganizerLockState(user);

    // If organizer profile details are already completed, stop generating incomplete-profile reminder
    if (lockState.isCompleted) {
        return null;
    }

    const userId = user._id || user.id;
    if (!userId) return null;
    const recipientId = isStrictObjectId(String(userId))
        ? new mongoose.Types.ObjectId(userId.toString())
        : userId;

    // Server-side persistent deduplication: AT MOST ONCE PER DAY (24-hour window)
    // CRITICAL: Checks for ANY existing daily reminder whether READ or UNREAD.
    // A notification marked as Read must NEVER be considered eligible for re-creation.
    const oneDayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const existing = await Notification.findOne({
        recipient: recipientId,
        type: "organizer_profile_incomplete",
        createdAt: { $gte: oneDayAgo },
    }).sort({ createdAt: -1 });

    if (existing) {
        return existing;
    }

    const title = lockState.isLocked
        ? "Organizer Access Locked (Profile Incomplete/Unapproved)"
        : `Complete Organizer Profile (${lockState.daysRemaining} day${lockState.daysRemaining === 1 ? "" : "s"} left)`;

    const message = lockState.isLocked
        ? "Your 10-day completion period has ended. Your account is restricted to guest-only access until your organizer profile is completed and approved."
        : `Please complete your organizer profile and await admin approval within ${lockState.daysRemaining} day${lockState.daysRemaining === 1 ? "" : "s"} to avoid reverting to guest-only access.`;

    return await sendNotification({
        recipient: recipientId,
        type: "organizer_profile_incomplete",
        title,
        message,
        action: {
            type: "internal-navigation",
            destination: "/profile",
        },
        data: {
            link: "/profile",
            target: "organization",
            daysRemaining: lockState.daysRemaining,
            isLocked: lockState.isLocked,
            deadlineAt: lockState.deadlineAt,
        },
    });
};

/**
 * Handle WebRTC signaling messages between peers
 * Types: "join", "offer", "answer", "candidate", "leave"
 */
export const handleWebRtcSignal = (senderUserId, { room = "global", targetPeerId, type, signalData }) => {
    const senderId = senderUserId.toString();

    if (!webrtcRooms.has(room)) {
        webrtcRooms.set(room, new Map());
    }
    const roomPeers = webrtcRooms.get(room);

    if (type === "join") {
        roomPeers.set(senderId, { userId: senderId, joinedAt: new Date() });
        // Notify other room peers
        broadcastToRoom(room, senderId, {
            type: "webrtc_peer_joined",
            peerId: senderId,
            room,
        });
        return { success: true, peers: Array.from(roomPeers.keys()).filter(id => id !== senderId) };
    }

    if (type === "leave") {
        roomPeers.delete(senderId);
        broadcastToRoom(room, senderId, {
            type: "webrtc_peer_left",
            peerId: senderId,
            room,
        });
        return { success: true };
    }

    // Forward offer / answer / candidate to target peer (sender must be in room; SSE delivery requires target peer in room)
    if (targetPeerId && ["offer", "answer", "candidate"].includes(type)) {
        if (!roomPeers.has(senderId)) {
            return { success: false, error: "Sender has not joined this room" };
        }
        const targetId = targetPeerId.toString();
        if (roomPeers.has(targetId)) {
            sendDirectSignal(targetId, {
                type: `webrtc_${type}`,
                fromPeerId: senderId,
                signalData,
                room,
            });
        }
        return { success: true };
    }

    return { success: false, error: "Unknown signal type" };
};

/**
 * Broadcast signaling message to all peers in a room except the sender
 */
const broadcastToRoom = (room, excludeSenderId, message) => {
    if (!webrtcRooms.has(room)) return;
    const roomPeers = webrtcRooms.get(room);
    const payload = `data: ${JSON.stringify(message)}\n\n`;

    for (const peerId of roomPeers.keys()) {
        if (peerId !== excludeSenderId && sseClients.has(peerId)) {
            for (const res of sseClients.get(peerId)) {
                try {
                    res.write(payload);
                } catch {
                    // Handled on close
                }
            }
        }
    }
};

/**
 * Send direct signaling message to a target peer
 */
const sendDirectSignal = (targetPeerId, message) => {
    const targetId = targetPeerId.toString();
    if (!sseClients.has(targetId)) return;

    const payload = `data: ${JSON.stringify(message)}\n\n`;
    for (const res of sseClients.get(targetId)) {
        try {
            res.write(payload);
        } catch {
            // Handled on close
        }
    }
};

/**
 * Clean up user from WebRTC rooms on disconnect
 */
export const removeUserFromWebRtcRooms = (userId) => {
    const idStr = userId.toString();
    for (const [room, peers] of webrtcRooms.entries()) {
        if (peers.has(idStr)) {
            peers.delete(idStr);
            broadcastToRoom(room, idStr, {
                type: "webrtc_peer_left",
                peerId: idStr,
                room,
            });
        }
    }
};

/**
 * Persists or updates a newsletter subscription in MongoDB (`NewsletterSubscriber`)
 * and synchronizes `User.settings.notifications.email.marketing = true` if the
 * email belongs to a registered user account.
 */
export const subscribeToNewsletter = async ({
    email,
    userId = null,
    source = "home_page",
    preferences = {},
}) => {
    const cleanEmail = String(email || "")
        .trim()
        .toLowerCase();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        throw new Error("A valid email address is required");
    }

    // Check if a registered user matches this email or userId
    let matchedUser = null;
    if (userId && isStrictObjectId(String(userId))) {
        matchedUser = await User.findById(userId);
    }
    if (!matchedUser) {
        matchedUser = await User.findOne({ email: cleanEmail });
    }

    let subscriber = await NewsletterSubscriber.findOne({ email: cleanEmail });
    if (subscriber) {
        subscriber.status = "subscribed";
        subscriber.source = source || subscriber.source;
        subscriber.subscribedAt = new Date();
        subscriber.unsubscribedAt = null;
        if (matchedUser && !subscriber.user) {
            subscriber.user = matchedUser._id;
        }
        if (preferences && typeof preferences === "object") {
            subscriber.preferences = {
                ...subscriber.preferences?.toObject?.(),
                ...preferences,
            };
        }
        if (!subscriber.unsubscribeToken) {
            subscriber.unsubscribeToken = crypto.randomBytes(24).toString("hex");
        }
        await subscriber.save();
    } else {
        subscriber = await NewsletterSubscriber.create({
            email: cleanEmail,
            user: matchedUser ? matchedUser._id : null,
            status: "subscribed",
            source,
            preferences: {
                eventAnnouncements: true,
                earlyBirdOffers: true,
                weeklyDigest: true,
                ...preferences,
            },
            unsubscribeToken: crypto.randomBytes(24).toString("hex"),
            subscribedAt: new Date(),
        });
    }

    // Synchronize User.settings.notifications.email.marketing = true if user matches
    if (matchedUser && matchedUser.email === cleanEmail) {
        if (!matchedUser.settings) matchedUser.settings = {};
        if (!matchedUser.settings.notifications) {
            matchedUser.settings.notifications = { overall: true };
        }
        matchedUser.settings.notifications.email = {
            ...(matchedUser.settings.notifications.email || {}),
            marketing: true,
        };
        matchedUser.markModified("settings.notifications");
        matchedUser.markModified("settings");
        await matchedUser.save();
    }

    return subscriber;
};

/**
 * Unsubscribes an email address (or token) from `NewsletterSubscriber`
 * and synchronizes `User.settings.notifications.email.marketing = false`.
 */
export const unsubscribeFromNewsletter = async ({ email, token, userId = null }) => {
    const cleanEmail = email ? String(email).trim().toLowerCase() : "";
    const cleanToken = token ? String(token).trim() : "";

    let query = null;
    if (cleanToken) {
        query = { unsubscribeToken: cleanToken };
    } else if (cleanEmail) {
        query = { email: cleanEmail };
    } else if (userId && isStrictObjectId(String(userId))) {
        query = { user: userId };
    }

    if (!query) {
        throw new Error("Email or unsubscribe token is required");
    }

    const subscriber = await NewsletterSubscriber.findOne(query);
    const resolvedEmail = subscriber?.email || cleanEmail;

    if (subscriber) {
        subscriber.status = "unsubscribed";
        subscriber.unsubscribedAt = new Date();
        await subscriber.save();
    }

    if (resolvedEmail) {
        const matchedUser = await User.findOne({ email: resolvedEmail });
        if (matchedUser) {
            if (!matchedUser.settings) matchedUser.settings = {};
            if (!matchedUser.settings.notifications) {
                matchedUser.settings.notifications = { overall: true };
            }
            matchedUser.settings.notifications.email = {
                ...(matchedUser.settings.notifications.email || {}),
                marketing: false,
            };
            matchedUser.markModified("settings.notifications");
            matchedUser.markModified("settings");
            await matchedUser.save();
        }
    }

    return subscriber;
};

/**
 * Retrieves all active newsletter subscribers for use by the platform's
 * transactional/broadcast email sender service.
 *
 * Combines active `NewsletterSubscriber` records (`status === "subscribed"`)
 * with registered `User` accounts that have `settings.notifications.email.marketing === true`
 * (excluding any email that has explicitly unsubscribed).
 */
export const getActiveNewsletterSubscribers = async ({
    topic = "eventAnnouncements",
} = {}) => {
    const filter = { status: "subscribed" };
    if (topic) {
        filter[`preferences.${topic}`] = { $ne: false };
    }

    const [activeSubscribers, unsubscribedRecords, optedInUsers] =
        await Promise.all([
            NewsletterSubscriber.find(filter)
                .select("email user preferences unsubscribeToken subscribedAt")
                .lean(),
            NewsletterSubscriber.find({ status: "unsubscribed" })
                .select("email")
                .lean(),
            User.find({
                "security.accountDeleted": { $ne: true },
                "settings.notifications.overall": { $ne: false },
                "settings.notifications.email.marketing": true,
            })
                .select("_id email")
                .lean(),
        ]);

    const unsubscribedSet = new Set(
        unsubscribedRecords.map((r) => r.email.toLowerCase())
    );
    const subscriberMap = new Map();

    for (const sub of activeSubscribers) {
        subscriberMap.set(sub.email.toLowerCase(), {
            email: sub.email.toLowerCase(),
            user: sub.user || null,
            unsubscribeToken: sub.unsubscribeToken,
            preferences: sub.preferences,
        });
    }

    for (const u of optedInUsers) {
        const uEmail = String(u.email || "").toLowerCase();
        if (uEmail && !unsubscribedSet.has(uEmail) && !subscriberMap.has(uEmail)) {
            subscriberMap.set(uEmail, {
                email: uEmail,
                user: u._id,
                unsubscribeToken: null,
                preferences: {
                    eventAnnouncements: true,
                    earlyBirdOffers: true,
                    weeklyDigest: true,
                },
            });
        }
    }

    return Array.from(subscriberMap.values());
};

export const notificationService = {
    sendNotification,
    checkAndSendOrganizerProfileReminder,
    handleWebRtcSignal,
    registerSseClient,
    removeUserFromWebRtcRooms,
    issueSseTicket,
    consumeSseTicket,
    closeAllSseClients,
    subscribeToNewsletter,
    unsubscribeFromNewsletter,
    getActiveNewsletterSubscribers,
};

export default notificationService;
