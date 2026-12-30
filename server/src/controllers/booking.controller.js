import fs from "fs";
import path from "path";
import mongoose from "mongoose";
import QRCode from "qrcode";
import Booking from "../models/Booking.js";
import Event from "../models/Event.js";
import User from "../models/User.js";
import Payment from "../models/Payment.js";
import ScannerAccess from "../models/ScannerAccess.js";
import { razorpay, getRazorpayGateway } from "../config/razorpay.js";
import { createStripeRefund, resolveStripeCredentials } from "../config/stripe.js";
import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { isStrictObjectId } from "../utils/objectId.js";
import { escapeHtml } from "../utils/sanitizeHtml.js";
import { checkUserPermission } from "../middleware/permission.middleware.js";
import { sendNotification } from "../services/notification.service.js";
import sendEmail from "../utils/sendEmail.js";
import { promoteWaitlistForTicket } from "./waitlist.controller.js";
import { generateTicketPdf } from "../utils/generateTicketPdf.js";
import {
    buildTicketQrPayload,
    decryptTicketToken,
    encryptTicketPayload,
    generateTicketCode,
    isEventDayActive,
} from "../utils/ticketCrypto.js";
import {
    isEventCompleted,
    resolveLocationName,
    createHistoricalSnapshot,
} from "../utils/eventLifecycle.js";

/**
 * Enriches a raw booking document with resolved event data,
 * deterministic expiration, cancellation eligibility, and fallback handling.
 */
async function formatBookingWithResolvedEvent(b) {
    const isExpired = b.event ? isEventCompleted(b.event) : Boolean(b.historicalSnapshot?.title);
    const canCancel = b.status === "confirmed" && !isExpired && (b.event ? !b.event.isDeleted : false);

    // If event is completed and snapshot has not been captured yet, capture it server-side
    if (b.event && isExpired && (!b.historicalSnapshot || !b.historicalSnapshot.title)) {
        b.historicalSnapshot = createHistoricalSnapshot(b.event);
        await b.save().catch(() => {});
    }

    let resolvedEvent = null;
    if (b.event && !b.event.isDeleted) {
        // Active event: use live data so renames are reflected immediately
        resolvedEvent = {
            _id: b.event._id,
            title: b.event.title,
            slug: b.event.slug,
            date: b.event.date,
            startTime: b.event.startTime || "10:00 AM",
            locationName: resolveLocationName(b.event),
            locationMode: b.event.location?.mode || b.attendanceMode || "physical",
            categories: Array.isArray(b.event.categories) ? b.event.categories : [],
            currency: b.event.originalCurrency || b.event.currency || b.currency || "INR",
            originalCurrency: b.event.originalCurrency || b.event.currency || b.originalCurrency || b.currency || "INR",
            currencyRateMode: b.event.currencyRateMode || b.currencyRateMode || "live",
            lockedExchangeRates: b.event.lockedExchangeRates || null,
            coverImage: b.event.images?.card?.url || b.event.images?.cover?.url || "",
            isDeleted: false,
            isMissing: false,
        };
    } else if (b.historicalSnapshot && b.historicalSnapshot.title) {
        // Event deleted or gone: fall back to snapshot captured at booking creation
        resolvedEvent = {
            _id: null,
            title: b.historicalSnapshot.title,
            slug: null,
            date: b.historicalSnapshot.date,
            startTime: b.historicalSnapshot.startTime || "10:00 AM",
            locationName: b.historicalSnapshot.locationName || "Venue TBA",
            coverImage: b.historicalSnapshot.coverImage || "",
            isDeleted: true,
            isMissing: false,
        };
    } else {
        // No event and no snapshot: safe unavailable fallback, no invented data
        resolvedEvent = {
            _id: null,
            title: "Event no longer available",
            slug: null,
            date: b.createdAt,
            startTime: "",
            locationName: "Unavailable",
            coverImage: "",
            isDeleted: true,
            isMissing: true,
        };
    }

    const doc = b.toObject ? b.toObject() : { ...b };
    doc.resolvedEvent = resolvedEvent;
    doc.isExpired = isExpired;
    doc.canCancel = canCancel;
    doc.ticketCode = doc.ticketCode || generateTicketCode(doc._id);
    return doc;
}

async function ensureBookingEncryptedQr(booking, event) {
    if (!booking || booking.status !== "confirmed") return booking;
    let changed = false;

    if (!booking.ticketCode) {
        booking.ticketCode = generateTicketCode(booking._id);
        changed = true;
    }
    if (!booking.qrToken) {
        booking.qrToken = encryptTicketPayload(buildTicketQrPayload(booking, event));
        changed = true;
    }
    if (!booking.qrCode || !String(booking.qrCode).startsWith("data:image/")) {
        booking.qrCode = await QRCode.toDataURL(booking.qrToken, {
            errorCorrectionLevel: "M",
            margin: 1,
            width: 320,
            color: { dark: "#1e1b4b", light: "#ffffff" },
        });
        changed = true;
    }

    if (changed && typeof booking.save === "function") {
        await booking.save().catch(() => {});
    }
    return booking;
}

