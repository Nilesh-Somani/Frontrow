import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import Event from "../src/models/Event.js";
import User from "../src/models/User.js";
import Booking from "../src/models/Booking.js";
import connectDB from "../src/config/db.js";

let testUser;
let testOrganizer;

test.before(async () => {
    await connectDB();
    testUser = await User.create({
        userId: "book_user_" + Date.now(),
        email: `bookuser_${Date.now()}@test-booking.com`,
        password: "hashedpassword",
        role: "user",
        profile: { firstName: "Test", lastName: "Attendee" },
    });

    testOrganizer = await User.create({
        userId: "book_org_" + Date.now(),
        email: `bookorg_${Date.now()}@test-booking.com`,
        password: "hashedpassword",
        role: "organizer",
        profile: { firstName: "Event", lastName: "Host" },
    });
});

test.after(async () => {
    await Booking.deleteMany({ user: testUser?._id });
    await Event.deleteMany({ organizer: testOrganizer?._id });
    await User.deleteMany({ email: /@test-booking\.com$/ });
    await mongoose.connection.close();
});

test("Booking: Atomic ticket inventory update & overbooking guard", async () => {
    const event = await Event.create({
        organizer: testOrganizer._id,
        title: "Limited Seat Masterclass",
        description: "Intensive training with limited capacity.",
        date: new Date(Date.now() + 86400000 * 10),
        time: "11:00 AM",
        approvalStatus: "approved",
        tickets: [
            { name: "VIP Seat", price: 100, quantity: 5, sold: 0 },
        ],
    });

    // 1. Simulate booking 2 seats atomically
    const requestedQty = 2;
    const updateResult = await Event.updateOne(
        {
            _id: event._id,
            "tickets.name": "VIP Seat",
            "tickets.sold": { $lte: 5 - requestedQty },
        },
        {
            $inc: {
                "tickets.$.sold": requestedQty,
                bookingsCount: requestedQty,
            },
        }
    );

    assert.equal(updateResult.modifiedCount, 1, "Should successfully reserve 2 tickets");

    const refreshedEvent = await Event.findById(event._id);
    const vipTicket = refreshedEvent.tickets.find((t) => t.name === "VIP Seat");
    assert.equal(vipTicket.sold, 2, "Sold count should be 2");
    assert.equal(refreshedEvent.bookingsCount, 2, "bookingsCount should be 2");

    // 2. Simulate trying to book 4 seats when only 3 remain (5 - 2 = 3) -> should fail atomically
    const overbookQty = 4;
    const overbookResult = await Event.updateOne(
        {
            _id: event._id,
            "tickets.name": "VIP Seat",
            "tickets.sold": { $lte: 5 - overbookQty },
        },
        {
            $inc: {
                "tickets.$.sold": overbookQty,
                bookingsCount: overbookQty,
            },
        }
    );

    assert.equal(overbookResult.modifiedCount, 0, "Overbooking attempt must fail");

    const unmodEvent = await Event.findById(event._id);
    const unmodVip = unmodEvent.tickets.find((t) => t.name === "VIP Seat");
    assert.equal(unmodVip.sold, 2, "Sold count should remain 2");
});

test("Booking: Create booking and cancel to restore inventory", async () => {
    const event = await Event.create({
        organizer: testOrganizer._id,
        title: "Networking Gala",
        description: "Annual gala.",
        date: new Date(Date.now() + 86400000 * 20),
        time: "07:00 PM",
        approvalStatus: "approved",
        tickets: [
            { name: "Entry Ticket", price: 20, quantity: 50, sold: 2 },
        ],
    });

    const booking = await Booking.create({
        user: testUser._id,
        event: event._id,
        organizer: testOrganizer._id,
        ticket: {
            name: "Entry Ticket",
            price: 20,
            quantity: 2,
        },
        amountPaid: 40,
        payment: new mongoose.Types.ObjectId(),
        status: "confirmed",
        attendanceMode: "physical",
    });

    assert.ok(booking._id);
    assert.equal(booking.status, "confirmed");

    // Cancel booking and rollback inventory
    booking.status = "cancelled";
    await booking.save();

    await Event.updateOne(
        { _id: event._id, "tickets.name": "Entry Ticket" },
        {
            $inc: {
                "tickets.$.sold": -booking.ticket.quantity,
                bookingsCount: -booking.ticket.quantity,
            },
        }
    );

    const updatedEvent = await Event.findById(event._id);
    const ticket = updatedEvent.tickets.find((t) => t.name === "Entry Ticket");
    assert.equal(ticket.sold, 0, "Inventory should be restored after cancellation");
    assert.equal(booking.status, "cancelled");
});

