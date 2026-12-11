import AnalyticsSnapshot from "../models/AnalyticsSnapshot.js";
import Booking from "../models/Booking.js";
import Event from "../models/Event.js";
import User from "../models/User.js";
import Category from "../models/Category.js";

export const buildAnalyticsSnapshot = async ({ user, role, timeFrame, eventId = null }) => {
    const now = new Date();
    const days = getTimeFrameDays(timeFrame);
    const fromDate = new Date(now.getTime() - days * 24 * 60 * 60 * 1000);
    const previousFromDate = new Date(fromDate.getTime() - days * 24 * 60 * 60 * 1000);

    const metrics = {
        totalRevenue: 0,
        totalBookings: 0,
        activeEvents: 0,
        conversionRate: 0,
        eventsJoined: 0,
        eventsCreated: 0,
        totalUsers: 0,
        totalEvents: 0,
        upcomingEvents: 0,
        ticketsPurchased: 0,
        totalSpent: 0
    };

    let events = [];
    let bookings = [];
    let previousBookings = [];
    const isAdminRole = ["admin", "headAdmin"].includes(role);

    if (role === "user") {
        bookings = await Booking.find({
            user: user._id,
            status: "confirmed",
            createdAt: { $gte: fromDate }
        }).populate({ path: "event", populate: { path: "categories", select: "name" } });

        previousBookings = await Booking.find({
            user: user._id,
            status: "confirmed",
            createdAt: { $gte: previousFromDate, $lt: fromDate }
        });

        events = bookings.map((booking) => booking.event).filter(Boolean);

        metrics.eventsJoined = new Set(bookings.map((b) => b.event?._id?.toString()).filter(Boolean)).size;
        metrics.upcomingEvents = new Set(
            events.filter((event) => event.date && new Date(event.date) >= now).map((event) => event._id.toString())
        ).size;
        metrics.ticketsPurchased = bookings.reduce((sum, b) => sum + Number(b.ticket?.quantity || 1), 0);
        metrics.totalSpent = bookings.reduce((sum, b) => sum + getBookingAmount(b), 0);
        metrics.totalRevenue = metrics.totalSpent;
        metrics.totalBookings = bookings.length;
    } else if (role === "organizer") {
        if (eventId) {
            const specificEvent = await Event.findOne({ _id: eventId, organizer: user._id, isDeleted: false })
                .populate("categories", "name");
            if (specificEvent) {
                events = [specificEvent];
                bookings = await Booking.find({
                    event: specificEvent._id,
                    status: "confirmed",
                    createdAt: { $gte: fromDate }
                }).populate({ path: "event", populate: { path: "categories", select: "name" } });

                previousBookings = await Booking.find({
                    event: specificEvent._id,
                    status: "confirmed",
                    createdAt: { $gte: previousFromDate, $lt: fromDate }
                });

                metrics.eventsCreated = 1;
                metrics.activeEvents = (specificEvent.approvalStatus === "approved" && specificEvent.date && new Date(specificEvent.date) >= now) ? 1 : 0;
            }
        } else {
            events = await Event.find({ organizer: user._id, isDeleted: false }).populate("categories", "name");
            const eventIds = events.map((event) => event._id);

            bookings = await Booking.find({
                event: { $in: eventIds },
                status: "confirmed",
                createdAt: { $gte: fromDate }
            }).populate({ path: "event", populate: { path: "categories", select: "name" } });

            previousBookings = await Booking.find({
                event: { $in: eventIds },
                status: "confirmed",
                createdAt: { $gte: previousFromDate, $lt: fromDate }
            });

            metrics.eventsCreated = events.length;
            metrics.activeEvents = events.filter((event) => event.approvalStatus === "approved" && event.date && new Date(event.date) >= now).length;
        }

        metrics.totalBookings = bookings.length;
        metrics.totalRevenue = bookings.reduce((sum, booking) => sum + getBookingAmount(booking), 0);
    } else if (isAdminRole) {
        metrics.totalUsers = await User.countDocuments();

        if (eventId) {
            const specificEvent = await Event.findOne({ _id: eventId, isDeleted: false })
                .populate("categories", "name");
            if (specificEvent) {
                events = [specificEvent];
                bookings = await Booking.find({
                    event: specificEvent._id,
                    status: "confirmed",
                    createdAt: { $gte: fromDate }
                }).populate({ path: "event", populate: { path: "categories", select: "name" } });

                previousBookings = await Booking.find({
                    event: specificEvent._id,
                    status: "confirmed",
                    createdAt: { $gte: previousFromDate, $lt: fromDate }
                });

                metrics.totalEvents = 1;
                metrics.activeEvents = (specificEvent.approvalStatus === "approved" && specificEvent.date && new Date(specificEvent.date) >= now) ? 1 : 0;
            }
        } else {
            events = await Event.find({ isDeleted: false }).populate("categories", "name");
            bookings = await Booking.find({
                status: "confirmed",
                createdAt: { $gte: fromDate }
            }).populate({ path: "event", populate: { path: "categories", select: "name" } });

            previousBookings = await Booking.find({
                status: "confirmed",
                createdAt: { $gte: previousFromDate, $lt: fromDate }
            });

            metrics.totalEvents = events.length;
            metrics.activeEvents = events.filter((event) => event.approvalStatus === "approved" && event.date && new Date(event.date) >= now).length;
        }

        metrics.totalBookings = bookings.length;
        metrics.totalRevenue = bookings.reduce((sum, booking) => sum + getBookingAmount(booking), 0);
    }

    const previousRevenue = previousBookings.reduce((sum, booking) => sum + getBookingAmount(booking), 0);
    const topEvents = buildTopEvents(bookings, events, role);
    const topCategories = await buildTopCategories(bookings, events, role, eventId);
    const recentActivity = bookings
        .slice()
        .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
        .slice(0, 5)
        .map((booking) => ({
            title: role === "user" ? "Joined an event" : "New booking",
            event: booking.event?.title || "Event",
            createdAt: booking.createdAt
        }));
    const trends = buildTrends(bookings, events, fromDate, now, days, role);
    const comparison = {
        bookingsChange: percentageChange(previousBookings.length, bookings.length),
        revenueChange: percentageChange(previousRevenue, metrics.totalRevenue)
    };

    return {
        metrics,
        trends,
        topEvents,
        topCategories,
        recentActivity,
        comparison
    };
};