/* USER BOOKINGS */
export const getMyBookings = async (req, res, next) => {
    try {
        let { page = 1, limit = 50, status, dateFrom, dateTo, eventMode, category } = req.query;
        page = Math.max(1, Number(page));
        limit = Math.min(100, Math.max(1, Number(limit)));

        const filter = { user: req.user._id };
        if (status && status !== "all" && status !== "All") {
            filter.status = status.toLowerCase();
        }
        if (eventMode && eventMode !== "all") {
            filter.attendanceMode = String(eventMode).toLowerCase();
        }

        const rawBookings = await Booking.find(filter)
            .populate({
                path: "event",
                select: "title slug date startTime durationHours timezone currency originalCurrency currencyRateMode lockedExchangeRates location images organizerSnapshot categories isDeleted approvalStatus",
                populate: { path: "categories", select: "name slug" },
            })
            .populate("payment", "status refundStatus amount currency razorpayPaymentId")
            .sort({ createdAt: -1 })
            .skip((page - 1) * limit)
            .limit(limit);

        let bookings = await Promise.all(
            rawBookings.map((b) => formatBookingWithResolvedEvent(b))
        );

        if (dateFrom || dateTo) {
            const fromTs = dateFrom ? new Date(dateFrom).setHours(0, 0, 0, 0) : null;
            const toTs = dateTo ? new Date(dateTo).setHours(23, 59, 59, 999) : null;
            bookings = bookings.filter((b) => {
                const targetDate = b.resolvedEvent?.date || b.event?.date || b.createdAt;
                const ts = targetDate ? new Date(targetDate).getTime() : NaN;
                if (isNaN(ts)) return false;
                if (fromTs && ts < fromTs) return false;
                if (toTs && ts > toTs) return false;
                return true;
            });
        }

        if (category && category !== "all") {
            const catTarget = String(category).toLowerCase();
            bookings = bookings.filter((b) =>
                (b.resolvedEvent?.categories || b.event?.categories || []).some((c) => {
                    const idStr = String(c?._id || c || "").toLowerCase();
                    const slugStr = String(c?.slug || "").toLowerCase();
                    const nameStr = String(c?.name || "").toLowerCase();
                    return idStr === catTarget || slugStr === catTarget || nameStr === catTarget;
                })
            );
        }

        const total = await Booking.countDocuments(filter);
        const pageCount = Math.ceil(total / limit);

        return res.status(200).json(
            new ApiResponse(
                200,
                { bookings, pagination: { total, page, pageCount, limit } },
                "Bookings fetched successfully"
            )
        );
    } catch (error) {
        next(error);
    }
};

/* ORGANIZER BOOKINGS */
export const getOrganizerBookings = async (req, res, next) => {
    try {
        let {
            page = 1,
            limit = 10,
            search = "",
            status = "",
            eventId = "",
            sortBy = "newest",
            includeArchived,
            includeDeleted,
        } = req.query;
        page = Math.max(1, Number(page) || 1);
        limit = Math.min(100, Math.max(1, Number(limit) || 10));
        const showArchived = includeArchived === "true" || includeDeleted === "true";

        const organizerEvents = await Event.find({ organizer: req.user._id, isDeleted: false })
            .select("_id title currency originalCurrency")
            .sort({ date: -1 })
            .lean();
        const activeEventIds = organizerEvents.map((e) => e._id);

        const filter = { organizer: req.user._id };
        const baseStatsFilter = { organizer: req.user._id };

        if (!showArchived) {
            filter.event = { $in: activeEventIds };
            baseStatsFilter.event = { $in: activeEventIds };
        }

        if (status && status !== "all") {
            filter.status = status;
        }
        if (eventId && isStrictObjectId(eventId)) {
            const targetEventId = new mongoose.Types.ObjectId(eventId);
            if (showArchived) {
                filter.event = targetEventId;
            } else {
                const isActiveTarget = activeEventIds.some((id) => String(id) === String(targetEventId));
                filter.event = isActiveTarget ? targetEventId : { $in: [] };
            }
        }

        if (search && search.trim()) {
            const escaped = search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
            const regex = new RegExp(escaped, "i");
            const [matchedEvents, matchedUsers] = await Promise.all([
                Event.find({
                    organizer: req.user._id,
                    ...(showArchived ? {} : { isDeleted: false }),
                    title: regex,
                })
                    .select("_id")
                    .lean(),
                User.find({
                    $or: [
                        { email: regex },
                        { "profile.firstName": regex },
                        { "profile.lastName": regex },
                    ],
                })
                    .select("_id")
                    .lean(),
            ]);

            filter.$or = [
                { "attendee.first_name": regex },
                { "attendee.last_name": regex },
                { "attendee.email": regex },
                { "ticket.name": regex },
                { ticketCode: regex },
                ...(matchedEvents.length > 0 ? [{ event: { $in: matchedEvents.map((e) => e._id) } }] : []),
                ...(matchedUsers.length > 0 ? [{ user: { $in: matchedUsers.map((u) => u._id) } }] : []),
            ];
        }

        const sortOrder =
            sortBy === "oldest"
                ? { createdAt: 1 }
                : sortBy === "amount"
                ? { amountPaid: -1, createdAt: -1 }
                : { createdAt: -1 };

        const [bookings, total, totalOrg, confirmedCount, cancelledCount, refundedCount, checkedInCount] =
            await Promise.all([
                Booking.find(filter)
                    .populate("event", "title slug date location currency originalCurrency isDeleted")
                    .populate("user", "profile.firstName profile.lastName email")
                    .sort(sortOrder)
                    .skip((page - 1) * limit)
                    .limit(limit),
                Booking.countDocuments(filter),
                Booking.countDocuments(baseStatsFilter),
                Booking.countDocuments({ ...baseStatsFilter, status: "confirmed" }),
                Booking.countDocuments({ ...baseStatsFilter, status: "cancelled" }),
                Booking.countDocuments({ ...baseStatsFilter, status: "refunded" }),
                Booking.countDocuments({ ...baseStatsFilter, "checkIn.isCheckedIn": true }),
            ]);

        const pageCount = Math.ceil(total / limit) || 1;

        return res.status(200).json(
            new ApiResponse(
                200,
                {
                    bookings,
                    pagination: { total, page, pageCount, limit },
                    stats: {
                        total: totalOrg,
                        confirmed: confirmedCount,
                        checkedIn: checkedInCount,
                        cancelled: cancelledCount,
                        refunded: refundedCount,
                    },
                    eventsList: organizerEvents,
                },
                "Organizer bookings fetched successfully"
            )
        );
    } catch (error) {
        next(error);
    }
};