test("Booking: Event name resolution and rename propagation for active bookings", async () => {
    const { getMyBookings } = await import("../src/controllers/booking.controller.js");

    const event = await Event.create({
        organizer: testOrganizer._id,
        title: "Original Hackathon Title",
        description: "Hackathon description.",
        date: new Date(Date.now() + 86400000 * 15),
        startTime: "09:00 AM",
        durationHours: 8,
        approvalStatus: "approved",
        tickets: [{ name: "Hacker Pass", price: 0, quantity: 100, sold: 1 }],
    });

    const booking = await Booking.create({
        user: testUser._id,
        event: event._id,
        organizer: testOrganizer._id,
        ticket: { name: "Hacker Pass", price: 0, quantity: 1 },
        amountPaid: 0,
        status: "confirmed",
        attendanceMode: "physical",
    });

    // 1. Initial resolution
    let responseData = null;
    const req1 = { user: testUser, query: {} };
    const res1 = {
        status: () => ({
            json: (data) => {
                responseData = data;
            },
        }),
    };

    await getMyBookings(req1, res1, () => {});
    assert.ok(responseData?.data?.bookings);
    const found1 = responseData.data.bookings.find((b) => b._id.toString() === booking._id.toString());
    assert.ok(found1);
    assert.equal(found1.resolvedEvent.title, "Original Hackathon Title");
    assert.equal(found1.canCancel, true);
    assert.equal(found1.isExpired, false);

    // 2. Organizer renames the event BEFORE it occurs
    event.title = "Updated Global Hackathon 2026";
    await event.save();

    // 3. Next fetch resolves UPDATED event title automatically without stale data
    let responseData2 = null;
    const res2 = {
        status: () => ({
            json: (data) => {
                responseData2 = data;
            },
        }),
    };

    await getMyBookings(req1, res2, () => {});
    const found2 = responseData2.data.bookings.find((b) => b._id.toString() === booking._id.toString());
    assert.ok(found2);
    assert.equal(found2.resolvedEvent.title, "Updated Global Hackathon 2026");
});

test("Booking: Status filter defaults to All and filters by Confirmed / Cancelled", async () => {
    const { getMyBookings } = await import("../src/controllers/booking.controller.js");

    const event = await Event.create({
        organizer: testOrganizer._id,
        title: "Filter Testing Summit",
        description: "Summit description.",
        date: new Date(Date.now() + 86400000 * 25),
        startTime: "10:00 AM",
        tickets: [{ name: "Standard", price: 10, quantity: 50, sold: 2 }],
    });

    // One confirmed, one cancelled
    const bConfirmed = await Booking.create({
        user: testUser._id,
        event: event._id,
        organizer: testOrganizer._id,
        ticket: { name: "Standard", price: 10, quantity: 1 },
        amountPaid: 10,
        payment: new mongoose.Types.ObjectId(),
        status: "confirmed",
        attendanceMode: "physical",
    });

    const bCancelled = await Booking.create({
        user: testUser._id,
        event: event._id,
        organizer: testOrganizer._id,
        ticket: { name: "Standard", price: 10, quantity: 1 },
        amountPaid: 10,
        payment: new mongoose.Types.ObjectId(),
        status: "cancelled",
        attendanceMode: "physical",
    });

    // 1. Default (All)
    let resDataAll;
    await getMyBookings({ user: testUser, query: {} }, { status: () => ({ json: (d) => { resDataAll = d; } }) }, () => {});
    const allIds = resDataAll.data.bookings.map((b) => b._id.toString());
    assert.ok(allIds.includes(bConfirmed._id.toString()));
    assert.ok(allIds.includes(bCancelled._id.toString()));

    // 2. Confirmed only
    let resDataConf;
    await getMyBookings({ user: testUser, query: { status: "confirmed" } }, { status: () => ({ json: (d) => { resDataConf = d; } }) }, () => {});
    const confIds = resDataConf.data.bookings.map((b) => b._id.toString());
    assert.ok(confIds.includes(bConfirmed._id.toString()));
    assert.ok(!confIds.includes(bCancelled._id.toString()));

    // 3. Cancelled only
    let resDataCanc;
    await getMyBookings({ user: testUser, query: { status: "cancelled" } }, { status: () => ({ json: (d) => { resDataCanc = d; } }) }, () => {});
    const cancIds = resDataCanc.data.bookings.map((b) => b._id.toString());
    assert.ok(!cancIds.includes(bConfirmed._id.toString()));
    assert.ok(cancIds.includes(bCancelled._id.toString()));
});

