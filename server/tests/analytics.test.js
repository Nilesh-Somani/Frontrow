import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import Event from "../src/models/Event.js";
import User from "../src/models/User.js";
import Booking from "../src/models/Booking.js";
import Category from "../src/models/Category.js";
import AnalyticsSnapshot from "../src/models/AnalyticsSnapshot.js";
import { buildAnalyticsSnapshot } from "../src/services/analytics.service.js";
import connectDB from "../src/config/db.js";

let testOrganizer;
let testUser;
let testAdmin;
let testCategory;
let testEvent1;
let testEvent2;
let testBooking1;
let testBooking2;

test.before(async () => {
    await connectDB();

    const timestamp = Date.now();

    testOrganizer = await User.create({
        userId: `org_analytic_${timestamp}`,
        email: `org_${timestamp}@test-analytics.com`,
        password: "hashedpassword123",
        role: "organizer",
        profile: { firstName: "Test", lastName: "Organizer" },
    });

    testUser = await User.create({
        userId: `user_analytic_${timestamp}`,
        email: `user_${timestamp}@test-analytics.com`,
        password: "hashedpassword123",
        role: "user",
        profile: { firstName: "Test", lastName: "User" },
    });

    testAdmin = await User.create({
        userId: `admin_analytic_${timestamp}`,
        email: `admin_${timestamp}@test-analytics.com`,
        password: "hashedpassword123",
        role: "admin",
        profile: { firstName: "Test", lastName: "Admin" },
    });

    testCategory = await Category.create({
        name: `Tech_${timestamp}`,
        slug: `tech-${timestamp}`,
        description: "Technology Events",
        createdBy: testAdmin._id,
    });

    testEvent1 = await Event.create({
        organizer: testOrganizer._id,
        title: `AI Summit ${timestamp}`,
        description: "AI Conference",
        date: new Date(Date.now() + 86400000 * 10),
        time: "10:00 AM",
        categories: [testCategory._id],
        approvalStatus: "approved",
        tickets: [{ name: "VIP", price: 100, quantity: 50, sold: 1 }],
    });

    testEvent2 = await Event.create({
        organizer: testOrganizer._id,
        title: `Cloud Expo ${timestamp}`,
        description: "Cloud Expo",
        date: new Date(Date.now() + 86400000 * 20),
        time: "11:00 AM",
        categories: [testCategory._id],
        approvalStatus: "approved",
        tickets: [{ name: "General", price: 50, quantity: 100, sold: 2 }],
    });

    testBooking1 = await Booking.create({
        user: testUser._id,
        event: testEvent1._id,
        organizer: testOrganizer._id,
        ticket: { name: "VIP", price: 100, quantity: 1 },
        totalAmount: 100,
        amountPaid: 100,
        payment: new mongoose.Types.ObjectId(),
        status: "confirmed",
        paymentStatus: "completed",
        attendanceMode: "physical",
    });

    testBooking2 = await Booking.create({
        user: testUser._id,
        event: testEvent2._id,
        organizer: testOrganizer._id,
        ticket: { name: "General", price: 50, quantity: 2 },
        totalAmount: 100,
        amountPaid: 100,
        payment: new mongoose.Types.ObjectId(),
        status: "confirmed",
        paymentStatus: "completed",
        attendanceMode: "physical",
    });
});

test.after(async () => {
    await Booking.deleteMany({ _id: { $in: [testBooking1?._id, testBooking2?._id] } });
    await Event.deleteMany({ organizer: testOrganizer?._id });
    await Category.deleteMany({ _id: testCategory?._id });
    await User.deleteMany({ email: /@test-analytics\.com$/ });
    await AnalyticsSnapshot.deleteMany({ owner: { $in: [testOrganizer?._id, testUser?._id, testAdmin?._id] } });
    await mongoose.connection.close();
});

test("Analytics: Organizer snapshot aggregates authoritatively", async () => {
    const snapshot = await buildAnalyticsSnapshot({
        user: testOrganizer,
        role: "organizer",
        timeFrame: "7d"
    });

    assert.ok(snapshot.metrics, "Snapshot must have metrics object");
    assert.equal(snapshot.metrics.totalBookings, 2, "Organizer should see 2 bookings");
    assert.equal(snapshot.metrics.totalRevenue, 200, "Organizer should see 200 total revenue");
    assert.equal(snapshot.metrics.eventsCreated, 2, "Organizer created 2 events");
    assert.equal(snapshot.metrics.activeEvents, 2, "Both events are future approved events");

    assert.ok(Array.isArray(snapshot.trends), "Trends must be an array");
    assert.ok(snapshot.trends.length > 0, "Trends should have bucket elements");
    snapshot.trends.forEach((t) => {
        assert.ok("label" in t, "Trend item must have label");
        assert.ok("revenue" in t, "Trend item must have revenue");
        assert.ok("bookings" in t, "Trend item must have bookings");
        assert.ok("events" in t, "Trend item must have events");
    });

    assert.ok(Array.isArray(snapshot.topEvents), "Top events must be an array");
    assert.equal(snapshot.topEvents.length, 2, "Should list top 2 events");

    assert.ok(Array.isArray(snapshot.topCategories), "Top categories must be an array");
    assert.ok(snapshot.topCategories.length >= 1, "Should list categories");
});

test("Analytics: Event filtering scopes metrics to specific event", async () => {
    const snapshot = await buildAnalyticsSnapshot({
        user: testOrganizer,
        role: "organizer",
        timeFrame: "7d",
        eventId: testEvent1._id
    });

    assert.equal(snapshot.metrics.totalBookings, 1, "Event 1 should have 1 booking");
    assert.equal(snapshot.metrics.totalRevenue, 100, "Event 1 revenue should be 100");
    assert.equal(snapshot.metrics.eventsCreated, 1, "Should report single event scope");
});