export const bulkUpdateOrganizerBookings = async (req, res, next) => {
    try {
        const { bookingIds = [], action } = req.body || {};
        if (!Array.isArray(bookingIds) || bookingIds.length === 0) {
            throw new ApiError(400, "At least one booking ID is required for bulk update");
        }
        if (!["confirm", "cancel", "checkin"].includes(action)) {
            throw new ApiError(400, "Invalid bulk action. Must be 'confirm', 'cancel', or 'checkin'");
        }

        const validIds = bookingIds
            .filter((id) => isStrictObjectId(id))
            .map((id) => new mongoose.Types.ObjectId(id));

        if (validIds.length === 0) {
            throw new ApiError(400, "No valid booking IDs provided");
        }

        const bookings = await Booking.find({
            _id: { $in: validIds },
            organizer: req.user._id,
        }).populate("event");

        const updated = [];
        for (const booking of bookings) {
            if (action === "confirm" && booking.status !== "confirmed") {
                booking.status = "confirmed";
                await booking.save();
                updated.push(booking);
            } else if (action === "cancel" && booking.status === "confirmed") {
                const cancelledBooking = await finalizeBookingCancellation(booking, {
                    actorUserId: req.user._id,
                    refundReason: "Organizer cancelled booking",
                    notifyOrganizer: false,
                });
                if (cancelledBooking) {
                    updated.push(cancelledBooking);
                }
            } else if (
                action === "checkin" &&
                booking.status === "confirmed" &&
                !booking.checkIn?.isCheckedIn
            ) {
                booking.checkIn = {
                    ...(booking.checkIn || {}),
                    isCheckedIn: true,
                    checkedInAt: new Date(),
                    checkedInBy: req.user._id,
                };
                await booking.save();
                updated.push(booking);
            }
        }

        return res.status(200).json(
            new ApiResponse(
                200,
                { updatedCount: updated.length, action, bookings: updated },
                `Bulk ${action} completed for ${updated.length} booking(s)`
            )
        );
    } catch (error) {
        next(error);
    }
};

/* ORGANIZER: SEND MESSAGE TO ATTENDEES (IN-APP NOTIFICATION + OPTIONAL EMAIL) */
export const messageOrganizerAttendees = async (req, res, next) => {
    try {
        const {
            bookingIds = [],
            eventId = "",
            status = "",
            subject,
            message,
            sendEmailCopy = true,
        } = req.body || {};

        const cleanSubject = String(subject || "").trim();
        const cleanMessage = String(message || "").trim();
        if (!cleanSubject || !cleanMessage) {
            throw new ApiError(400, "Message subject and body are required");
        }

        const filter = { organizer: req.user._id };
        if (Array.isArray(bookingIds) && bookingIds.length > 0) {
            const validIds = bookingIds
                .filter((id) => isStrictObjectId(id))
                .map((id) => new mongoose.Types.ObjectId(id));
            if (validIds.length === 0) {
                throw new ApiError(400, "No valid booking IDs selected");
            }
            filter._id = { $in: validIds };
        } else {
            if (eventId && isStrictObjectId(eventId)) {
                filter.event = new mongoose.Types.ObjectId(eventId);
            }
            if (status && status !== "all") {
                filter.status = status;
            } else {
                filter.status = { $in: ["confirmed", "pending"] };
            }
        }

        const bookings = await Booking.find(filter)
            .populate("user", "_id email profile.firstName profile.lastName")
            .populate("event", "_id title")
            .lean();

        if (!bookings.length) {
            throw new ApiError(404, "No matching attendees found for this message");
        }

        const recipientMap = new Map();
        bookings.forEach((b) => {
            const uid = b.user?._id ? String(b.user._id) : null;
            const email = b.user?.email || b.attendee?.email || "";
            const key = uid || email;
            if (!key || recipientMap.has(key)) return;
            recipientMap.set(key, {
                userId: uid,
                email,
                name: b.user
                    ? `${b.user.profile?.firstName || ""} ${b.user.profile?.lastName || ""}`.trim()
                    : `${b.attendee?.first_name || ""} ${b.attendee?.last_name || ""}`.trim(),
                eventId: b.event?._id,
                eventTitle: b.event?.title || "Event",
            });
        });

        const recipients = Array.from(recipientMap.values());
        let notifiedCount = 0;
        let emailedCount = 0;

        for (const rec of recipients) {
            if (rec.userId) {
                await sendNotification({
                    recipient: rec.userId,
                    sender: req.user._id,
                    type: "announcement",
                    title: cleanSubject,
                    message: cleanMessage,
                    data: {
                        eventId: rec.eventId,
                        eventTitle: rec.eventTitle,
                    },
                }).catch(() => {});
                notifiedCount++;
            }
            if (sendEmailCopy && rec.email) {
                const safeRecipientName = escapeHtml(rec.name || "Attendee");
                const safeBodyHtml = escapeHtml(cleanMessage).replace(/\n/g, "<br/>");
                await sendEmail(
                    rec.email,
                    `[${rec.eventTitle}] ${cleanSubject}`,
                    cleanMessage,
                    {
                        html: `<p>Hi ${safeRecipientName},</p><p>${safeBodyHtml}</p>`,
                    }
                ).catch(() => {});
                emailedCount++;
            }
        }

        return res.status(200).json(
            new ApiResponse(
                200,
                {
                    recipientCount: recipients.length,
                    notifiedCount,
                    emailedCount,
                },
                `Message sent to ${recipients.length} attendee(s)`
            )
        );
    } catch (error) {
        next(error);
    }
};

