import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import "../src/config/env.js";
import app from "../src/app.js";
import connectDB from "../src/config/db.js";
import User from "../src/models/User.js";
import Event from "../src/models/Event.js";
import Booking from "../src/models/Booking.js";
import OrganizerPayout from "../src/models/OrganizerPayout.js";
import AuditLog from "../src/models/AuditLog.js";
import ErrorLog from "../src/models/ErrorLog.js";
import generateToken from "../src/utils/generateToken.js";
import { getDefaultPermissionsForRole } from "../src/config/permissions.js";
import { auditLogger } from "../src/middleware/audit.middleware.js";

if (!process.env.JWT_SECRET) {
    process.env.JWT_SECRET = "test_runtime_fixes_secret";
}

let server;
let baseUrl;
let port;
let organizerUser;
let attendeeUser;
let adminUser;
let organizerToken;
let attendeeToken;
let adminToken;
let activeEvent;
let pastEvent;
let todayUpcomingEvent;
let archivedEvent;

const createdUserIds = [];
const createdEventIds = [];
const createdBookingIds = [];
const createdAuditIds = [];

function authHeaders(token) {
    return {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
    };
}

test.before(async () => {
    await connectDB();

    const suffix = Date.now();
    const password = await bcrypt.hash("TestPass123!", 10);

    organizerUser = await User.create({
        userId: `rf_org_${suffix}`,
        email: `rf_org_${suffix}@test-runtime-fixes.com`,
        password,
        role: "organizer",
        permissions: getDefaultPermissionsForRole("organizer"),
        profile: { firstName: "Runtime", lastName: "Organizer" },
        organizerProfile: {
            status: "approved",
            isCompleted: true,
            businessInfo: { businessName: "Runtime Stage" },
        },
    });
    createdUserIds.push(organizerUser._id);
    organizerToken = generateToken(organizerUser, `rf-org-${suffix}`);

    attendeeUser = await User.create({
        userId: `rf_user_${suffix}`,
        email: `rf_user_${suffix}@test-runtime-fixes.com`,
        password,
        role: "user",
        permissions: getDefaultPermissionsForRole("user"),
        profile: { firstName: "Runtime", lastName: "Attendee" },
    });
    createdUserIds.push(attendeeUser._id);
    attendeeToken = generateToken(attendeeUser, `rf-user-${suffix}`);

    adminUser = await User.create({
        userId: `rf_admin_${suffix}`,
        email: `rf_admin_${suffix}@test-runtime-fixes.com`,
        password,
        role: "admin",
        permissions: getDefaultPermissionsForRole("admin"),
        profile: { firstName: "Head", lastName: "Admin" },
    });
    createdUserIds.push(adminUser._id);
    adminToken = generateToken(adminUser, `rf-admin-${suffix}`);

    await OrganizerPayout.create({
        organizer: organizerUser._id,
        status: "verified",
        primaryMethod: "upi",
        payoutSchedule: "after_event",
        upi: { vpa: "runtime@okicici", accountHolder: "Runtime Organizer" },
    });

    const now = new Date();
    const futureDate = new Date(now.getTime() + 5 * 86400000);
    const pastDate = new Date(now.getTime() - 10 * 86400000);
    const midnightToday = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 0, 0, 0, 0));
    const laterToday = new Date(now.getTime() + 2 * 3600000);

    activeEvent = await Event.create({
        title: `Runtime Active Event ${suffix}`,
        description: "Active upcoming test event",
        organizer: organizerUser._id,
        eventType: "public",
        approvalStatus: "approved",
        date: futureDate,
        startsAt: futureDate,
        endsAt: new Date(futureDate.getTime() + 3 * 3600000),
        currency: "INR",
        tickets: [{ name: "Standard", price: 500, currency: "INR", quantity: 50, sold: 1 }],
        bookingsCount: 1,
        reviews: [
            { name: "Alice", rating: 5, comment: "Great!", isTakenDown: false },
            { name: "Bob", rating: 3, comment: "Good!", isTakenDown: false },
            { name: "Spam", rating: 1, comment: "Removed", isTakenDown: true },
        ],
        rating: 1.0, // Intentionally wrong to verify pre-save recalculation
    });
    createdEventIds.push(activeEvent._id);

    todayUpcomingEvent = await Event.create({
        title: `Runtime Today Upcoming Event ${suffix}`,
        description: "Event starting later today",
        organizer: organizerUser._id,
        eventType: "public",
        approvalStatus: "approved",
        date: midnightToday,
        startsAt: laterToday,
        endsAt: new Date(laterToday.getTime() + 2 * 3600000),
        currency: "INR",
        tickets: [{ name: "Standard", price: 200, currency: "INR", quantity: 20, sold: 0 }],
    });
    createdEventIds.push(todayUpcomingEvent._id);

    pastEvent = await Event.create({
        title: `Runtime Past Event ${suffix}`,
        description: "Past approved test event",
        organizer: organizerUser._id,
        eventType: "public",
        approvalStatus: "approved",
        date: pastDate,
        startsAt: pastDate,
        endsAt: new Date(pastDate.getTime() + 2 * 3600000),
        currency: "INR",
        tickets: [{ name: "Standard", price: 300, currency: "INR", quantity: 20, sold: 0 }],
    });
    createdEventIds.push(pastEvent._id);

    archivedEvent = await Event.create({
        title: `Legacy Web3 Summit (Archived) ${suffix}`,
        description: "Soft-deleted archived event",
        organizer: organizerUser._id,
        eventType: "public",
        approvalStatus: "approved",
        isDeleted: true,
        date: pastDate,
        currency: "USD",
        originalCurrency: "USD",
        tickets: [{ name: "VIP", price: 2000, currency: "USD", quantity: 20, sold: 1 }],
    });
    createdEventIds.push(archivedEvent._id);

    const activeBooking = await Booking.create({
        user: attendeeUser._id,
        organizer: organizerUser._id,
        event: activeEvent._id,
        ticket: { name: "Standard", price: 500, quantity: 1 },
        attendanceMode: "online",
        amountPaid: 500,
        currency: "INR",
        payment: new mongoose.Types.ObjectId(),
        status: "confirmed",
    });
    createdBookingIds.push(activeBooking._id);

    const archivedBooking = await Booking.create({
        user: attendeeUser._id,
        organizer: organizerUser._id,
        event: archivedEvent._id,
        ticket: { name: "VIP", price: 2000, quantity: 1 },
        attendanceMode: "online",
        amountPaid: 2000,
        currency: "USD",
        payment: new mongoose.Types.ObjectId(),
        status: "confirmed",
        historicalSnapshot: { title: archivedEvent.title, date: pastDate },
    });
    createdBookingIds.push(archivedBooking._id);

    await new Promise((resolve) => {
        server = app.listen(0, () => {
            port = server.address().port;
            baseUrl = `http://127.0.0.1:${port}`;
            resolve();
        });
    });
});