test("Booking: Cancellation authorization, idempotency, and atomic inventory rollback", async () => {
    const { cancelBooking } = await import("../src/controllers/booking.controller.js");

    const event = await Event.create({
        organizer: testOrganizer._id,
        title: "Cancel & Guard Expo",
        description: "Test expo.",
        date: new Date(Date.now() + 86400000 * 12),
        startTime: "02:00 PM",
        tickets: [{ name: "Expo Pass", price: 15, quantity: 20, sold: 3 }],
    });

    const booking = await Booking.create({
        user: testUser._id,
        event: event._id,
        organizer: testOrganizer._id,
        ticket: { name: "Expo Pass", price: 15, quantity: 3 },
        amountPaid: 45,
        payment: new mongoose.Types.ObjectId(),
        status: "confirmed",
        attendanceMode: "physical",
    });

    // 1. Unauthorized cancellation attempt (another user)
    const unauthorizedUser = { _id: new mongoose.Types.ObjectId(), role: "user" };
    let unauthorizedError = null;
    await cancelBooking({ params: { id: booking._id }, user: unauthorizedUser }, {}, (err) => {
        unauthorizedError = err;
    });
    assert.ok(unauthorizedError);
    assert.equal(unauthorizedError.statusCode, 403);

    // 2. Authorized cancellation by owner
    let cancelRes = null;
    await cancelBooking(
        { params: { id: booking._id }, user: testUser },
        { status: () => ({ json: (d) => { cancelRes = d; } }) },
        () => {}
    );
    assert.ok(cancelRes?.data?.booking);
    assert.equal(cancelRes.data.booking.status, "cancelled");

    // Inventory restored
    const refreshedEvent = await Event.findById(event._id);
    const ticket = refreshedEvent.tickets.find((t) => t.name === "Expo Pass");
    assert.equal(ticket.sold, 0, "Inventory must be reduced from 3 to 0");

    // 3. Duplicate cancellation attempt must fail
    let duplicateError = null;
    await cancelBooking({ params: { id: booking._id }, user: testUser }, {}, (err) => {
        duplicateError = err;
    });
    assert.ok(duplicateError);
    assert.equal(duplicateError.statusCode, 400);
});

test("Booking: Expired event prevents cancellation and captures historical snapshot", async () => {
    const { cancelBooking, getMyBookings } = await import("../src/controllers/booking.controller.js");

    // Event occurred in the past
    const pastEvent = await Event.create({
        organizer: testOrganizer._id,
        title: "Past Retrospective 2025",
        description: "Already completed.",
        date: new Date(Date.now() - 86400000 * 5),
        startTime: "10:00 AM",
        durationHours: 2,
        tickets: [{ name: "General", price: 5, quantity: 10, sold: 1 }],
    });

    const pastBooking = await Booking.create({
        user: testUser._id,
        event: pastEvent._id,
        organizer: testOrganizer._id,
        ticket: { name: "General", price: 5, quantity: 1 },
        amountPaid: 5,
        payment: new mongoose.Types.ObjectId(),
        status: "confirmed",
        attendanceMode: "physical",
    });

    // 1. Cancellation must be rejected
    let cancelError = null;
    await cancelBooking({ params: { id: pastBooking._id }, user: testUser }, {}, (err) => {
        cancelError = err;
    });
    assert.ok(cancelError);
    assert.equal(cancelError.statusCode, 400);
    assert.match(cancelError.message, /ended/i);

    // 2. getMyBookings captures and returns historical snapshot
    let resData;
    await getMyBookings({ user: testUser, query: {} }, { status: () => ({ json: (d) => { resData = d; } }) }, () => {});
    const found = resData.data.bookings.find((b) => b._id.toString() === pastBooking._id.toString());
    assert.ok(found);
    assert.equal(found.isExpired, true);
    assert.equal(found.canCancel, false);
    assert.equal(found.resolvedEvent.title, "Past Retrospective 2025");
});

test("Booking: Missing/deleted event handled gracefully without crashing", async () => {
    const { getMyBookings } = await import("../src/controllers/booking.controller.js");

    // Booking referencing non-existent event
    const nonExistentEventId = new mongoose.Types.ObjectId();
    const orphanBooking = await Booking.create({
        user: testUser._id,
        event: nonExistentEventId,
        organizer: testOrganizer._id,
        ticket: { name: "Ghost Ticket", price: 0, quantity: 1 },
        amountPaid: 0,
        status: "confirmed",
        attendanceMode: "physical",
    });

    let resData;
    await getMyBookings({ user: testUser, query: {} }, { status: () => ({ json: (d) => { resData = d; } }) }, () => {});
    const found = resData.data.bookings.find((b) => b._id.toString() === orphanBooking._id.toString());
    assert.ok(found);
    assert.equal(found.resolvedEvent.title, "Event no longer available");
    assert.equal(found.resolvedEvent.isMissing, true);
    assert.equal(found.canCancel, false);
});