/* ADMIN */
export const getAllBookings = async (req, res, next) => {
    try {
        let { page = 1, limit = 50 } = req.query;
        page = Math.max(1, Number(page));
        limit = Math.min(100, Math.max(1, Number(limit)));

        const bookings = await Booking.find()
            .populate("event", "title date")
            .populate("user", "profile.firstName profile.lastName email")
            .populate("organizer", "profile.firstName profile.lastName email")
            .sort({ createdAt: -1 })
            .skip((page - 1) * limit)
            .limit(limit);

        const total = await Booking.countDocuments();
        const pageCount = Math.ceil(total / limit);

        return res.status(200).json(
            new ApiResponse(
                200,
                { bookings, pagination: { total, page, pageCount, limit } },
                "All bookings fetched successfully"
            )
        );
    } catch (error) {
        next(error);
    }
};

async function finalizeBookingCancellation(
    booking,
    { actorUserId, refundReason = "Attendee cancelled booking", notifyOrganizer = true } = {}
) {
    // Atomically update status only if currently confirmed (prevents concurrent race conditions)
    const updatedBooking = await Booking.findOneAndUpdate(
        { _id: booking._id, status: "confirmed" },
        { $set: { status: "cancelled", qrCode: null } },
        { new: true }
    );

    if (!updatedBooking) {
        return null;
    }

    const eventId = booking.event?._id || booking.event;
    const eventTitle = booking.event?.title || "the event";

    // Restore inventory atomically without letting sold or bookingsCount go below 0
    if (eventId && booking.ticket) {
        const qty = Math.max(1, Number(booking.ticket.quantity || 1));
        const decResult = await Event.findOneAndUpdate(
            {
                _id: eventId,
                tickets: {
                    $elemMatch: {
                        name: booking.ticket.name,
                        sold: { $gte: qty },
                    },
                },
            },
            {
                $inc: {
                    "tickets.$.sold": -qty,
                    bookingsCount: -qty,
                },
            },
            { new: true }
        );
        if (!decResult) {
            await Event.updateOne(
                { _id: eventId, "tickets.name": booking.ticket.name },
                { $set: { "tickets.$.sold": 0 } }
            );
        }
        await Event.updateOne(
            { _id: eventId, bookingsCount: { $lt: 0 } },
            { $set: { bookingsCount: 0 } }
        );
        await promoteWaitlistForTicket(eventId, booking.ticket.name, qty);
    }

    // Process refund where applicable
    let refundStatus = "not_applicable";
    if (booking.amountPaid > 0 && booking.payment) {
        const paymentDoc = await Payment.findById(booking.payment._id || booking.payment);
        if (paymentDoc && paymentDoc.status === "paid" && paymentDoc.paymentGateway === "stripe") {
            const stripeMode = paymentDoc.gatewayMode || "test";
            const stripeCreds = resolveStripeCredentials(stripeMode);
            const isMockStripe =
                String(paymentDoc.razorpayOrderId || "").startsWith("cs_mock_") ||
                String(paymentDoc.razorpayPaymentId || "").startsWith("pay_mock_");

            if (!isMockStripe && stripeCreds.isConfigured && String(paymentDoc.razorpayPaymentId || "").startsWith("pi_")) {
                try {
                    const refund = await createStripeRefund({
                        paymentIntentId: paymentDoc.razorpayPaymentId,
                        amountSubunits: paymentDoc.amount,
                        mode: stripeMode,
                        metadata: {
                            bookingId: String(booking._id),
                            reason: refundReason,
                        },
                    });
                    paymentDoc.refundStatus = "processed";
                    paymentDoc.refundId = refund.id;
                    paymentDoc.refundAmount = refund.amount ?? paymentDoc.amount;
                    await paymentDoc.save();
                    refundStatus = "processed";
                } catch (stripeRefundErr) {
                    console.warn("Stripe refund error:", stripeRefundErr?.message || stripeRefundErr);
                    paymentDoc.refundStatus = "pending";
                    paymentDoc.refundReason = stripeRefundErr?.message || "Pending Stripe refund processing";
                    await paymentDoc.save();
                    refundStatus = "pending";
                }
            } else {
                paymentDoc.refundStatus = "pending";
                paymentDoc.refundReason = isMockStripe
                    ? "Stripe mock/test refund pending"
                    : "Stripe refund pending processing";
                await paymentDoc.save();
                refundStatus = "pending";
            }
        } else if (paymentDoc && paymentDoc.status === "paid" && paymentDoc.razorpayPaymentId) {
            try {
                const gatewayInstance = paymentDoc.gatewayMode
                    ? getRazorpayGateway(paymentDoc.gatewayMode).instance
                    : razorpay;
                const refund = await gatewayInstance.payments.refund(paymentDoc.razorpayPaymentId, {
                    amount: paymentDoc.amount,
                    notes: {
                        bookingId: String(booking._id),
                        reason: refundReason,
                    },
                });
                paymentDoc.refundStatus = "processed";
                paymentDoc.refundId = refund.id;
                paymentDoc.refundAmount = refund.amount;
                await paymentDoc.save();
                refundStatus = "processed";
            } catch (refundError) {
                console.warn("Razorpay refund error:", refundError?.message || refundError);
                paymentDoc.refundStatus = "pending";
                paymentDoc.refundReason = refundError?.message || "Pending refund processing";
                await paymentDoc.save();
                refundStatus = "pending";
            }
        } else if (paymentDoc && paymentDoc.amount > 0) {
            paymentDoc.refundStatus = "pending";
            paymentDoc.refundReason = "Missing payment ID for automatic gateway refund";
            await paymentDoc.save();
            refundStatus = "pending";
        }
    }

    updatedBooking.refundStatus = refundStatus;
    await updatedBooking.save();

    await sendNotification({
        recipient: booking.user,
        sender: actorUserId,
        type: "booking_cancelled",
        title: "Booking Cancelled",
        message: `Your booking for "${eventTitle}" has been cancelled.${
            refundStatus === "processed"
                ? " Your refund has been initiated."
                : refundStatus === "pending"
                ? " Your refund is being processed."
                : ""
        }`,
        data: { bookingId: booking._id, eventId },
    }).catch(() => {});

    if (notifyOrganizer) {
        await sendNotification({
            recipient: booking.organizer,
            sender: actorUserId,
            type: "booking_cancelled",
            title: "Booking Cancelled by Attendee",
            message: `An attendee cancelled their booking for "${eventTitle}". Inventory restored.`,
            data: { bookingId: booking._id, eventId },
        }).catch(() => {});
    }

    return updatedBooking;
}