const getTimeFrameDays = (timeFrame) => {
    const map = {
        "7d": 7,
        "30d": 30,
        "90d": 90,
        "1y": 365
    };
    return map[timeFrame] || map["7d"];
};

const getBookingAmount = (booking) => Number(booking.amountPaid || booking.amount || 0);

const percentageChange = (previous, current) => {
    if (!previous && !current) return 0;
    if (!previous) return 100;
    return Math.round(((current - previous) / previous) * 100);
};

const buildTopEvents = (bookings, events, role) => {
    const grouped = new Map();

    bookings.forEach((booking) => {
        const id = booking.event?._id?.toString();
        if (!id) return;
        const item = grouped.get(id) || {
            eventId: booking.event._id,
            title: booking.event.title || "Untitled Event",
            revenue: 0,
            bookings: 0
        };
        item.bookings += 1;
        item.revenue += getBookingAmount(booking);
        grouped.set(id, item);
    });

    if (grouped.size < 5 && role !== "user" && Array.isArray(events)) {
        events.forEach((event) => {
            const id = event._id?.toString();
            if (id && !grouped.has(id)) {
                grouped.set(id, {
                    eventId: event._id,
                    title: event.title || "Untitled Event",
                    revenue: 0,
                    bookings: 0
                });
            }
        });
    }

    return [...grouped.values()]
        .sort((a, b) => b.revenue !== a.revenue ? b.revenue - a.revenue : b.bookings - a.bookings)
        .slice(0, 5)
        .map((item) => ({ ...item, revenue: item.revenue }));
};

