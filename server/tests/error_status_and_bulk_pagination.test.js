import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import connectDB from "../src/config/db.js";
import ErrorLog from "../src/models/ErrorLog.js";
import User from "../src/models/User.js";
import Event from "../src/models/Event.js";
import Booking from "../src/models/Booking.js";
import { getErrors, updateErrorStatus } from "../src/controllers/error.controller.js";
import {
    getAllUsers,
    bulkUpdateUsers,
    getAllEvents,
    bulkModerateEvents,
} from "../src/controllers/admin.controller.js";
import {
    getOrganizerBookings,
    bulkUpdateOrganizerBookings,
} from "../src/controllers/booking.controller.js";

let headAdminUser;
let regularUser1;
let regularUser2;
let organizerUser;
const createdErrorIds = [];
const createdEventIds = [];
const createdBookingIds = [];

function mockRes() {
    return {
        statusCode: 200,
        body: null,
        status(code) {
            this.statusCode = code;
            return this;
        },
        json(payload) {
            this.body = payload;
            return this;
        },
    };
}

test.before(async () => {
    await connectDB();
    const ts = Date.now();
    headAdminUser = await User.create({
        userId: `ha_bulk_${ts}`,
        email: `ha_bulk_${ts}@test-bulk.com`,
        password: "hashedpassword",
        role: "headAdmin",
        profile: { firstName: "Head", lastName: "Admin" },
    });
    regularUser1 = await User.create({
        userId: `u1_bulk_${ts}`,
        email: `u1_bulk_${ts}@test-bulk.com`,
        password: "hashedpassword",
        role: "user",
        profile: { firstName: "Alpha", lastName: "Attendee" },
    });
    regularUser2 = await User.create({
        userId: `u2_bulk_${ts}`,
        email: `u2_bulk_${ts}@test-bulk.com`,
        password: "hashedpassword",
        role: "user",
        profile: { firstName: "Beta", lastName: "Attendee" },
    });
    organizerUser = await User.create({
        userId: `org_bulk_${ts}`,
        email: `org_bulk_${ts}@test-bulk.com`,
        password: "hashedpassword",
        role: "organizer",
        profile: { firstName: "Gamma", lastName: "Organizer" },
    });
});

test.after(async () => {
    if (createdErrorIds.length) {
        await ErrorLog.deleteMany({ _id: { $in: createdErrorIds } });
    }
    if (createdBookingIds.length) {
        await Booking.deleteMany({ _id: { $in: createdBookingIds } });
    }
    if (createdEventIds.length) {
        await Event.deleteMany({ _id: { $in: createdEventIds } });
    }
    await User.deleteMany({ email: /@test-bulk\.com$/ });
    await mongoose.connection.close();
});

test("ErrorLog 3-State Lifecycle: transitions pending -> in_progress -> resolved and syncs isResolved + filters", async () => {
    const errDoc = await ErrorLog.create({
        message: "Payment timeout error test-3state",
        route: "/api/test-3state",
        method: "POST",
        severity: "error",
    });
    createdErrorIds.push(errDoc._id);

    assert.equal(errDoc.status, "pending");
    assert.equal(errDoc.isResolved, false);

    // 1. Move to in_progress
    const res1 = mockRes();
    await updateErrorStatus(
        { params: { id: errDoc._id.toString() }, body: { status: "in_progress" }, user: headAdminUser },
        res1,
        (e) => { throw e; }
    );
    assert.equal(res1.statusCode, 200);
    assert.equal(res1.body.data.error.status, "in_progress");
    assert.equal(res1.body.data.error.isResolved, false);

    // 2. Filter getErrors by in_progress
    const listRes = mockRes();
    await getErrors(
        { query: { status: "in_progress", search: "test-3state" } },
        listRes,
        (e) => { throw e; }
    );
    assert.equal(listRes.body.data.errors.length, 1);
    assert.equal(listRes.body.data.errors[0].status, "in_progress");
    assert.ok(listRes.body.data.statusCounts.in_progress >= 1);

    // 3. Move to resolved
    const res2 = mockRes();
    await updateErrorStatus(
        { params: { id: errDoc._id.toString() }, body: { status: "resolved" }, user: headAdminUser },
        res2,
        (e) => { throw e; }
    );
    assert.equal(res2.body.data.error.status, "resolved");
    assert.equal(res2.body.data.error.isResolved, true);
    assert.ok(res2.body.data.error.resolvedAt);

    // 4. Reject invalid status
    let capturedErr = null;
    await updateErrorStatus(
        { params: { id: errDoc._id.toString() }, body: { status: "bogus" }, user: headAdminUser },
        mockRes(),
        (e) => { capturedErr = e; }
    );
    assert.equal(capturedErr?.statusCode, 400);
});