/* CANCEL BOOKING */
export const cancelBooking = async (req, res, next) => {
    try {
        if (!isStrictObjectId(req.params.id)) {
            throw new ApiError(400, "Invalid booking ID");
        }

        const booking = await Booking.findById(req.params.id)
            .populate("event")
            .populate("payment");

        if (!booking) {
            throw new ApiError(404, "Booking not found");
        }

        const currentUserId = req.user._id.toString();
        const isOwner = booking.user.toString() === currentUserId;
        const isAdmin =
            req.user.role === "headAdmin" ||
            (await checkUserPermission(req.user, "bookings_manage"));

        if (!isOwner && !isAdmin) {
            throw new ApiError(403, "Not authorized to cancel this booking");
        }

        if (booking.status === "cancelled") {
            throw new ApiError(400, "Booking is already cancelled");
        }

        // Prevent cancellation of expired/completed events
        if (booking.event && isEventCompleted(booking.event) && !isAdmin) {
            throw new ApiError(400, "Cannot cancel a booking for an event that has already ended");
        }

        const updatedBooking = await finalizeBookingCancellation(booking, {
            actorUserId: req.user._id,
            refundReason: "Attendee cancelled booking",
            notifyOrganizer: true,
        });

        if (!updatedBooking) {
            throw new ApiError(400, "Booking is already cancelled or ineligible for cancellation");
        }

        await updatedBooking.populate("event", "title slug date startTime durationHours location images isDeleted approvalStatus");
        await updatedBooking.populate("payment", "status refundStatus amount currency");
        const formatted = await formatBookingWithResolvedEvent(updatedBooking);

        return res.status(200).json(
            new ApiResponse(200, { booking: formatted }, "Booking cancelled successfully")
        );
    } catch (error) {
        next(error);
    }
};

