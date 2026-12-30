import mongoose from "mongoose";
import Event from "../models/Event.js";
import EventWaitlist from "../models/EventWaitlist.js";
import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { sendNotification } from "../services/notification.service.js";
import sendEmail from "../utils/sendEmail.js";
import { checkUserPermission } from "../middleware/permission.middleware.js";
import { resolveValidObjectId } from "../utils/objectId.js";
import { escapeHtml } from "../utils/sanitizeHtml.js";

async function findEventByIdentifier(identifier) {
    const validId = resolveValidObjectId(identifier);
    const event = validId
        ? await Event.findOne({ _id: new mongoose.Types.ObjectId(validId), isDeleted: false })
        : await Event.findOne({ slug: String(identifier || "").trim(), isDeleted: false });
    if (!event) throw new ApiError(404, "Event not found");
    return event;
}

/**
 * GET /api/events/:id/waitlist/status
 * Public/optional-auth: waitlist queue counts + authenticated user's positions.
 */
export const getWaitlistStatus = async (req, res, next) => {
    try {
        const event = await findEventByIdentifier(req.params.id);

        const activeCounts = await EventWaitlist.aggregate([
            {
                $match: {
                    event: event._id,
                    status: { $in: ["waiting", "notified"] },
                },
            },
            {
                $group: {
                    _id: "$ticketName",
                    count: { $sum: 1 },
                },
            },
        ]);

        const countsByTicket = {};
        activeCounts.forEach((row) => {
            countsByTicket[row._id] = row.count;
        });

        let myEntries = [];
        if (req.user?._id) {
            myEntries = await EventWaitlist.find({
                event: event._id,
                user: req.user._id,
                status: { $in: ["waiting", "notified"] },
            })
                .sort({ createdAt: 1 })
                .lean();
        }

        const ticketAvailability = (event.tickets || []).map((t) => {
            const remaining = Math.max(0, Number(t.quantity || 0) - Number(t.sold || 0));
            return {
                ticketName: t.name,
                remaining,
                soldOut: remaining <= 0,
                waitlistCount: countsByTicket[t.name] || 0,
            };
        });

        return res.status(200).json(
            new ApiResponse(
                200,
                {
                    allowWaitList: Boolean(event.allowWaitList),
                    countsByTicket,
                    ticketAvailability,
                    myEntries,
                },
                "Waitlist status retrieved successfully"
            )
        );
    } catch (error) {
        next(error);
    }
};

/**
 * POST /api/events/:id/waitlist
 * Join the waitlist queue when a ticket tier is sold out and allowWaitList is enabled.
 */
export const joinWaitlist = async (req, res, next) => {
    try {
        const event = await findEventByIdentifier(req.params.id);
        const organizerId = event.organizer?._id || event.organizer;
        if (organizerId && req.user?._id && String(organizerId) === String(req.user._id)) {
            throw new ApiError(403, "Organizers cannot join the waitlist for their own events");
        }
        if (!event.allowWaitList) {
            throw new ApiError(400, "Waitlist is not enabled for this event");
        }

        const requestedTicket = String(req.body?.ticketName || "").trim();
        const quantity = Math.min(10, Math.max(1, Number(req.body?.quantity) || 1));

        const ticket = (event.tickets || []).find((t) => t.name === requestedTicket);
        if (!ticket) {
            throw new ApiError(400, "Selected ticket tier was not found for this event");
        }

        const remaining = Math.max(0, Number(ticket.quantity || 0) - Number(ticket.sold || 0));
        if (remaining > 0) {
            throw new ApiError(
                400,
                `${ticket.name} still has ${remaining} ticket(s) available — please book directly.`
            );
        }

        const existing = await EventWaitlist.findOne({
            event: event._id,
            user: req.user._id,
            ticketName: ticket.name,
            status: { $in: ["waiting", "notified"] },
        });
        if (existing) {
            return res.status(200).json(
                new ApiResponse(
                    200,
                    { entry: existing, alreadyJoined: true },
                    `You are already #${existing.position} on the waitlist for ${ticket.name}.`
                )
            );
        }

        const latest = await EventWaitlist.findOne({
            event: event._id,
            ticketName: ticket.name,
        })
            .sort({ position: -1 })
            .select("position")
            .lean();

        const nextPosition = (latest?.position || 0) + 1;
        const fullName = `${req.user.profile?.firstName || ""} ${req.user.profile?.lastName || ""}`.trim();

        const entry = await EventWaitlist.create({
            event: event._id,
            user: req.user._id,
            ticketName: ticket.name,
            quantity,
            name: fullName || req.user.userId || "Attendee",
            email: req.user.email || "",
            position: nextPosition,
            status: "waiting",
        });

        await sendNotification({
            recipient: req.user._id,
            sender: req.user._id,
            type: "system",
            title: `Joined Waitlist: ${event.title}`,
            message: `You are #${nextPosition} in line for "${ticket.name}" (${quantity} ticket${quantity > 1 ? "s" : ""}). We will notify you immediately if seats become available.`,
            data: { eventId: event._id, ticketName: ticket.name, position: nextPosition },
        }).catch(() => {});

        return res.status(201).json(
            new ApiResponse(
                201,
                { entry, alreadyJoined: false },
                `Added to waitlist at position #${nextPosition}`
            )
        );
    } catch (error) {
        if (error.code === 11000) {
            return next(new ApiError(409, "You are already on the waitlist for this ticket tier"));
        }
        next(error);
    }
};