test("Analytics: User snapshot aggregates participation metrics", async () => {
    const snapshot = await buildAnalyticsSnapshot({
        user: testUser,
        role: "user",
        timeFrame: "7d"
    });

    assert.equal(snapshot.metrics.eventsJoined, 2, "User joined 2 events");
    assert.equal(snapshot.metrics.ticketsPurchased, 3, "User purchased 1 + 2 = 3 tickets");
    assert.equal(snapshot.metrics.totalSpent, 200, "User spent 200");
    assert.equal(snapshot.metrics.upcomingEvents, 2, "2 upcoming events");

    assert.ok(Array.isArray(snapshot.topCategories), "User snapshot must include topCategories");
    assert.equal(snapshot.topCategories.length, 1, "User should only see categories attended");
    assert.equal(snapshot.topCategories[0].name, testCategory.name);
    assert.equal(snapshot.topCategories[0].count, 2, "User attended 2 events in this category");
    assert.equal(snapshot.topCategories[0].revenue, 200, "User category spending must be preserved, not zeroed out");
});

test("Analytics: Categories Attended strictly enforces role-aware scoping and edge cases", async () => {
    const timestamp = Date.now();

    // Create an unbooked category
    const unbookedCategory = await Category.create({
        name: `Music_${timestamp}`,
        slug: `music-${timestamp}`,
        description: "Music Events",
        createdBy: testAdmin._id,
    });

    // Create an event with no category
    const uncategorizedEvent = await Event.create({
        organizer: testOrganizer._id,
        title: `Uncategorized Event ${timestamp}`,
        description: "No Category Event",
        date: new Date(Date.now() + 86400000 * 5),
        time: "02:00 PM",
        categories: [],
        approvalStatus: "approved",
        tickets: [{ name: "Standard", price: 75, quantity: 20, sold: 1 }],
    });

    const uncatBooking = await Booking.create({
        user: testUser._id,
        event: uncategorizedEvent._id,
        organizer: testOrganizer._id,
        ticket: { name: "Standard", price: 75, quantity: 1 },
        totalAmount: 75,
        amountPaid: 75,
        payment: new mongoose.Types.ObjectId(),
        status: "confirmed",
        paymentStatus: "completed",
        attendanceMode: "physical",
    });

    try {
        // 1. User Scope: only attended categories, no unbooked category, includes Uncategorized
        const userSnapshot = await buildAnalyticsSnapshot({
            user: testUser,
            role: "user",
            timeFrame: "7d"
        });

        const userCatNames = userSnapshot.topCategories.map((c) => c.name);
        assert.ok(userCatNames.includes(testCategory.name), "User must see testCategory");
        assert.ok(userCatNames.includes("Uncategorized"), "User booking with no category must fall back to Uncategorized");
        assert.ok(!userCatNames.includes(unbookedCategory.name), "User MUST NOT see unbooked category");
        userSnapshot.topCategories.forEach((cat) => {
            assert.ok(cat.count > 0, "User categories must all have > 0 attendance count");
            assert.ok(cat.revenue > 0, "User categories must preserve actual user spending");
        });

        // 2. Organizer Scope: categories of organized events
        const orgSnapshot = await buildAnalyticsSnapshot({
            user: testOrganizer,
            role: "organizer",
            timeFrame: "7d"
        });
        const orgCatNames = orgSnapshot.topCategories.map((c) => c.name);
        assert.ok(orgCatNames.includes(testCategory.name), "Organizer must see their event category");
        assert.ok(orgCatNames.includes("Uncategorized"), "Organizer must see Uncategorized event");
        assert.ok(!orgCatNames.includes(unbookedCategory.name), "Organizer without music event MUST NOT see music category");

        // 3. Admin Scope: platform categories includes active unbooked category
        const adminSnapshot = await buildAnalyticsSnapshot({
            user: testAdmin,
            role: "admin",
            timeFrame: "7d"
        });
        const adminCatNames = adminSnapshot.topCategories.map((c) => c.name);
        assert.ok(adminCatNames.includes(testCategory.name), "Admin must see platform category");
        assert.ok(adminCatNames.includes(unbookedCategory.name), "Admin must see active platform category even with zero bookings");
    } finally {
        await Booking.deleteOne({ _id: uncatBooking._id });
        await Event.deleteOne({ _id: uncategorizedEvent._id });
        await Category.deleteOne({ _id: unbookedCategory._id });
    }
});

test("Analytics: Admin snapshot aggregates platform-wide metrics", async () => {
    const snapshot = await buildAnalyticsSnapshot({
        user: testAdmin,
        role: "admin",
        timeFrame: "7d"
    });

    assert.ok(snapshot.metrics.totalUsers >= 3, "Platform should report all users");
    assert.ok(snapshot.metrics.totalEvents >= 2, "Platform should report all events");
    assert.ok(snapshot.metrics.totalRevenue >= 200, "Platform revenue includes bookings");
});

test("AnalyticsSnapshot: Model schema supports all admin hierarchy roles", async () => {
    for (const r of ["user", "organizer", "admin", "headAdmin"]) {
        const doc = new AnalyticsSnapshot({
            role: r,
            owner: testAdmin._id,
            timeFrame: "7d",
            metrics: { totalRevenue: 100, totalBookings: 1 },
            trends: [{ label: "Oct 1", revenue: 100, bookings: 1, events: 0 }],
        });
        const err = doc.validateSync();
        assert.equal(err, undefined, `Role ${r} must be valid for AnalyticsSnapshot`);
    }
});