/* GET TICKET PASS DETAILS */
export const getTicketPass = async (req, res, next) => {
    try {
        if (!isStrictObjectId(req.params.id)) {
            throw new ApiError(400, "Invalid booking ID");
        }

        const booking = await Booking.findById(req.params.id)
            .populate("event", "title slug date startTime durationHours timezone currency location images organizerSnapshot categories isDeleted approvalStatus")
            .populate("payment", "status refundStatus amount currency razorpayPaymentId");

        if (!booking) {
            throw new ApiError(404, "Booking not found");
        }

        const currentUserId = req.user._id.toString();
        const isOwner = booking.user.toString() === currentUserId;
        const isOrganizer = booking.organizer.toString() === currentUserId;
        const isAdmin =
            req.user.role === "headAdmin" ||
            (await checkUserPermission(req.user, "bookings_manage"));

        if (!isOwner && !isOrganizer && !isAdmin) {
            throw new ApiError(403, "Not authorized to access this ticket");
        }

        await ensureBookingEncryptedQr(booking, booking.event);
        const formatted = await formatBookingWithResolvedEvent(booking);

        return res.status(200).json(
            new ApiResponse(200, { booking: formatted }, "Ticket pass fetched successfully")
        );
    } catch (error) {
        next(error);
    }
};

/* ORGANIZER: EVENT-DAY VERIFIER OVERVIEW */
export const getOrganizerVerifyEvents = async (req, res, next) => {
    try {
        const isHeadAdmin = req.user.role === "headAdmin";
        const isScanner = Boolean(req.user.isScannerAccount);
        let eventQuery;
        if (isScanner) {
            eventQuery = {
                organizer: req.user.organizerId,
                isDeleted: false,
                approvalStatus: "approved",
                ...(req.user.scope === "temporary" && req.user.allowedEventId
                    ? { _id: req.user.allowedEventId }
                    : {}),
            };
        } else {
            eventQuery = isHeadAdmin
                ? { isDeleted: false, approvalStatus: "approved" }
                : { organizer: req.user._id, isDeleted: false, approvalStatus: "approved" };
        }

        const events = await Event.find(eventQuery)
            .select("title slug date startTime durationHours timezone startsAt endsAt location images capacity bookingsCount")
            .sort({ date: 1 })
            .lean();

        const eventIds = events.map((e) => e._id);
        const bookingAgg = eventIds.length
            ? await Booking.aggregate([
                  { $match: { event: { $in: eventIds }, status: "confirmed" } },
                  {
                      $group: {
                          _id: "$event",
                          totalBookings: { $sum: 1 },
                          totalTickets: { $sum: { $ifNull: ["$ticket.quantity", 1] } },
                          checkedInBookings: {
                              $sum: { $cond: [{ $eq: ["$checkIn.isCheckedIn", true] }, 1, 0] },
                          },
                          checkedInTickets: {
                              $sum: {
                                  $cond: [
                                      { $eq: ["$checkIn.isCheckedIn", true] },
                                      { $ifNull: ["$ticket.quantity", 1] },
                                      0,
                                  ],
                              },
                          },
                      },
                  },
              ])
            : [];

        const statsByEventId = new Map(bookingAgg.map((s) => [String(s._id), s]));

        const enrichedEvents = events.map((ev) => {
            const eventDayInfo = isEventDayActive(ev);
            const s = statsByEventId.get(String(ev._id)) || {
                totalBookings: 0,
                totalTickets: 0,
                checkedInBookings: 0,
                checkedInTickets: 0,
            };
            return {
                ...ev,
                locationName: resolveLocationName(ev),
                eventDayInfo,
                checkInStats: {
                    totalBookings: s.totalBookings,
                    totalTickets: s.totalTickets,
                    checkedInBookings: s.checkedInBookings,
                    checkedInTickets: s.checkedInTickets,
                },
            };
        });

        const recentCheckIns = eventIds.length
            ? await Booking.find({
                  event: { $in: eventIds },
                  "checkIn.isCheckedIn": true,
              })
                  .populate("event", "title slug")
                  .select("ticketCode ticket attendee checkIn event amountPaid currency")
                  .sort({ "checkIn.checkedInAt": -1 })
                  .limit(20)
                  .lean()
            : [];

        return res.status(200).json(
            new ApiResponse(
                200,
                { events: enrichedEvents, recentCheckIns },
                "Organizer verification events fetched successfully"
            )
        );
    } catch (error) {
        next(error);
    }
};