test.after(async () => {
    if (server) {
        await new Promise((resolve) => server.close(resolve));
    }
    if (createdBookingIds.length) {
        await Booking.deleteMany({ _id: { $in: createdBookingIds } });
    }
    if (createdEventIds.length) {
        await Event.deleteMany({ _id: { $in: createdEventIds } });
    }
    if (createdAuditIds.length) {
        await AuditLog.deleteMany({ _id: { $in: createdAuditIds } });
    }
    if (createdUserIds.length) {
        await OrganizerPayout.deleteMany({ organizer: { $in: createdUserIds } });
        await AuditLog.deleteMany({ userId: { $in: createdUserIds } });
        await ErrorLog.deleteMany({ "user.id": { $in: createdUserIds } });
        await User.deleteMany({ _id: { $in: createdUserIds } });
    }
    await mongoose.connection.close();
});

test("1. GET /api/users/organizer/activity returns 200 without strictPopulate crash", async () => {
    const res = await fetch(`${baseUrl}/api/users/organizer/activity`, {
        headers: authHeaders(organizerToken),
    });
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.ok(Array.isArray(body.data.activities));
    const payoutActivity = body.data.activities.find((a) => a.type === "payout_update");
    assert.ok(payoutActivity, "Should include OrganizerPayout activity without throwing");
    assert.match(payoutActivity.description, /UPI/);
});

test("1b. auditLogger & /api/admin/dashboard-overview map actions, resources, descriptions, and actorName accurately", async () => {
    const runAudit = (method, originalUrl) =>
        new Promise((resolve) => {
            const req = {
                method,
                path: originalUrl,
                originalUrl,
                params: {},
                query: {},
                user: { _id: adminUser._id, role: adminUser.role },
                ip: "127.0.0.1",
                get: () => "node-test",
            };
            const res = { statusCode: 200, send: (d) => d };
            auditLogger(req, res, () => {
                res.send({ ok: true });
                setTimeout(resolve, 120);
            });
        });

    await runAudit("GET", "/api/analytics/dashboard");
    await runAudit("PUT", "/api/users/profile");
    await runAudit("PATCH", `/api/admin/events/${activeEvent._id}/approve`);
    await runAudit("PATCH", `/api/admin/organizers/applications/${organizerUser._id}/approve`);

    const legacyUnknown = await AuditLog.create({
        userId: adminUser._id,
        action: "UNKNOWN",
        resource: "Unknown",
        details: { method: "POST", path: "/api/admin/users/create-admin" },
        statusCode: 201,
        success: true,
    });
    createdAuditIds.push(legacyUnknown._id);

    const logs = await AuditLog.find({ userId: adminUser._id }).lean();
    assert.ok(logs.some((l) => l.action === "GENERAL_REQUEST" && l.resource === "System"));
    assert.ok(logs.some((l) => l.action === "USER_PROFILE_UPDATE" && l.resource === "User"));
    assert.ok(logs.some((l) => l.action === "EVENT_APPROVE" && l.resource === "Event"));
    assert.ok(logs.some((l) => l.action === "ADMIN_ACTION" && l.resource === "Admin"));

    const ovRes = await fetch(`${baseUrl}/api/admin/dashboard-overview`, {
        headers: authHeaders(adminToken),
    });
    assert.equal(ovRes.status, 200);
    const ovBody = await ovRes.json();
    const recent = ovBody.data.recentAdminActions;
    assert.ok(recent.length > 0);
    assert.ok(
        !recent.some((item) => item.action === "UNKNOWN" || item.resource === "Unknown"),
        "Recent Admin Actions must not surface raw UNKNOWN / Unknown placeholders"
    );
    const mappedAction = recent.find((item) => item.action === "EVENT_APPROVE");
    assert.ok(mappedAction);
    assert.equal(mappedAction.resource, "Event");
    assert.equal(mappedAction.actorName, "Head Admin");
});