const buildTopCategories = async (bookings, events, role, eventId = null) => {
    const dbCategories = await Category.find().select("_id name isActive").lean();
    const categoryMap = new Map(dbCategories.map((c) => [c._id.toString(), c.name]));

    const grouped = new Map();

    bookings.forEach((booking) => {
        const bookingAmount = getBookingAmount(booking);
        const event = booking.event;
        const rawCategories = Array.isArray(event?.categories) ? event.categories : [];

        const seenCategoryKeys = new Set();
        const resolvedCategories = [];

        rawCategories.forEach((rawCat) => {
            if (!rawCat) return; // deleted category populated as null
            let catId = null;
            let catName = null;

            if (typeof rawCat === "object" && rawCat._id) {
                catId = rawCat._id.toString();
                catName = rawCat.name || categoryMap.get(catId);
            } else if (rawCat) {
                catId = rawCat.toString();
                catName = categoryMap.get(catId);
            }

            if (catId && catName && !seenCategoryKeys.has(catId)) {
                seenCategoryKeys.add(catId);
                resolvedCategories.push({ id: catId, name: catName });
            }
        });

        // Handle edge cases: missing categories, deleted categories, historical bookings, uncategorized events
        if (resolvedCategories.length === 0) {
            const uncategorizedKey = "uncategorized";
            const item = grouped.get(uncategorizedKey) || {
                name: "Uncategorized",
                count: 0,
                revenue: 0
            };
            item.count += 1;
            item.revenue += bookingAmount;
            grouped.set(uncategorizedKey, item);
        } else {
            // Multi-category & single-category events
            resolvedCategories.forEach(({ id, name }) => {
                const item = grouped.get(id) || {
                    name,
                    count: 0,
                    revenue: 0
                };
                item.count += 1;
                item.revenue += bookingAmount;
                grouped.set(id, item);
            });
        }
    });

    // Zero-booking categories per role
    if (role === "organizer") {
        // Organizer: include categories of events organized by this organizer
        if (Array.isArray(events)) {
            events.forEach((event) => {
                const rawCats = Array.isArray(event?.categories) ? event.categories : [];
                rawCats.forEach((rawCat) => {
                    if (!rawCat) return;
                    let catId = null;
                    let catName = null;
                    if (typeof rawCat === "object" && rawCat._id) {
                        catId = rawCat._id.toString();
                        catName = rawCat.name || categoryMap.get(catId);
                    } else if (rawCat) {
                        catId = rawCat.toString();
                        catName = categoryMap.get(catId);
                    }
                    if (catId && catName && !grouped.has(catId)) {
                        grouped.set(catId, {
                            name: catName,
                            count: 0,
                            revenue: 0
                        });
                    }
                });
            });
        }
    } else if (["admin", "headAdmin"].includes(role)) {
        // Admin: include platform categories
        if (!eventId) {
            dbCategories.forEach((cat) => {
                if (cat.isActive !== false) {
                    const id = cat._id.toString();
                    if (!grouped.has(id)) {
                        grouped.set(id, {
                            name: cat.name,
                            count: 0,
                            revenue: 0
                        });
                    }
                }
            });
        }
    }
    // Normal user: strictly only categories the user has booked/attended. No zero-booking or platform categories.

    return [...grouped.values()]
        .sort((a, b) => {
            if (role === "user") {
                return b.count !== a.count ? b.count - a.count : b.revenue - a.revenue;
            }
            return b.revenue !== a.revenue ? b.revenue - a.revenue : b.count - a.count;
        })
        .slice(0, 8);
};

const buildTrends = (bookings, events, fromDate, now, days, role) => {
    const bucketCount = Math.min(days, 12);
    const bucketSize = (now.getTime() - fromDate.getTime()) / bucketCount;

    return Array.from({ length: bucketCount }, (_, index) => {
        const start = new Date(fromDate.getTime() + index * bucketSize);
        const end = new Date(start.getTime() + bucketSize);

        const matchingBookings = bookings.filter((b) => {
            const d = new Date(b.createdAt);
            return d >= start && d < end;
        });

        const matchingEvents = role === "user"
            ? matchingBookings.length
            : (Array.isArray(events) ? events.filter((e) => {
                const d = new Date(e.createdAt);
                return d >= start && d < end;
            }).length : 0);

        return {
            label: start.toLocaleDateString("en-US", { month: "short", day: "numeric" }),
            bookings: matchingBookings.length,
            revenue: matchingBookings.reduce((sum, booking) => sum + getBookingAmount(booking), 0),
            events: matchingEvents
        };
    });
};