/* ORGANIZER: DECRYPT & VERIFY TICKET QR */
export const verifyTicketQr = async (req, res, next) => {
    try {
        const { token, mode = "checkin", eventId } = req.body || {};
        const verificationMode = mode === "inspect" ? "inspect" : "checkin";

        const decrypted = decryptTicketToken(token);
        if (!decrypted.valid) {
            return res.status(400).json(
                new ApiResponse(
                    400,
                    {
                        verified: false,
                        outcome: "INVALID_QR_TOKEN",
                        reason: decrypted.error,
                    },
                    decrypted.error
                )
            );
        }

        const claims = decrypted.payload;
        if (!isStrictObjectId(claims.bid)) {
            return res.status(400).json(
                new ApiResponse(
                    400,
                    { verified: false, outcome: "INVALID_QR_TOKEN", reason: "Malformed booking identifier" },
                    "Malformed booking identifier"
                )
            );
        }

        const booking = await Booking.findById(claims.bid)
            .populate("event", "title slug date startTime durationHours timezone startsAt endsAt location organizer")
            .populate("user", "profile.firstName profile.lastName email userId");

        if (!booking) {
            return res.status(404).json(
                new ApiResponse(
                    404,
                    { verified: false, outcome: "BOOKING_NOT_FOUND", decrypted: claims },
                    "Booking record not found"
                )
            );
        }

        const bookingEventId = String(booking.event?._id || booking.event || "");
        if (bookingEventId !== String(claims.eid)) {
            return res.status(400).json(
                new ApiResponse(
                    400,
                    { verified: false, outcome: "CLAIM_MISMATCH" },
                    "Ticket claims do not match booking event"
                )
            );
        }

        const isScanner = Boolean(req.user.isScannerAccount);
        const ownerOrganizerId = isScanner ? req.user.organizerId : req.user._id;
        const isOwnerOrganizer = String(booking.organizer) === String(ownerOrganizerId);
        const isHeadAdmin = req.user.role === "headAdmin";
        if (!isOwnerOrganizer && !isHeadAdmin) {
            return res.status(403).json(
                new ApiResponse(
                    403,
                    { verified: false, outcome: "WRONG_ORGANIZER" },
                    "You are not authorized to verify tickets for this event"
                )
            );
        }

        if (isScanner && req.user.scope === "temporary" && req.user.allowedEventId && bookingEventId !== String(req.user.allowedEventId)) {
            return res.status(403).json(
                new ApiResponse(
                    403,
                    {
                        verified: false,
                        outcome: "WRONG_EVENT",
                        actualEventTitle: booking.event?.title || "Another Event",
                    },
                    `This temporary gate scanner pass is restricted to its assigned event, not "${booking.event?.title || "this event"}".`
                )
            );
        }

        if (eventId && bookingEventId !== String(eventId)) {
            return res.status(400).json(
                new ApiResponse(
                    400,
                    {
                        verified: false,
                        outcome: "WRONG_EVENT",
                        actualEventTitle: booking.event?.title || "Another Event",
                    },
                    `This ticket belongs to "${booking.event?.title || "another event"}", not the selected event.`
                )
            );
        }

        const eventDayInfo = isEventDayActive(booking.event);
        if (!eventDayInfo.isEventDay) {
            return res.status(403).json(
                new ApiResponse(
                    403,
                    {
                        verified: false,
                        outcome: "NOT_EVENT_DAY",
                        eventDayInfo,
                        decrypted: claims,
                        eventTitle: booking.event?.title,
                    },
                    `Ticket verification is only available on the event day (${eventDayInfo.startLocal || "Scheduled Date"}).`
                )
            );
        }

        const buildBookingSummary = (bDoc) => ({
            _id: bDoc._id,
            ticketCode: bDoc.ticketCode || generateTicketCode(bDoc._id),
            status: bDoc.status,
            attendanceMode: bDoc.attendanceMode,
            ticket: bDoc.ticket,
            amountPaid: bDoc.amountPaid,
            currency: bDoc.currency,
            attendee: {
                name:
                    `${bDoc.attendee?.first_name || ""} ${bDoc.attendee?.last_name || ""}`.trim() ||
                    `${bDoc.user?.profile?.firstName || ""} ${bDoc.user?.profile?.lastName || ""}`.trim() ||
                    claims.att ||
                    "Attendee",
                email: bDoc.attendee?.email || bDoc.user?.email || "",
                phone: bDoc.attendee?.phone || "",
            },
            event: {
                _id: bDoc.event?._id,
                title: bDoc.event?.title,
                date: bDoc.event?.date,
                startTime: bDoc.event?.startTime,
                timezone: bDoc.event?.timezone,
                locationName: resolveLocationName(bDoc.event),
            },
            checkIn: bDoc.checkIn || { isCheckedIn: false, scanCount: 0 },
            createdAt: bDoc.createdAt,
        });

        if (booking.status !== "confirmed") {
            return res.status(200).json(
                new ApiResponse(
                    200,
                    {
                        verified: false,
                        outcome: "BOOKING_CANCELLED",
                        decrypted: claims,
                        booking: buildBookingSummary(booking),
                        eventDayInfo,
                    },
                    `Ticket cannot be used because booking status is "${booking.status}".`
                )
            );
        }

        if (booking.checkIn?.isCheckedIn) {
            await Booking.updateOne(
                { _id: booking._id },
                {
                    $inc: { "checkIn.scanCount": 1 },
                    $set: { "checkIn.lastScannedAt": new Date() },
                }
            );
            return res.status(200).json(
                new ApiResponse(
                    200,
                    {
                        verified: false,
                        outcome: "ALREADY_CHECKED_IN",
                        decrypted: claims,
                        booking: buildBookingSummary(booking),
                        eventDayInfo,
                    },
                    "This ticket has already been checked in!"
                )
            );
        }

        if (verificationMode === "inspect") {
            return res.status(200).json(
                new ApiResponse(
                    200,
                    {
                        verified: true,
                        outcome: "VALID_FOR_ENTRY",
                        decrypted: claims,
                        booking: buildBookingSummary(booking),
                        eventDayInfo,
                    },
                    "Ticket decrypted and verified as valid for entry"
                )
            );
        }

        const checkedInBooking = await Booking.findOneAndUpdate(
            {
                _id: booking._id,
                status: "confirmed",
                "checkIn.isCheckedIn": { $ne: true },
            },
            {
                $set: {
                    "checkIn.isCheckedIn": true,
                    "checkIn.checkedInAt": new Date(),
                    "checkIn.checkedInBy": isScanner ? req.user.organizerId : req.user._id,
                    "checkIn.checkedInByScanner": isScanner ? req.user._id : null,
                    "checkIn.gateLabel": isScanner ? req.user.gateLabel || "" : "",
                    "checkIn.lastScannedAt": new Date(),
                },
                $inc: { "checkIn.scanCount": 1 },
            },
            { new: true }
        )
            .populate("event", "title slug date startTime durationHours timezone startsAt endsAt location organizer")
            .populate("user", "profile.firstName profile.lastName email userId");

        if (checkedInBooking && isScanner) {
            ScannerAccess.updateOne(
                { _id: req.user._id },
                { $inc: { scanCount: 1 }, $set: { lastUsedAt: new Date() } }
            ).exec();
        }

        if (!checkedInBooking) {
            return res.status(200).json(
                new ApiResponse(
                    200,
                    {
                        verified: false,
                        outcome: "ALREADY_CHECKED_IN",
                        decrypted: claims,
                        booking: buildBookingSummary(booking),
                        eventDayInfo,
                    },
                    "This ticket was just checked in on another scan."
                )
            );
        }

        return res.status(200).json(
            new ApiResponse(
                200,
                {
                    verified: true,
                    outcome: "CHECKED_IN",
                    decrypted: claims,
                    booking: buildBookingSummary(checkedInBooking),
                    eventDayInfo,
                },
                "Ticket verified & attendee checked in!"
            )
        );
    } catch (error) {
        next(error);
    }
};