/**
 * DELETE /api/events/:id/waitlist
 * Leave the waitlist for an event/ticket tier.
 */
export const leaveWaitlist = async (req, res, next) => {
    try {
        const event = await findEventByIdentifier(req.params.id);
        const ticketName = req.body?.ticketName || req.query?.ticketName;

        const query = {
            event: event._id,
            user: req.user._id,
            status: { $in: ["waiting", "notified"] },
            ...(ticketName ? { ticketName: String(ticketName).trim() } : {}),
        };

        const result = await EventWaitlist.updateMany(query, { $set: { status: "left" } });
        if (!result.modifiedCount) {
            throw new ApiError(404, "No active waitlist entry found to leave");
        }

        return res.status(200).json(
            new ApiResponse(200, { removedCount: result.modifiedCount }, "Removed from waitlist successfully")
        );
    } catch (error) {
        next(error);
    }
};

/**
 * GET /api/events/:id/waitlist
 * Organizer/Admin: view all waiting/notified entries for an event.
 */
export const getEventWaitlist = async (req, res, next) => {
    try {
        const event = await findEventByIdentifier(req.params.id);
        const isOrganizer = String(event.organizer) === String(req.user._id);
        const isAdmin =
            req.user.role === "headAdmin" || (await checkUserPermission(req.user, "bookings_manage"));
        if (!isOrganizer && !isAdmin) {
            throw new ApiError(403, "Not authorized to view waitlist for this event");
        }

        const entries = await EventWaitlist.find({
            event: event._id,
            status: { $in: ["waiting", "notified", "converted"] },
        })
            .populate("user", "profile.firstName profile.lastName email userId")
            .sort({ ticketName: 1, position: 1, createdAt: 1 })
            .lean();

        return res.status(200).json(
            new ApiResponse(200, { waitlist: entries }, "Event waitlist fetched successfully")
        );
    } catch (error) {
        next(error);
    }
};

/**
 * Promotes the next waiting attendees in FIFO order when tickets become available (e.g., cancellation).
 */
export const promoteWaitlistForTicket = async (eventId, ticketName, freedQty = 1) => {
    try {
        const event = await Event.findById(eventId).select("_id title slug allowWaitList tickets");
        if (!event || !event.allowWaitList) return [];

        const tier = (event.tickets || []).find((t) => t.name === ticketName);
        if (!tier) return [];

        let available = Math.max(0, Number(tier.quantity || 0) - Number(tier.sold || 0));
        if (available <= 0 && freedQty > 0) available = freedQty;
        if (available <= 0) return [];

        const waitingList = await EventWaitlist.find({
            event: event._id,
            ticketName,
            status: "waiting",
        }).sort({ position: 1, createdAt: 1 });

        const promoted = [];
        for (const entry of waitingList) {
            if (available <= 0) break;
            if ((entry.quantity || 1) > available) continue;

            entry.status = "notified";
            entry.notifiedAt = new Date();
            entry.expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
            await entry.save();

            available -= entry.quantity || 1;
            promoted.push(entry);

            await sendNotification({
                recipient: entry.user,
                type: "system",
                title: `Waitlist Spot Opened: ${event.title}`,
                message: `Good news! ${entry.quantity} "${ticketName}" ticket(s) for "${event.title}" are now available. Book within 24 hours to claim your spot.`,
                action: {
                    type: "internal-navigation",
                    destination: `/events/${event.slug || event._id}`,
                },
                data: {
                    eventId: event._id,
                    ticketName,
                    waitlistId: entry._id,
                },
            }).catch(() => {});

            if (entry.email) {
                const subj = `Tickets Available Now: ${event.title}`;
                const txt = `Hi ${entry.name || "Attendee"}, a ticket just opened up for ${event.title} (${ticketName} x ${entry.quantity}). Visit the event page within 24 hours to complete your booking.`;
                const html = `<p>Hi ${escapeHtml(entry.name || "Attendee")},</p><p>A ticket just opened up for <strong>${escapeHtml(event.title)}</strong> (${escapeHtml(ticketName)} &times; ${escapeHtml(entry.quantity)}). Visit the event page within 24 hours to complete your booking.</p>`;
                sendEmail(entry.email, subj, txt, { html }).catch(() => {});
            }
        }

        return promoted;
    } catch (err) {
        console.warn("Waitlist promotion non-blocking warning:", err?.message || err);
        return [];
    }
};