test("2. POST /api/notifications/stream-ticket + GET /api/notifications/stream?ticket=... works cleanly and rejects raw ?token=JWT", async () => {
    // Raw ?token=JWT must be rejected with 401
    const rawTokenRes = await fetch(
        `${baseUrl}/api/notifications/stream?token=${encodeURIComponent(attendeeToken)}`
    );
    assert.equal(rawTokenRes.status, 401);

    // Issue single-use opaque stream ticket
    const ticketRes = await fetch(`${baseUrl}/api/notifications/stream-ticket`, {
        method: "POST",
        headers: authHeaders(attendeeToken),
    });
    assert.equal(ticketRes.status, 200);
    const ticketBody = await ticketRes.json();
    const ticket = ticketBody.data?.ticket;
    assert.ok(typeof ticket === "string" && ticket.length >= 32);

    const chunk = await new Promise((resolve, reject) => {
        const req = http.get(
            `http://127.0.0.1:${port}/api/notifications/stream?ticket=${encodeURIComponent(ticket)}`,
            (res) => {
                assert.equal(res.statusCode, 200);
                assert.match(res.headers["content-type"], /text\/event-stream/);
                res.on("data", (buf) => {
                    const text = buf.toString("utf8");
                    if (text.includes("connected")) {
                        req.destroy();
                        resolve(text);
                    }
                });
            }
        );
        req.on("error", (err) => {
            if (err.code !== "ECONNRESET") reject(err);
        });
        setTimeout(() => {
            req.destroy();
            reject(new Error("SSE stream timed out"));
        }, 4000);
    });

    assert.match(chunk, /event: connected/);
    assert.match(chunk, /"type":"connected"/);

    // Reusing the same single-use ticket must fail with 401
    const replayRes = await fetch(
        `${baseUrl}/api/notifications/stream?ticket=${encodeURIComponent(ticket)}`
    );
    assert.equal(replayRes.status, 401);
});

test("3. Event rating recalculates accurately and upcoming/upcomingOnly/dateFrom filter reliably", async () => {
    assert.equal(activeEvent.rating, 4.0, "Pre-save hook must compute rating=4.0 ignoring takenDown review");

    const upcomingRes = await fetch(`${baseUrl}/api/events?upcoming=true&limit=50`);
    assert.equal(upcomingRes.status, 200);
    const upcomingIds = (await upcomingRes.json()).data.events.map((e) => String(e._id));
    assert.ok(upcomingIds.includes(String(activeEvent._id)));
    assert.ok(upcomingIds.includes(String(todayUpcomingEvent._id)));
    assert.ok(!upcomingIds.includes(String(pastEvent._id)));

    const upcomingOnlyRes = await fetch(`${baseUrl}/api/events?upcomingOnly=true&limit=50`);
    assert.equal(upcomingOnlyRes.status, 200);
    const upcomingOnlyIds = (await upcomingOnlyRes.json()).data.events.map((e) => String(e._id));
    assert.ok(!upcomingOnlyIds.includes(String(pastEvent._id)));

    const endpointUpcomingRes = await fetch(`${baseUrl}/api/events/upcoming?limit=50`);
    assert.equal(endpointUpcomingRes.status, 200);
    const endpointUpcomingIds = (await endpointUpcomingRes.json()).data.events.map((e) => String(e._id));
    assert.ok(endpointUpcomingIds.includes(String(todayUpcomingEvent._id)));
    assert.ok(!endpointUpcomingIds.includes(String(pastEvent._id)));
});

test("4. GET /api/bookings/organizer excludes deleted/archived events by default so revenue matches active events", async () => {
    const res = await fetch(`${baseUrl}/api/bookings/organizer`, {
        headers: authHeaders(organizerToken),
    });
    assert.equal(res.status, 200);
    const data = (await res.json()).data;

    assert.equal(data.bookings.length, 1);
    assert.equal(String(data.bookings[0].event._id), String(activeEvent._id));
    assert.equal(data.bookings[0].event.currency, "INR");
    assert.equal(data.stats.total, 1);
    assert.equal(data.stats.confirmed, 1);

    const archivedRes = await fetch(`${baseUrl}/api/bookings/organizer?includeArchived=true`, {
        headers: authHeaders(organizerToken),
    });
    assert.equal(archivedRes.status, 200);
    const archivedData = (await archivedRes.json()).data;
    assert.equal(archivedData.bookings.length, 2);
});