/* DOWNLOAD TICKET */
export const downloadTicket = async (req, res, next) => {
    try {
        if (!isStrictObjectId(req.params.id)) {
            throw new ApiError(400, "Invalid booking ID");
        }

        const booking = await Booking.findById(req.params.id).populate("event");
        if (!booking) {
            return res.status(404).json(new ApiResponse(404, null, "Booking not found"));
        }

        const currentUserId = req.user._id.toString();
        const isOwner = booking.user.toString() === currentUserId;
        const isOrganizer = booking.organizer.toString() === currentUserId;
        const isAdmin =
            req.user.role === "headAdmin" ||
            (await checkUserPermission(req.user, "bookings_manage"));

        if (!isOwner && !isOrganizer && !isAdmin) {
            return res.status(403).json(new ApiResponse(403, null, "Not authorized to access this ticket"));
        }

        let pdfPath = booking.ticketPdf;
        if (!pdfPath || !fs.existsSync(pdfPath) || !booking.qrToken) {
            await ensureBookingEncryptedQr(booking, booking.event);
            pdfPath = await generateTicketPdf(booking, booking.event);
            booking.ticketPdf = pdfPath;
            await booking.save();
        }

        if (fs.existsSync(pdfPath)) {
            const ext = path.extname(pdfPath).toLowerCase();
            const contentType = ext === ".pdf" ? "application/pdf" : "text/html";
            res.setHeader("Content-Type", contentType);
            res.setHeader(
                "Content-Disposition",
                `attachment; filename=ticket-${booking._id}${ext}`
            );
            const stream = fs.createReadStream(pdfPath);
            return stream.pipe(res);
        }

        return res.status(500).json(new ApiResponse(500, null, "Ticket file unavailable"));
    } catch (error) {
        next(error);
    }
};

/**
 * ADMIN: Backfill historicalSnapshot for existing bookings that were created
 * before snapshot-at-creation was implemented.
 *
 * Logic:
 * - Find bookings where historicalSnapshot.title is missing/empty.
 * - For each, load the referenced Event (if it still exists and is not deleted).
 * - Build the snapshot using createHistoricalSnapshot() and persist it.
 * - Bookings whose event no longer exists: leave alone (no invented data).
 *
 * Idempotent — safe to run multiple times.
 */
export const backfillEventSnapshots = async (req, res, next) => {
    try {
        // Find bookings with no snapshot title (unpopulated .event ObjectId only)
        const bookingsNeedingSnapshot = await Booking.find({
            $or: [
                { "historicalSnapshot.title": { $exists: false } },
                { "historicalSnapshot.title": null },
                { "historicalSnapshot.title": "" },
            ],
        }).select("_id event historicalSnapshot").lean();

        let backfilled = 0;
        let skippedDeleted = 0;
        let skippedAlready = 0;

        for (const b of bookingsNeedingSnapshot) {
            if (!b.event) {
                skippedDeleted++;
                continue;
            }
            const event = await Event.findById(b.event).select(
                "title date startTime durationHours timezone currency location images locationName isDeleted"
            );
            if (!event || event.isDeleted) {
                // Event gone — do NOT invent data; leave snapshot empty.
                skippedDeleted++;
                continue;
            }
            const snapshot = createHistoricalSnapshot(event);
            await Booking.updateOne(
                { _id: b._id },
                { $set: { historicalSnapshot: snapshot } }
            );
            backfilled++;
        }

        return res.status(200).json(
            new ApiResponse(
                200,
                { backfilled, skippedDeleted, skippedAlready, total: bookingsNeedingSnapshot.length },
                `Backfill complete. ${backfilled} snapshot(s) written.`
            )
        );
    } catch (error) {
        next(error);
    }
};