test("Admin Users: server-side pagination + bulk suspend/restore protects self and Head Admin", async () => {
    const page1Res = mockRes();
    await getAllUsers(
        { query: { page: 1, limit: 1, search: "test-bulk.com", status: "active" } },
        page1Res,
        (e) => { throw e; }
    );
    assert.equal(page1Res.body.data.users.length, 1);
    assert.ok(page1Res.body.data.pagination.total >= 4);
    assert.ok(page1Res.body.data.pagination.pageCount >= 4);

    // Bulk suspend including headAdmin self (must be skipped) and regular users (must be suspended)
    const suspendRes = mockRes();
    await bulkUpdateUsers(
        {
            user: headAdminUser,
            body: {
                userIds: [headAdminUser._id.toString(), regularUser1._id.toString(), regularUser2._id.toString()],
                action: "suspend",
            },
        },
        suspendRes,
        (e) => { throw e; }
    );
    assert.equal(suspendRes.body.data.updatedCount, 2);
    assert.equal(suspendRes.body.data.skippedCount, 1);

    // Verify restore
    const restoreRes = mockRes();
    await bulkUpdateUsers(
        {
            user: headAdminUser,
            body: {
                userIds: [regularUser1._id.toString(), regularUser2._id.toString()],
                action: "restore",
            },
        },
        restoreRes,
        (e) => { throw e; }
    );
    assert.equal(restoreRes.body.data.updatedCount, 2);
});

test("Admin Events & Organizer Attendees: server-side pagination + bulk approve/reject & bulk attendee actions", async () => {
    const ev1 = await Event.create({
        organizer: organizerUser._id,
        title: "Bulk Moderation Event One",
        description: "Test bulk event moderation.",
        date: new Date(Date.now() + 86400000 * 5),
        time: "10:00 AM",
        eventType: "public",
        approvalStatus: "pending",
        tickets: [{ name: "General", price: 25, quantity: 50, sold: 2 }],
    });
    const ev2 = await Event.create({
        organizer: organizerUser._id,
        title: "Bulk Moderation Event Two",
        description: "Test bulk event moderation.",
        date: new Date(Date.now() + 86400000 * 7),
        time: "02:00 PM",
        eventType: "public",
        approvalStatus: "pending",
        tickets: [{ name: "VIP", price: 100, quantity: 20, sold: 1 }],
    });
    createdEventIds.push(ev1._id, ev2._id);

    const eventsPage1 = mockRes();
    await getAllEvents(
        { query: { page: 1, limit: 1, search: "Bulk Moderation Event", status: "pending" } },
        eventsPage1,
        (e) => { throw e; }
    );
    assert.equal(eventsPage1.body.data.events.length, 1);
    assert.equal(eventsPage1.body.data.pagination.total, 2);
    assert.equal(eventsPage1.body.data.pagination.pageCount, 2);

    const bulkAppRes = mockRes();
    await bulkModerateEvents(
        {
            user: headAdminUser,
            body: { eventIds: [ev1._id.toString(), ev2._id.toString()], action: "approve" },
        },
        bulkAppRes,
        (e) => { throw e; }
    );
    assert.equal(bulkAppRes.body.data.updatedCount, 2);

    // Seed two organizer bookings for bulk check-in / confirm pagination test
    const b1 = await Booking.create({
        user: regularUser1._id,
        organizer: organizerUser._id,
        event: ev1._id,
        ticket: { name: "General", price: 25, quantity: 1 },
        attendanceMode: "physical",
        payment: new mongoose.Types.ObjectId(),
        amountPaid: 25,
        status: "confirmed",
    });
    const b2 = await Booking.create({
        user: regularUser2._id,
        organizer: organizerUser._id,
        event: ev2._id,
        ticket: { name: "VIP", price: 100, quantity: 1 },
        attendanceMode: "online",
        payment: new mongoose.Types.ObjectId(),
        amountPaid: 100,
        status: "cancelled",
    });
    createdBookingIds.push(b1._id, b2._id);

    const orgPage1 = mockRes();
    await getOrganizerBookings(
        { user: organizerUser, query: { page: 1, limit: 1, sortBy: "amount" } },
        orgPage1,
        (e) => { throw e; }
    );
    assert.equal(orgPage1.body.data.bookings.length, 1);
    assert.equal(orgPage1.body.data.pagination.total, 2);
    assert.equal(orgPage1.body.data.pagination.pageCount, 2);
    assert.equal(orgPage1.body.data.bookings[0].amountPaid, 100);
    assert.equal(orgPage1.body.data.eventsList.length, 2);

    const bulkCheckinRes = mockRes();
    await bulkUpdateOrganizerBookings(
        {
            user: organizerUser,
            body: { bookingIds: [b1._id.toString(), b2._id.toString()], action: "checkin" },
        },
        bulkCheckinRes,
        (e) => { throw e; }
    );
    // Only confirmed booking b1 is checked in; pending booking b2 stays unchanged
    assert.equal(bulkCheckinRes.body.data.updatedCount, 1);

    const bulkConfirmRes = mockRes();
    await bulkUpdateOrganizerBookings(
        {
            user: organizerUser,
            body: { bookingIds: [b2._id.toString()], action: "confirm" },
        },
        bulkConfirmRes,
        (e) => { throw e; }
    );
    assert.equal(bulkConfirmRes.body.data.updatedCount, 1);
});
