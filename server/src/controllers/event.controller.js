import crypto from "crypto";
import mongoose from "mongoose";
import Category from "../models/Category.js";
import Event, { computeAverageRating } from "../models/Event.js";
import User from "../models/User.js";
import Booking from "../models/Booking.js";
import { geocodeLocation } from "../services/geocoding.service.js";
import { sendNotification } from "../services/notification.service.js";
import sendEmail from "../utils/sendEmail.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { ApiError } from "../utils/ApiError.js";
import { isStrictObjectId, resolveValidObjectId } from "../utils/objectId.js";
import { escapeHtml, sanitizeHttpUrl } from "../utils/sanitizeHtml.js";
import { computeCanonicalEventTimestamps } from "../utils/eventLifecycle.js";
import { checkAnyUserPermission } from "../middleware/permission.middleware.js";
import { getExchangeRates, refreshExchangeRates } from "../services/currency.service.js";

function escapeRegex(value) {
    return String(value || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function normalizeEventCurrencyMeta(ev) {
    if (!ev) return ev;
    const obj = typeof ev.toObject === "function" ? ev.toObject() : { ...ev };
    if (Array.isArray(obj.reviews) && obj.reviews.length > 0) {
        obj.rating = computeAverageRating(obj.reviews);
    }
    const resolvedCurr = String(
        obj.originalCurrency || obj.currency || obj.tickets?.[0]?.originalCurrency || obj.tickets?.[0]?.currency || "INR"
    ).toUpperCase();
    obj.originalCurrency = resolvedCurr;
    obj.currency = resolvedCurr;
    obj.currencyRateMode = obj.currencyRateMode === "fixed" ? "fixed" : "live";
    if (Array.isArray(obj.tickets)) {
        obj.tickets = obj.tickets.map((t) => ({
            ...t,
            originalCurrency: String(t.originalCurrency || t.currency || resolvedCurr).toUpperCase(),
            currency: String(t.currency || t.originalCurrency || resolvedCurr).toUpperCase(),
        }));
    }
    return obj;
}

function formatOrdinalEdition(num) {
    const n = Math.max(1, Number(num) || 1);
    const mod100 = n % 100;
    if (mod100 >= 11 && mod100 <= 13) return `${n}th Edition`;
    const mod10 = n % 10;
    if (mod10 === 1) return `${n}st Edition`;
    if (mod10 === 2) return `${n}nd Edition`;
    if (mod10 === 3) return `${n}rd Edition`;
    return `${n}th Edition`;
}

function resolveEventQueryByParam(rawParam) {
    const param = String(rawParam || "").trim();
    const validId = resolveValidObjectId(param);
    return validId
        ? { _id: validId, isDeleted: false }
        : { slug: param, isDeleted: false };
}

function handleUnexpectedEventError(error, res, next, devFallbackPrefix) {
    if (typeof next === "function") {
        return next(error);
    }
    const isProd = process.env.NODE_ENV === "production";
    const message = isProd ? "Internal server error" : `${devFallbackPrefix}: ${error.message}`;
    return res.status(500).json(new ApiResponse(500, null, message));
}

function isUserInvitedToEvent(event, user) {
    if (!event || !user || !Array.isArray(event.invitations)) return false;
    const uid = user._id ? String(user._id) : null;
    const uEmail = user.email ? String(user.email).trim().toLowerCase() : null;
    return event.invitations.some(
        (inv) =>
            (uid && inv.user && String(inv.user) === uid) ||
            (uEmail && inv.email && String(inv.email).toLowerCase() === uEmail)
    );
}

function formatEventRouteSegment(event) {
    if (!event?._id) return "";
    return event.slug ? `${event.slug}--${event._id}` : String(event._id);
}

/**
 * =========================================================
 * CREATE EVENT (Organizer only)
 * Status will always be "pending" initially
 * =========================================================
 */
export const createEvent = async (req, res, next) => {
    try {
        const {
            title,
            description,
            categories,
            tags,
            eventType,
            date,
            startTime,
            durationHours,
            location,
            images,
            tickets,
            capacity,
            allowWaitList,
            highlights,
            schedule,
            policies,
            parentEvent,
            seriesId: requestedSeriesId,
            editionNumber: requestedEditionNumber,
            editionLabel: requestedEditionLabel,
        } = req.body;

        // Mandatory image validation
        if (!images?.cover || !images?.card) {
            return res.status(400).json({
                message: "Cover image and card image are mandatory",
            });
        }

        // Ticket validation
        if (!tickets || tickets.length === 0) {
            return res.status(400).json({
                message: "At least one ticket type is required",
            });
        }

        let coordinates = null;

        if (location?.mode !== "online" && location?.physical?.venueSnapshot) {
            const geoResult = await geocodeLocation(location.physical.venueSnapshot);
            coordinates = geoResult?.coordinates || null;
        }

        const organizerUser = await User.findById(req.user._id).select("settings.preferences organizerProfile.payoutPreferences");
        const eventTimezone = req.body.timezone || organizerUser?.settings?.preferences?.timezone || "Asia/Kolkata";
        const eventCurrency = String(
            req.body.originalCurrency || req.body.currency || organizerUser?.settings?.preferences?.currency || "INR"
        ).trim().toUpperCase();
        const currencyRateMode = req.body.currencyRateMode === "fixed" ? "fixed" : "live";

        let lockedExchangeRates = null;
        let exchangeRatesLockedAt = null;
        if (currencyRateMode === "fixed") {
            const incomingRates = req.body.lockedExchangeRates;
            if (incomingRates && typeof incomingRates === "object" && Object.keys(incomingRates).length > 0) {
                lockedExchangeRates = incomingRates;
            } else {
                const liveRates = await refreshExchangeRates().catch(() => getExchangeRates());
                lockedExchangeRates = liveRates?.rates || getExchangeRates().rates;
            }
            exchangeRatesLockedAt = new Date();
        }

        const { startsAt, endsAt } = computeCanonicalEventTimestamps(
            date,
            startTime,
            eventTimezone,
            durationHours
        );

        const normalizedTickets = Array.isArray(tickets)
            ? tickets.map((t) => {
                  const tCurr = String(t.originalCurrency || t.currency || eventCurrency).trim().toUpperCase();
                  return {
                      ...t,
                      currency: tCurr,
                      originalCurrency: tCurr,
                  };
              })
            : [];

        const payoutConfig = req.body.payoutConfig && typeof req.body.payoutConfig === "object"
            ? {
                  useDefaultMethod: req.body.payoutConfig.useDefaultMethod !== false,
                  primaryMethod: ["bank", "upi", "razorpay_linked"].includes(req.body.payoutConfig.primaryMethod)
                      ? req.body.payoutConfig.primaryMethod
                      : organizerUser?.organizerProfile?.payoutPreferences?.primaryMethod || "bank",
                  bank: req.body.payoutConfig.bank || organizerUser?.organizerProfile?.payoutPreferences?.bank || {},
                  upi: req.body.payoutConfig.upi || organizerUser?.organizerProfile?.payoutPreferences?.upi || {},
                  payoutSchedule: ["after_event", "during_event", "per_booking"].includes(req.body.payoutConfig.payoutSchedule)
                      ? req.body.payoutConfig.payoutSchedule
                      : organizerUser?.organizerProfile?.payoutPreferences?.payoutSchedule || "after_event",
                  duringEventAdvancePercent: Math.min(
                      90,
                      Math.max(
                          10,
                          Number(
                              req.body.payoutConfig.duringEventAdvancePercent ??
                                  organizerUser?.organizerProfile?.payoutPreferences?.duringEventAdvancePercent ??
                                  50
                          ) || 50
                      )
                  ),
                  platformFeePercent: Number(req.body.payoutConfig.platformFeePercent ?? 10) || 10,
              }
            : undefined;

        // Resolve recurring series / edition metadata
        let resolvedSeriesId = requestedSeriesId ? String(requestedSeriesId).trim() : "";
        let resolvedEditionNumber = Math.max(1, Number(requestedEditionNumber) || 1);
        let resolvedParentEventId = null;

        if (parentEvent && isStrictObjectId(parentEvent)) {
            const parentDoc = await Event.findOne({ _id: parentEvent, isDeleted: false });
            if (parentDoc) {
                resolvedParentEventId = parentDoc._id;
                resolvedSeriesId = parentDoc.seriesId || String(parentDoc._id);
                if (!parentDoc.seriesId) {
                    parentDoc.seriesId = resolvedSeriesId;
                    parentDoc.editionNumber = parentDoc.editionNumber || 1;
                    parentDoc.editionLabel = parentDoc.editionLabel || formatOrdinalEdition(parentDoc.editionNumber);
                    await parentDoc.save();
                }
                const siblings = await Event.find({ seriesId: resolvedSeriesId, isDeleted: false })
                    .select("editionNumber")
                    .lean();
                const maxEdition = siblings.reduce((m, s) => Math.max(m, Number(s.editionNumber) || 1), 1);
                resolvedEditionNumber = requestedEditionNumber
                    ? Math.max(1, Number(requestedEditionNumber))
                    : maxEdition + 1;
            }
        }

        const resolvedEditionLabel =
            (typeof requestedEditionLabel === "string" && requestedEditionLabel.trim()) ||
            formatOrdinalEdition(resolvedEditionNumber);

        const event = await Event.create({
            title,
            description,
            categories,
            tags,
            eventType,
            date,
            startTime,
            durationHours,
            timezone: eventTimezone,
            currency: eventCurrency,
            originalCurrency: eventCurrency,
            currencyRateMode,
            ...(lockedExchangeRates ? { lockedExchangeRates, exchangeRatesLockedAt } : {}),
            ...(payoutConfig ? { payoutConfig } : {}),
            startsAt,
            endsAt,
            location: {
                ...location,
                physical: location?.physical
                    ? {
                        ...location.physical,
                        venueSnapshot: {
                            ...location.physical.venueSnapshot,
                            coordinates,
                        },
                    }
                    : undefined,
            },
            images,
            tickets: normalizedTickets,
            capacity,
            allowWaitList,
            highlights,
            schedule,
            policies,
            ...(resolvedSeriesId ? { seriesId: resolvedSeriesId } : {}),
            editionNumber: resolvedEditionNumber,
            editionLabel: resolvedEditionLabel,
            parentEvent: resolvedParentEventId,
            organizer: req.user._id,
            organizerSnapshot: {
                name: `${req.user.profile?.firstName || ""} ${req.user.profile?.lastName || ""}`.trim(),
                bio: req.user.profile?.bio || "",
                website: req.user.organizerProfile?.businessInfo?.website || "",
            },
        });

        // Notify admins asynchronously about new event awaiting review
        User.find({ role: { $in: ["admin", "headAdmin"] } }).select("_id").then(admins => {
            admins.forEach(admin => {
                sendNotification({
                    recipient: admin._id,
                    sender: req.user._id,
                    type: "event_created",
                    title: "New Event Pending Approval",
                    message: `Event "${event.title}" was submitted by ${req.user.profile?.firstName || "an organizer"} and needs review.`,
                    data: { eventId: event._id, slug: event.slug, title: event.title },
                }).catch(() => {});
            });
        }).catch(() => {});

        return res.status(201).json(
            new ApiResponse(
                201,
                { event },
                "Event created successfully and sent for admin approval"
            )
        );
    } catch (error) {
        return handleUnexpectedEventError(error, res, next, "Failed to create event");
    }
};

/**
 * =========================================================
 * GET ALL APPROVED PUBLIC EVENTS (Events Page)
 * Supports search, category, location & sorting
 * =========================================================
 */
export const getApprovedEvents = async (req, res, next) => {
    try {
        let {
            search,
            dateFrom,
            dateTo,
            category,
            tag,
            location,
            sortBy = "date",
            order = "asc",
            page = 1,
            limit = 12,
            myEvents,
            allEvents,
            upcoming,
            upcomingOnly,
            includePast,
            status,
        } = req.query;

        // 🔒 HARD SANITIZATION
        search = typeof search === "string" ? search.trim() : "";
        location = typeof location === "string" ? location.trim() : "";
        page = Math.max(1, Number(page) || 1);
        limit = Math.min(100, Math.max(1, Number(limit) || 12));

        const query = { isDeleted: false };

        // 🔐 ROLE & PERMISSION-SPECIFIC EVENT ACCESS (Server-Enforced)
        const canViewOwnEvents =
            req.user?._id &&
            (await checkAnyUserPermission(req.user, ["events_create", "events_edit", "events_delete"]));
        const canViewAllPlatformEvents =
            req.user?._id &&
            (await checkAnyUserPermission(req.user, ["events_manage", "events_approve"]));

        if (myEvents === "true" && canViewOwnEvents) {
            // Organizer / authorized creator requesting their own events (including draft, pending, approved, private)
            query.organizer = req.user._id;
            if (status && ["pending", "approved", "rejected"].includes(status)) {
                query.approvalStatus = status;
            }
        } else if (allEvents === "true" && canViewAllPlatformEvents) {
            // Authorized reviewer requesting all events without status restriction
            // isDeleted: false is already set
            if (status && ["pending", "approved", "rejected"].includes(status)) {
                query.approvalStatus = status;
            }
        } else {
            // Default visibility: public approved events only
            query.approvalStatus = "approved";
            query.eventType = "public";
        }

        // 🔍 RESILIENT TEXT & REGEX SEARCH
        if (search !== "") {
            const searchRegex = new RegExp(escapeRegex(search), "i");
            query.$or = [
                { title: searchRegex },
                { description: searchRegex },
                { tags: searchRegex },
            ];
        }

        // 📅 UPCOMING & DATE RANGE FILTERS
        const filterUpcoming =
            upcoming === "true" ||
            upcomingOnly === "true" ||
            includePast === "false";
        if (filterUpcoming) {
            const now = new Date();
            const startOfToday = new Date(now);
            startOfToday.setUTCHours(0, 0, 0, 0);
            query.$and = [
                ...(query.$and || []),
                {
                    $or: [
                        { startsAt: { $gte: now } },
                        { startsAt: null, date: { $gte: startOfToday } },
                    ],
                },
            ];
        }

        if (dateFrom || dateTo) {
            const dateRange = {};
            if (dateFrom) {
                const parsedFrom = new Date(dateFrom);
                if (!isNaN(parsedFrom.getTime())) {
                    dateRange.$gte = parsedFrom;
                }
            }
            if (dateTo) {
                const parsedTo = new Date(dateTo);
                if (!isNaN(parsedTo.getTime())) {
                    if (/^\d{4}-\d{2}-\d{2}$/.test(String(dateTo).trim())) {
                        parsedTo.setUTCHours(23, 59, 59, 999);
                    } else {
                        parsedTo.setHours(23, 59, 59, 999);
                    }
                    dateRange.$lte = parsedTo;
                }
            }
            if (Object.keys(dateRange).length > 0) {
                query.date = dateRange;
            }
        }

        // 🏷️ CATEGORY RESOLUTION (Supports Slug, Name, or ObjectId)
        if (category && category !== "all" && category !== "All") {
            if (isStrictObjectId(category)) {
                query.categories = category;
            } else {
                const escapedCategory = escapeRegex(category);
                const foundCategory = await Category.findOne({
                    $or: [
                        { slug: category },
                        { name: { $regex: new RegExp(`^${escapedCategory}$`, "i") } },
                    ],
                }).select("_id");

                if (foundCategory) {
                    query.categories = foundCategory._id;
                } else {
                    // Match category string directly if stored as string array
                    query.categories = category;
                }
            }
        }

        // 🏷️ TAG FILTER
        if (tag && tag !== "all" && tag !== "All") {
            query.tags = new RegExp(`^${escapeRegex(tag.trim())}$`, "i");
        }

        // 📍 LOCATION FILTER
        if (location !== "") {
            const locRegex = new RegExp(escapeRegex(location), "i");
            const locationConditions = [
                { "location.physical.venueSnapshot.city": locRegex },
                { "location.physical.venueSnapshot.state": locRegex },
                { "location.physical.venueSnapshot.address": locRegex },
                { "location.physical.venueSnapshot.name": locRegex },
                { "venue.name": locRegex },
                { "venue.address": locRegex },
            ];

            if (query.$or) {
                query.$and = [{ $or: query.$or }, { $or: locationConditions }];
                delete query.$or;
            } else {
                query.$or = locationConditions;
            }
        }

        // ⚡ DYNAMIC SORTING
        const sortDirection = order === "desc" ? -1 : 1;
        let sort = {};
        if (sortBy === "price") {
            sort = { "tickets.price": sortDirection, date: 1 };
        } else if (sortBy === "popularity" || sortBy === "popular") {
            sort = { bookingsCount: sortDirection, date: 1 };
        } else if (sortBy === "title") {
            sort = { title: sortDirection };
        } else {
            sort = { date: sortDirection };
        }

        const events = await Event.find(query)
            .sort(sort)
            .skip((page - 1) * limit)
            .limit(limit)
            .select("-isDeleted")
            .populate("categories", "name slug")
            .populate("organizer", "profile.firstName profile.lastName email role");

        const total = await Event.countDocuments(query);
        const pageCount = Math.ceil(total / limit);

        return res.status(200).json(
            new ApiResponse(
                200,
                {
                    events: events.map(normalizeEventCurrencyMeta),
                    pagination: {
                        total,
                        page,
                        pageCount,
                        limit,
                    },
                },
                "Events fetched successfully"
            )
        );
    } catch (error) {
        return handleUnexpectedEventError(error, res, next, "Failed to fetch events");
    }
};

export const getBaseEventFilters = async (req, res, next) => {
    try {
        const events = await Event.find({
            approvalStatus: "approved",
            eventType: "public",
            isDeleted: false,
        })
            .select("location categories tags")
            .populate("categories", "name slug");

        const tags = await Event.distinct("tags", {
            approvalStatus: "approved",
            eventType: "public",
            isDeleted: false,
        });

        res.json({
            locations: [...new Set(events.map(e => e.location?.physical?.venueSnapshot?.city).filter(Boolean))],
            categories: [
                ...new Map(
                    events.flatMap(e => e.categories || [])
                        .filter(Boolean)
                        .map(c => [c.slug || c._id, typeof c === "object" ? c : { _id: c, name: c, slug: c }])
                ).values(),
            ],
            tags: tags.filter(Boolean),
        });
    } catch (error) {
        return handleUnexpectedEventError(error, res, next, "Failed to fetch event filters");
    }
};

export const getEventTags = async (req, res, next) => {
    try {
        const tags = await Event.distinct("tags", {
            approvalStatus: "approved",
            eventType: "public",
            isDeleted: false,
        });
        return res.status(200).json(
            new ApiResponse(200, { tags: tags.filter(Boolean) }, "Tags fetched successfully")
        );
    } catch (error) {
        return handleUnexpectedEventError(error, res, next, "Failed to fetch tags");
    }
};

export const getFeaturedEvents = async (req, res, next) => {
    try {
        const events = await Event.find({
            eventType: "public",
            approvalStatus: "approved",
            isDeleted: false,
        })
            .sort({ bookingsCount: -1, viewCount: -1, date: 1 })
            .limit(3)
            .select("-isDeleted")
            .populate("categories", "name slug")
            .populate("organizer", "profile.firstName profile.lastName email role");

        return res.status(200).json(
            new ApiResponse(200, { events: events.map(normalizeEventCurrencyMeta), count: events.length }, "Featured events fetched successfully")
        );
    } catch (error) {
        return handleUnexpectedEventError(error, res, next, "Failed to fetch featured events");
    }
};

export const getUpcomingEvents = async (req, res, next) => {
    try {
        const { category, limit = 6 } = req.query;
        const now = new Date();
        const startOfToday = new Date(now);
        startOfToday.setUTCHours(0, 0, 0, 0);
        const query = {
            eventType: "public",
            approvalStatus: "approved",
            isDeleted: false,
            $or: [
                { startsAt: { $gte: now } },
                { startsAt: null, date: { $gte: startOfToday } },
            ],
        };

        if (category && category !== "all" && category !== "All") {
            if (isStrictObjectId(category)) {
                query.categories = category;
            } else {
                const escapedCategory = escapeRegex(category);
                const foundCategory = await Category.findOne({
                    $or: [
                        { slug: category },
                        { name: { $regex: new RegExp(`^${escapedCategory}$`, "i") } },
                    ],
                }).select("_id");
                if (foundCategory) {
                    query.categories = foundCategory._id;
                } else {
                    query.categories = category;
                }
            }
        }

        const events = await Event.find(query)
            .sort({ date: 1 })
            .limit(Number(limit) || 6)
            .select("-isDeleted")
            .populate("categories", "name slug")
            .populate("organizer", "profile.firstName profile.lastName email role");

        return res.status(200).json(
            new ApiResponse(200, { events: events.map(normalizeEventCurrencyMeta), count: events.length }, "Upcoming events fetched successfully")
        );
    } catch (error) {
        return handleUnexpectedEventError(error, res, next, "Failed to fetch upcoming events");
    }
};

export const getDependentEventFilters = async (req, res, next) => {
    try {
        const { category, location, search } = req.query;

        const baseQuery = {
            approvalStatus: "approved",
            eventType: "public",
            isDeleted: false,
        };

        if (search && typeof search === "string" && search.trim()) {
            baseQuery.$text = { $search: search.trim() };
        }

        let categories = [];
        let locations = [];

        // Category selected → update locations only
        if (category && typeof category === "string" && category.trim()) {
            const cat = await Category.findOne({ slug: category.trim() }).select("_id");
            if (cat) {
                const events = await Event.find({
                    ...baseQuery,
                    categories: cat._id,
                }).select("location");

                locations = [
                    ...new Set(
                        events
                            .map((e) => e.location?.physical?.venueSnapshot?.city)
                            .filter(Boolean)
                    ),
                ];
            }
        }

        // Location selected → update categories only
        if (location && typeof location === "string" && location.trim()) {
            const events = await Event.find({
                ...baseQuery,
                "location.physical.venueSnapshot.city": {
                    $regex: escapeRegex(location.trim()),
                    $options: "i",
                },
            })
                .select("categories")
                .populate("categories", "name slug");

            categories = [
                ...new Map(
                    events
                        .flatMap((e) => e.categories || [])
                        .filter((c) => c && c.slug)
                        .map((c) => [c.slug, c])
                ).values(),
            ];
        }

        return res.json({ categories, locations });
    } catch (error) {
        return handleUnexpectedEventError(error, res, next, "Failed to fetch dependent event filters");
    }
};

/**
 * =========================================================
 * GET SINGLE EVENT DETAILS (Event Details Page)
 * Public approved OR private if organizer/admin/invited user owns/accesses it
 * Attaches visible recurring series editions & moderates taken-down reviews
 * =========================================================
 */
export const getEventById = async (req, res, next) => {
    try {
        const query = resolveEventQueryByParam(req.params.id);

        const event = await Event.findOne(query)
            .populate("categories", "name slug icon")
            .populate("organizer", "profile.firstName profile.lastName profile.avatar email organizerProfile userId");

        if (!event) {
            return res.status(404).json(
                new ApiResponse(404, null, "Event not found")
            );
        }

        const currentUserId = req.user?._id?.toString() || req.user?.id;
        const isOrganizer = Boolean(currentUserId && event.organizer?._id?.toString() === currentUserId);
        const isAuthorizedReviewer = Boolean(
            req.user && (await checkAnyUserPermission(req.user, ["events_manage", "events_approve"]))
        );
        const isInvitedPrivateGuest =
            event.eventType === "private" &&
            event.approvalStatus === "approved" &&
            isUserInvitedToEvent(event, req.user);

        const isPublicApproved = event.eventType === "public" && event.approvalStatus === "approved";

        if (!isPublicApproved && !isOrganizer && !isAuthorizedReviewer && !isInvitedPrivateGuest) {
            return res.status(403).json(
                new ApiResponse(403, null, "You are not authorized to view this event")
            );
        }

        if (isPublicApproved) {
            Event.findByIdAndUpdate(event._id, { $inc: { viewCount: 1 } }).exec();
        }

        const eventObj = event.toObject();

        // Hide taken-down reviews for regular viewers; expose moderation state for authorized admins
        const rawReviews = Array.isArray(eventObj.reviews) ? eventObj.reviews : [];
        eventObj.reviews = isAuthorizedReviewer
            ? rawReviews
            : rawReviews.filter((r) => !r?.isTakenDown);

        // Only expose invitation list to organizer / admin
        if (!isOrganizer && !isAuthorizedReviewer) {
            delete eventObj.invitations;
        }

        // Load sibling editions when part of a recurring series
        let editions = [];
        const seriesKey = event.seriesId || String(event._id);
        const editionQuery = {
            isDeleted: false,
            $or: [{ seriesId: seriesKey }, { parentEvent: event._id }, { _id: event.parentEvent }],
        };
        if (!isOrganizer && !isAuthorizedReviewer) {
            editionQuery.approvalStatus = "approved";
        }
        const siblingDocs = await Event.find(editionQuery)
            .sort({ editionNumber: 1, date: 1 })
            .select("_id title slug date startTime editionNumber editionLabel approvalStatus eventType seriesId invitations")
            .lean();

        const visibleSiblings = siblingDocs.filter((sib) => {
            if (isOrganizer || isAuthorizedReviewer) return true;
            if (sib.eventType === "public" && sib.approvalStatus === "approved") return true;
            return sib.eventType === "private" && isUserInvitedToEvent(sib, req.user);
        });

        if (visibleSiblings.length > 0) {
            editions = visibleSiblings.map((sib) => ({
                _id: sib._id,
                title: sib.title,
                slug: sib.slug,
                date: sib.date,
                startTime: sib.startTime,
                editionNumber: sib.editionNumber || 1,
                editionLabel: sib.editionLabel || formatOrdinalEdition(sib.editionNumber || 1),
                approvalStatus: sib.approvalStatus,
                eventType: sib.eventType,
            }));
        }

        eventObj.editionNumber = eventObj.editionNumber || 1;
        eventObj.editionLabel = eventObj.editionLabel || formatOrdinalEdition(eventObj.editionNumber);
        eventObj.editions = editions;

        return res.status(200).json(
            new ApiResponse(200, { event: normalizeEventCurrencyMeta(eventObj) }, "Event fetched successfully")
        );
    } catch (error) {
        return handleUnexpectedEventError(error, res, next, "Failed to fetch event");
    }
};

/**
 * =========================================================
 * GET ORGANIZER EVENTS (Dashboard)
 * Includes pending / approved / rejected
 * =========================================================
 */
export const getMyEvents = async (req, res, next) => {
    try {
        let { page = 1, limit = 20 } = req.query;
        page = Math.max(1, Number(page) || 1);
        limit = Math.min(100, Math.max(1, Number(limit) || 20));

        const events = await Event.find({
            organizer: req.user._id,
            isDeleted: false,
        })
            .sort({ createdAt: -1 })
            .skip((page - 1) * limit)
            .limit(limit);

        const total = await Event.countDocuments({
            organizer: req.user._id,
            isDeleted: false,
        });
        const pageCount = Math.ceil(total / limit);

        return res.status(200).json(
            new ApiResponse(
                200,
                {
                    events: events.map(normalizeEventCurrencyMeta),
                    pagination: { total, page, pageCount, limit },
                },
                "Organizer events fetched successfully"
            )
        );
    } catch (error) {
        return handleUnexpectedEventError(error, res, next, "Failed to fetch organizer events");
    }
};

/**
 * =========================================================
 * UPDATE EVENT (Organizer only, not after approval)
 * =========================================================
 */
export const updateEvent = async (req, res, next) => {
    try {
        if (!isStrictObjectId(req.params.id)) {
            return res.status(400).json(new ApiResponse(400, null, "Invalid event ID"));
        }

        const event = await Event.findById(req.params.id);

        if (!event || event.isDeleted) {
            return res.status(404).json(new ApiResponse(404, null, "Event not found"));
        }

        const currentUserId = req.user?._id?.toString() || req.user?.id;
        if (event.organizer.toString() !== currentUserId) {
            return res.status(403).json(new ApiResponse(403, null, "Unauthorized"));
        }

        if (event.approvalStatus === "approved") {
            return res.status(400).json(
                new ApiResponse(400, null, "Approved events cannot be edited")
            );
        }

        const ALLOWED_EVENT_UPDATE_FIELDS = [
            "title",
            "description",
            "categories",
            "tags",
            "eventType",
            "date",
            "startTime",
            "durationHours",
            "timezone",
            "currency",
            "originalCurrency",
            "currencyRateMode",
            "lockedExchangeRates",
            "payoutConfig",
            "location",
            "images",
            "tickets",
            "capacity",
            "allowWaitList",
            "highlights",
            "schedule",
            "policies",
        ];

        const safePatch = {};
        for (const field of ALLOWED_EVENT_UPDATE_FIELDS) {
            if (req.body && req.body[field] !== undefined) {
                safePatch[field] = req.body[field];
            }
        }

        Object.assign(event, safePatch);
        if (safePatch.date || safePatch.startTime || safePatch.durationHours || safePatch.timezone) {
            const tz = event.timezone || "Asia/Kolkata";
            const { startsAt, endsAt } = computeCanonicalEventTimestamps(
                event.date,
                event.startTime,
                tz,
                event.durationHours
            );
            event.startsAt = startsAt;
            event.endsAt = endsAt;
        }
        await event.save();

        return res.status(200).json(
            new ApiResponse(200, { event }, "Event updated successfully")
        );
    } catch (error) {
        return handleUnexpectedEventError(error, res, next, "Failed to update event");
    }
};

/**
 * =========================================================
 * GET PUBLIC PLATFORM STATS (Home Page Metrics)
 * =========================================================
 */
export const getPlatformStats = async (req, res, next) => {
    try {
        const [eventsHosted, attendeesAgg, eventOrganizers, citiesRaw] = await Promise.all([
            Event.countDocuments({
                approvalStatus: "approved",
                eventType: "public",
                isDeleted: false,
            }),
            Booking.aggregate([
                { $match: { status: "confirmed" } },
                {
                    $group: {
                        _id: null,
                        totalAttendees: { $sum: { $ifNull: ["$ticket.quantity", 1] } },
                    },
                },
            ]),
            User.countDocuments({
                role: "organizer",
                "organizerProfile.status": "approved",
                "security.accountDeleted": { $ne: true },
            }),
            Event.distinct("location.physical.venueSnapshot.city", {
                approvalStatus: "approved",
                eventType: "public",
                isDeleted: false,
            }),
        ]);

        const uniqueCities = new Set(
            (citiesRaw || [])
                .map((city) => String(city || "").trim().toLowerCase())
                .filter(Boolean)
        );

        const stats = {
            eventsHosted: Number(eventsHosted) || 0,
            happyAttendees: Number(attendeesAgg?.[0]?.totalAttendees || 0),
            eventOrganizers: Number(eventOrganizers) || 0,
            citiesCovered: uniqueCities.size,
        };

        return res.status(200).json(
            new ApiResponse(200, { stats }, "Platform stats fetched successfully")
        );
    } catch (error) {
        return handleUnexpectedEventError(error, res, next, "Failed to fetch platform stats");
    }
};

/**
 * =========================================================
 * SOFT DELETE EVENT (Organizer only)
 * =========================================================
 */
export const deleteEvent = async (req, res, next) => {
    try {
        if (!isStrictObjectId(req.params.id)) {
            return res.status(400).json(new ApiResponse(400, null, "Invalid event ID"));
        }

        const event = await Event.findById(req.params.id);

        if (!event || event.isDeleted) {
            return res.status(404).json(new ApiResponse(404, null, "Event not found"));
        }

        const currentUserId = req.user?._id?.toString() || req.user?.id;
        if (event.organizer.toString() !== currentUserId) {
            return res.status(403).json(new ApiResponse(403, null, "Unauthorized"));
        }

        event.isDeleted = true;
        await event.save();

        return res.status(200).json(
            new ApiResponse(200, null, "Event deleted successfully")
        );
    } catch (error) {
        return handleUnexpectedEventError(error, res, next, "Failed to delete event");
    }
};

/**
 * =========================================================
 * CHECK REVIEW ELIGIBILITY FOR AN EVENT (Verified Past Ticket Purchase)
 * GET /api/events/:id/reviews/eligibility
 * =========================================================
 */
export const getReviewEligibility = async (req, res, next) => {
    try {
        const query = resolveEventQueryByParam(req.params.id);
        const event = await Event.findOne(query).select("_id seriesId reviews organizer");
        if (!event) {
            throw new ApiError(404, "Event not found");
        }

        const canModerateReviews = Boolean(
            req.user && (await checkAnyUserPermission(req.user, ["events_manage", "events_approve"]))
        );

        if (!req.user?._id) {
            return res.status(200).json(
                new ApiResponse(
                    200,
                    {
                        authenticated: false,
                        eligible: false,
                        hasPurchasedTicket: false,
                        alreadyReviewed: false,
                        canModerateReviews: false,
                        reason: "Sign in with an account that purchased a ticket to leave a review.",
                    },
                    "Review eligibility checked"
                )
            );
        }

        const candidateEventIds = [event._id];
        if (event.seriesId) {
            const siblings = await Event.find({ seriesId: event.seriesId, isDeleted: false }).select("_id").lean();
            siblings.forEach((s) => {
                if (!candidateEventIds.some((id) => String(id) === String(s._id))) {
                    candidateEventIds.push(s._id);
                }
            });
        }

        const matchingBooking = await Booking.findOne({
            user: req.user._id,
            event: { $in: candidateEventIds },
            status: "confirmed",
        })
            .select("_id event createdAt")
            .lean();

        const hasPurchasedTicket = Boolean(matchingBooking);
        const alreadyReviewed = (event.reviews || []).some(
            (r) => r?.user && String(r.user) === String(req.user._id)
        );

        const eligible = hasPurchasedTicket && !alreadyReviewed;
        let reason = "";
        if (!hasPurchasedTicket) {
            reason = "Only attendees with a confirmed past ticket purchase for this event (or its series editions) can submit a review.";
        } else if (alreadyReviewed) {
            reason = "You have already submitted a review for this event.";
        }

        return res.status(200).json(
            new ApiResponse(
                200,
                {
                    authenticated: true,
                    eligible,
                    hasPurchasedTicket,
                    alreadyReviewed,
                    canModerateReviews,
                    bookingId: matchingBooking?._id || null,
                    reason,
                },
                "Review eligibility checked"
            )
        );
    } catch (error) {
        next(error);
    }
};

/**
 * =========================================================
 * SUBMIT EVENT REVIEW (With Image Upload URLs & Purchase Check)
 * POST /api/events/:id/reviews
 * =========================================================
 */
export const addEventReview = async (req, res, next) => {
    try {
        const query = resolveEventQueryByParam(req.params.id);
        const event = await Event.findOne(query);
        if (!event) {
            throw new ApiError(404, "Event not found");
        }

        const { rating, comment = "", images = [] } = req.body;
        const parsedRating = Number(rating);
        if (!Number.isFinite(parsedRating) || parsedRating < 1 || parsedRating > 5) {
            throw new ApiError(400, "Rating must be between 1 and 5 stars");
        }

        const trimmedComment = String(comment || "").trim();
        if (trimmedComment.length < 3) {
            throw new ApiError(400, "Review comment must be at least 3 characters");
        }

        // Verify confirmed past ticket purchase (including recurring series editions)
        const candidateEventIds = [event._id];
        if (event.seriesId) {
            const siblings = await Event.find({ seriesId: event.seriesId, isDeleted: false }).select("_id").lean();
            siblings.forEach((s) => {
                if (!candidateEventIds.some((id) => String(id) === String(s._id))) {
                    candidateEventIds.push(s._id);
                }
            });
        }

        const confirmedBooking = await Booking.findOne({
            user: req.user._id,
            event: { $in: candidateEventIds },
            status: "confirmed",
        });

        if (!confirmedBooking) {
            throw new ApiError(403, "Only attendees with a confirmed ticket purchase can review this event");
        }

        const alreadyReviewed = (event.reviews || []).some(
            (r) => r?.user && String(r.user) === String(req.user._id)
        );
        if (alreadyReviewed) {
            throw new ApiError(409, "You have already reviewed this event");
        }

        const sanitizedImages = Array.isArray(images)
            ? images
                  .slice(0, 4)
                  .map((img) => {
                      const url = typeof img === "string" ? img : img?.url;
                      if (!url || typeof url !== "string") return null;
                      return {
                          url: url.trim(),
                          publicId: typeof img === "object" && img?.publicId ? String(img.publicId).trim() : "",
                          alt: typeof img === "object" && img?.alt ? String(img.alt).trim() : "Review photo",
                      };
                  })
                  .filter(Boolean)
            : [];

        const reviewerName =
            `${req.user.profile?.firstName || ""} ${req.user.profile?.lastName || ""}`.trim() ||
            req.user.userId ||
            "Verified Attendee";

        event.reviews.push({
            user: req.user._id,
            booking: confirmedBooking._id,
            name: reviewerName,
            rating: Math.round(parsedRating),
            comment: trimmedComment,
            images: sanitizedImages,
            isTakenDown: false,
        });

        event.rating = computeAverageRating(event.reviews);
        await event.save();

        const createdReview = event.reviews[event.reviews.length - 1];

        if (event.organizer && String(event.organizer) !== String(req.user._id)) {
            sendNotification({
                recipient: event.organizer,
                sender: req.user._id,
                type: "event_review",
                title: "New Event Review Received",
                message: `${reviewerName} rated "${event.title}" ${Math.round(parsedRating)}/5 stars.`,
                data: { eventId: event._id, reviewId: createdReview?._id },
                action: {
                    type: "internal-navigation",
                    destination: `/events/${formatEventRouteSegment(event)}`,
                },
            }).catch(() => {});
        }

        return res.status(201).json(
            new ApiResponse(
                201,
                {
                    review: createdReview,
                    reviews: event.reviews.filter((r) => !r.isTakenDown),
                    rating: event.rating,
                },
                "Review submitted successfully"
            )
        );
    } catch (error) {
        next(error);
    }
};

/**
 * =========================================================
 * ADMIN REVIEW TAKEDOWN / RESTORE
 * PATCH /api/events/:id/reviews/:reviewId/takedown
 * =========================================================
 */
export const moderateEventReview = async (req, res, next) => {
    try {
        const query = resolveEventQueryByParam(req.params.id);
        const event = await Event.findOne(query);
        if (!event) {
            throw new ApiError(404, "Event not found");
        }

        const { reviewId } = req.params;
        const { action = "takedown", reason = "Removed by administrator for policy violation." } = req.body;

        let targetIdx = event.reviews.findIndex(
            (r) => r?._id && String(r._id) === String(reviewId)
        );
        if (targetIdx === -1 && String(reviewId).startsWith("legacy_")) {
            const parsedIdx = Number(String(reviewId).replace("legacy_", ""));
            if (Number.isInteger(parsedIdx) && parsedIdx >= 0 && parsedIdx < event.reviews.length) {
                targetIdx = parsedIdx;
            }
        }

        if (targetIdx === -1) {
            throw new ApiError(404, "Review not found");
        }

        const targetReview = event.reviews[targetIdx];
        if (action === "restore") {
            targetReview.isTakenDown = false;
            targetReview.takenDownBy = null;
            targetReview.takenDownAt = null;
            targetReview.takedownReason = "";
        } else {
            targetReview.isTakenDown = true;
            targetReview.takenDownBy = req.user._id;
            targetReview.takenDownAt = new Date();
            targetReview.takedownReason = String(reason || "Removed by administrator").trim().slice(0, 300);
        }

        event.rating = computeAverageRating(event.reviews);
        await event.save();

        if (targetReview.user && action !== "restore") {
            sendNotification({
                recipient: targetReview.user,
                sender: req.user._id,
                type: "event_review",
                title: "Event Review Removed",
                message: `Your review on "${event.title}" was taken down by moderation: ${targetReview.takedownReason}`,
                data: { eventId: event._id, reviewId: targetReview._id },
            }).catch(() => {});
        }

        return res.status(200).json(
            new ApiResponse(
                200,
                {
                    reviews: event.reviews,
                    rating: event.rating,
                    moderatedReview: targetReview,
                },
                action === "restore" ? "Review restored successfully" : "Review taken down successfully"
            )
        );
    } catch (error) {
        next(error);
    }
};

/**
 * =========================================================
 * PRIVATE / EMAIL EVENT INVITATION & SHARING
 * POST /api/events/:id/invite
 * - If email belongs to registered DB user: grants access (if private) + sends in-app notification + sends email
 * - If email does NOT exist in DB: records invitation + sends signup & event invitation email
 * =========================================================
 */
export const inviteEventUsers = async (req, res, next) => {
    try {
        const query = resolveEventQueryByParam(req.params.id);
        const event = await Event.findOne(query);
        if (!event) {
            throw new ApiError(404, "Event not found");
        }

        const currentUserId = req.user?._id?.toString() || req.user?.id;
        const isOrganizer = Boolean(currentUserId && event.organizer?.toString() === currentUserId);
        const isAdmin = Boolean(
            req.user && (await checkAnyUserPermission(req.user, ["events_manage", "events_approve"]))
        );

        if (event.eventType === "private" && !isOrganizer && !isAdmin) {
            throw new ApiError(403, "Only the event organizer or administrator can invite guests to a private event");
        }

        const rawEmails = Array.isArray(req.body.emails)
            ? req.body.emails
            : String(req.body.emails || req.body.email || "")
                  .split(/[\s,;]+/)
                  .filter(Boolean);

        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        const uniqueEmails = [
            ...new Set(
                rawEmails
                    .map((e) => String(e || "").trim().toLowerCase())
                    .filter((e) => emailRegex.test(e))
            ),
        ];

        if (uniqueEmails.length === 0) {
            throw new ApiError(400, "Please provide at least one valid email address");
        }

        const personalMessage = String(req.body.message || "").trim().slice(0, 500);
        const clientBase = (process.env.FRONTEND_URL || process.env.CLIENT_URL || "http://localhost:5173").replace(/\/$/, "");
        const eventDetailPath = `/events/${formatEventRouteSegment(event)}`;
        const eventUrl = `${clientBase}${eventDetailPath}`;
        const signupUrl = `${clientBase}/auth/signup`;
        const senderName =
            `${req.user?.profile?.firstName || ""} ${req.user?.profile?.lastName || ""}`.trim() ||
            req.user?.email ||
            "Frontrow Organizer";

        const sendEmailWithTimeout = (to, subject, text, options) => {
            let timer;
            return Promise.race([
                sendEmail(to, subject, text, options),
                new Promise((resolve) => {
                    timer = setTimeout(() => resolve({ skipped: true, reason: "Email dispatch timed out" }), 5000);
                    timer.unref?.();
                }),
            ]).finally(() => {
                if (timer) clearTimeout(timer);
            });
        };

        const safeEventTitle = escapeHtml(event.title);
        const safeSenderName = escapeHtml(senderName);
        const safeEventUrl = escapeHtml(sanitizeHttpUrl(eventUrl) || eventUrl);
        const safeSignupUrl = escapeHtml(sanitizeHttpUrl(signupUrl) || signupUrl);
        const safePersonalMessageHtml = personalMessage
            ? escapeHtml(personalMessage).replace(/\n/g, "<br/>")
            : "";

        const results = [];
        const emailJobs = [];

        for (const email of uniqueEmails) {
            const existingUser = await User.findOne({ email }).select(
                "_id email profile.firstName profile.lastName"
            );

            const token = crypto.randomBytes(16).toString("hex");
            const existingIdx = (event.invitations || []).findIndex(
                (inv) => String(inv.email || "").toLowerCase() === email
            );

            const inviteRecord = {
                email,
                user: existingUser?._id || null,
                invitedBy: req.user._id,
                status: existingUser ? "accepted" : "pending",
                invitedAt: new Date(),
                token,
            };

            if (existingIdx !== -1) {
                event.invitations[existingIdx] = {
                    ...event.invitations[existingIdx].toObject(),
                    ...inviteRecord,
                };
            } else {
                event.invitations.push(inviteRecord);
            }

            const eventDateLabel = event.date ? new Date(event.date).toDateString() : "Upcoming";
            const safeDateLabel = escapeHtml(eventDateLabel);
            const safeStartTime = escapeHtml(event.startTime || "");
            const safeEmailHtml = escapeHtml(email);

            if (existingUser) {
                await sendNotification({
                    recipient: existingUser._id,
                    sender: req.user._id,
                    type: "event_invitation",
                    title: `Invitation: ${event.title}`,
                    message: `${senderName} invited you to ${event.eventType === "private" ? "a private" : "an"} event "${event.title}" on ${eventDateLabel}.${
                        personalMessage ? ` Message: "${personalMessage}"` : ""
                    }`,
                    data: {
                        eventId: event._id,
                        eventTitle: event.title,
                        eventType: event.eventType,
                        inviteToken: token,
                    },
                    action: {
                        type: "internal-navigation",
                        destination: eventDetailPath,
                    },
                });

                const resultEntry = {
                    email,
                    inDatabase: true,
                    notificationSent: true,
                    emailStatus: "pending",
                };
                results.push(resultEntry);

                emailJobs.push(
                    sendEmailWithTimeout(
                        email,
                        `You're Invited: ${event.title} on Frontrow`,
                        `Hello ${existingUser.profile?.firstName || "there"},\n\n${senderName} invited you to "${event.title}" (${event.eventType === "private" ? "Private Event" : "Event"}).\nDate: ${eventDateLabel} ${event.startTime ? `at ${event.startTime}` : ""}\n${personalMessage ? `Personal note: ${personalMessage}\n` : ""}\nView Event Details & Book Tickets:\n${eventUrl}\n\nBest,\nFrontrow`,
                        {
                            html: `<div style="font-family:sans-serif;max-width:560px;margin:0 auto;padding:24px;border:1px solid #e5e7eb;border-radius:12px;">
                                <h2 style="color:#7c3aed;margin-top:0;">You're Invited to ${safeEventTitle}</h2>
                                <p><strong>${safeSenderName}</strong> has invited you to attend this ${event.eventType === "private" ? "private" : ""} event on Frontrow.</p>
                                <p><strong>Date:</strong> ${safeDateLabel} ${safeStartTime ? `at ${safeStartTime}` : ""}</p>
                                ${safePersonalMessageHtml ? `<blockquote style="border-left:3px solid #7c3aed;padding-left:12px;color:#4b5563;">${safePersonalMessageHtml}</blockquote>` : ""}
                                <p style="margin-top:20px;"><a href="${safeEventUrl}" style="display:inline-block;background:#7c3aed;color:#ffffff;text-decoration:none;padding:12px 20px;border-radius:8px;font-weight:600;">View Event &amp; Reserve Seat</a></p>
                            </div>`,
                        }
                    )
                        .then((mailRes) => {
                            resultEntry.emailStatus = mailRes?.sent ? "sent" : "skipped";
                        })
                        .catch(() => {
                            resultEntry.emailStatus = "skipped";
                        })
                );
            } else {
                const resultEntry = {
                    email,
                    inDatabase: false,
                    notificationSent: false,
                    emailStatus: "pending",
                };
                results.push(resultEntry);

                emailJobs.push(
                    sendEmailWithTimeout(
                        email,
                        `You're Invited to "${event.title}" — Join Frontrow to Access`,
                        `Hello,\n\n${senderName} invited you to "${event.title}" on Frontrow (${eventDateLabel}).\n${personalMessage ? `Personal note: ${personalMessage}\n` : ""}\nCreate your free Frontrow account using this email address (${email}) to view event details and reserve your spot:\n${signupUrl}\n\nOnce signed in, open the event here:\n${eventUrl}\n\nBest,\nFrontrow`,
                        {
                            html: `<div style="font-family:sans-serif;max-width:560px;margin:0 auto;padding:24px;border:1px solid #e5e7eb;border-radius:12px;">
                                <h2 style="color:#7c3aed;margin-top:0;">Private Event Invitation: ${safeEventTitle}</h2>
                                <p><strong>${safeSenderName}</strong> invited you to "${safeEventTitle}" on ${safeDateLabel}.</p>
                                ${safePersonalMessageHtml ? `<blockquote style="border-left:3px solid #7c3aed;padding-left:12px;color:#4b5563;">${safePersonalMessageHtml}</blockquote>` : ""}
                                <p>Sign up on Frontrow with <strong>${safeEmailHtml}</strong> to unlock access and book tickets:</p>
                                <p style="margin-top:20px;"><a href="${safeSignupUrl}" style="display:inline-block;background:#7c3aed;color:#ffffff;text-decoration:none;padding:12px 20px;border-radius:8px;font-weight:600;">Create Free Account &amp; Accept Invite</a></p>
                            </div>`,
                        }
                    )
                        .then((mailRes) => {
                            resultEntry.emailStatus = mailRes?.sent ? "sent" : "skipped";
                        })
                        .catch(() => {
                            resultEntry.emailStatus = "skipped";
                        })
                );
            }
        }

        await Promise.all([event.save(), Promise.allSettled(emailJobs)]);

        return res.status(200).json(
            new ApiResponse(
                200,
                {
                    results,
                    totalInvited: results.length,
                    invitations: event.invitations,
                },
                "Event invitations processed successfully"
            )
        );
    } catch (error) {
        next(error);
    }
};

/**
 * =========================================================
 * CREATE NEXT RECURRING EDITION FOR AN EVENT (1st/2nd/Nth Edition)
 * POST /api/events/:id/editions
 * =========================================================
 */
export const createEventEdition = async (req, res, next) => {
    try {
        const query = resolveEventQueryByParam(req.params.id);
        const sourceEvent = await Event.findOne(query);
        if (!sourceEvent) {
            throw new ApiError(404, "Source event not found");
        }

        const currentUserId = req.user?._id?.toString() || req.user?.id;
        const isOrganizer = Boolean(currentUserId && sourceEvent.organizer?.toString() === currentUserId);
        const isAdmin = Boolean(
            req.user && (await checkAnyUserPermission(req.user, ["events_manage"]))
        );

        if (!isOrganizer && !isAdmin) {
            throw new ApiError(403, "Only the event organizer or an admin can create a new edition");
        }

        const seriesId = sourceEvent.seriesId || String(sourceEvent._id);
        if (!sourceEvent.seriesId) {
            sourceEvent.seriesId = seriesId;
            sourceEvent.editionNumber = sourceEvent.editionNumber || 1;
            sourceEvent.editionLabel = sourceEvent.editionLabel || formatOrdinalEdition(sourceEvent.editionNumber);
            await sourceEvent.save();
        }

        const siblings = await Event.find({ seriesId, isDeleted: false }).select("editionNumber").lean();
        const maxEdition = siblings.reduce((m, s) => Math.max(m, Number(s.editionNumber) || 1), 1);
        const nextEditionNumber = req.body.editionNumber
            ? Math.max(1, Number(req.body.editionNumber))
            : maxEdition + 1;
        const nextEditionLabel =
            (typeof req.body.editionLabel === "string" && req.body.editionLabel.trim()) ||
            formatOrdinalEdition(nextEditionNumber);

        const nextDate = req.body.date ? new Date(req.body.date) : new Date(sourceEvent.date.getTime() + 7 * 86400000);
        const nextStartTime = req.body.startTime || sourceEvent.startTime;
        const tz = req.body.timezone || sourceEvent.timezone || "Asia/Kolkata";
        const dur = req.body.durationHours ?? sourceEvent.durationHours;
        const { startsAt, endsAt } = computeCanonicalEventTimestamps(nextDate, nextStartTime, tz, dur);

        const baseTitle = req.body.title?.trim() || `${sourceEvent.title.replace(/\s*\(\d+(?:st|nd|rd|th)\s+Edition\)\s*$/i, "")} (${nextEditionLabel})`;
        const resetTickets = (Array.isArray(req.body.tickets) && req.body.tickets.length > 0
            ? req.body.tickets
            : sourceEvent.tickets.map((t) => ({
                  name: t.name,
                  price: t.price,
                  currency: t.currency || sourceEvent.currency || "INR",
                  quantity: t.quantity,
                  sold: 0,
              })));

        const newEdition = await Event.create({
            title: baseTitle,
            description: req.body.description || sourceEvent.description,
            categories: req.body.categories || sourceEvent.categories,
            tags: req.body.tags || sourceEvent.tags,
            eventType: req.body.eventType || sourceEvent.eventType,
            date: nextDate,
            startTime: nextStartTime,
            durationHours: dur,
            timezone: tz,
            currency: req.body.currency || sourceEvent.currency || "INR",
            startsAt,
            endsAt,
            location: req.body.location || sourceEvent.location,
            images: req.body.images || sourceEvent.images,
            tickets: resetTickets,
            capacity: req.body.capacity || sourceEvent.capacity,
            allowWaitList: req.body.allowWaitList ?? sourceEvent.allowWaitList,
            highlights: req.body.highlights || sourceEvent.highlights,
            schedule: req.body.schedule || sourceEvent.schedule,
            policies: req.body.policies || sourceEvent.policies,
            organizer: sourceEvent.organizer,
            organizerSnapshot: sourceEvent.organizerSnapshot,
            seriesId,
            editionNumber: nextEditionNumber,
            editionLabel: nextEditionLabel,
            parentEvent: sourceEvent._id,
            approvalStatus: "pending",
        });

        return res.status(201).json(
            new ApiResponse(
                201,
                { event: newEdition },
                `${nextEditionLabel} created successfully and submitted for approval`
            )
        );
    } catch (error) {
        next(error);
    }
};