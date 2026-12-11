import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import app from "../src/app.js";
import User from "../src/models/User.js";
import Event from "../src/models/Event.js";
import Booking from "../src/models/Booking.js";
import EventWaitlist from "../src/models/EventWaitlist.js";
import Venue from "../src/models/Venue.js";
import Notification from "../src/models/Notification.js";
import connectDB from "../src/config/db.js";
import generateToken from "../src/utils/generateToken.js";
import { computeOrganizerLockState } from "../src/utils/organizerLock.js";
import { getDefaultPermissionsForRole } from "../src/config/permissions.js";

const JWT_SECRET = process.env.JWT_SECRET || "test_jwt_secret_key_12345";
process.env.JWT_SECRET = JWT_SECRET;

let server;
let baseUrl;
let orgUser;
let orgToken;
let attendeeUser;
let attendeeToken;
let testEvent;

test.before(async () => {
    await connectDB();
    await User.deleteMany({ email: /@test-org-enhancements\.com$/ });

    const pwd = await bcrypt.hash("OrgPass123!", 10);
    orgUser = await User.create({
        userId: `org_feat_${Date.now()}`,
        email: `org_${Date.now()}@test-org-enhancements.com`,
        password: pwd,
        role: "organizer",
        permissions: getDefaultPermissionsForRole("organizer"),
        profileStatus: "completed",
        profile: { firstName: "Org", lastName: "Lead" },
        organizerProfile: {
            businessInfo: {
                businessName: "Summit Stage Co",
                phone: "9999999999",
                address: "100 Main Road, Mumbai",
            },
            isCompleted: true,
            status: "approved",
        },
    });
    orgToken = generateToken(orgUser, "sess_org_1");

    attendeeUser = await User.create({
        userId: `att_feat_${Date.now()}`,
        email: `att_${Date.now()}@test-org-enhancements.com`,
        password: pwd,
        role: "user",
        profile: { firstName: "Wait", lastName: "Attendee" },
    });
    attendeeToken = generateToken(attendeeUser, "sess_att_1");

    testEvent = await Event.create({
        title: "Waitlist & Dashboard Test Concert",
        slug: `waitlist-test-${Date.now()}`,
        description: "Concert with sold out ticket tier and waitlist enabled.",
        organizer: orgUser._id,
        date: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
        startTime: "18:00",
        durationHours: 3,
        originalCurrency: "INR",
        currency: "INR",
        approvalStatus: "approved",
        allowWaitList: true,
        location: {
            mode: "online",
            online: { platform: "Zoom" },
        },
        tickets: [{ name: "VIP", price: 500, quantity: 1, sold: 1 }],
    });

    await new Promise((resolve) => {
        server = app.listen(0, () => {
            const addr = server.address();
            baseUrl = `http://127.0.0.1:${addr.port}`;
            resolve();
        });
    });
});

test.after(async () => {
    if (server) {
        await new Promise((resolve) => server.close(resolve));
    }
    if (testEvent?._id) {
        await EventWaitlist.deleteMany({ event: testEvent._id });
        await Booking.deleteMany({ event: testEvent._id });
        await Event.deleteOne({ _id: testEvent._id });
    }
    if (orgUser?._id) {
        await Venue.deleteMany({ createdBy: orgUser._id });
        await Notification.deleteMany({ recipient: { $in: [orgUser._id, attendeeUser._id] } });
    }
    await User.deleteMany({ email: /@test-org-enhancements\.com$/ });
    await mongoose.connection.close();
});

async function apiJson(method, path, body = undefined, token = orgToken) {
    const res = await fetch(`${baseUrl}${path}`, {
        method,
        headers: {
            "Content-Type": "application/json",
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
    const data = await res.json().catch(() => ({}));
    return { status: res.status, data };
}

test("Organizer 10-day incomplete/unapproved countdown locks permissions to guest-only after deadline", async () => {
    const expiredOrg = await User.create({
        userId: `expired_org_${Date.now()}`,
        email: `expired_${Date.now()}@test-org-enhancements.com`,
        password: orgUser.password,
        role: "organizer",
        permissions: getDefaultPermissionsForRole("organizer"),
        profileStatus: "incomplete",
        profile: { firstName: "Late", lastName: "Organizer" },
        organizerProfile: {
            isCompleted: false,
            status: "pending",
            incompleteDeadlineAt: new Date(Date.now() - 60 * 60 * 1000), // 1 hour past 10-day deadline
        },
    });
    const expiredToken = generateToken(expiredOrg, "sess_exp_1");

    const state = computeOrganizerLockState(expiredOrg);
    assert.equal(state.isLocked, true);
    assert.equal(state.daysRemaining, 0);

    // Locked organizer GET /users/me reports guest-only permissions and countdown notification
    const me = await apiJson("GET", "/api/users/me", undefined, expiredToken);
    assert.equal(me.status, 200);
    assert.equal(me.data.data.organizerLockState.isLocked, true);
    assert.equal(me.data.data.permissions.events_create, false);
    assert.equal(me.data.data.permissions.events_view, true);

    // Creating a venue or event must return 403 while locked
    const deniedVenue = await apiJson(
        "POST",
        "/api/venues",
        { name: "Blocked Hall", address: "1 Main St" },
        expiredToken
    );
    assert.equal(deniedVenue.status, 403);

    // Within grace window (5 days left) -> not locked
    expiredOrg.organizerProfile.incompleteDeadlineAt = new Date(Date.now() + 5 * 24 * 60 * 60 * 1000);
    await expiredOrg.save();
    const graceState = computeOrganizerLockState(expiredOrg);
    assert.equal(graceState.isLocked, false);
    assert.equal(graceState.daysRemaining, 5);
});

test("Waitlist queue allows joining when sold out, auto-promotes on cancellation, and allows leaving", async () => {
    const status1 = await apiJson("GET", `/api/events/${testEvent._id}/waitlist/status`, undefined, attendeeToken);
    assert.equal(status1.status, 200);
    assert.equal(status1.data.data.allowWaitList, true);
    assert.equal(status1.data.data.ticketAvailability[0].soldOut, true);

    const joinRes = await apiJson(
        "POST",
        `/api/events/${testEvent._id}/waitlist`,
        { ticketName: "VIP", quantity: 1 },
        attendeeToken
    );
    assert.equal(joinRes.status, 201);
    assert.equal(joinRes.data.data.entry.position, 1);

    // Create a confirmed booking by organizer's test buyer, then cancel it -> should auto-promote waitlist position 1
    const booking = await Booking.create({
        user: orgUser._id,
        organizer: orgUser._id,
        event: testEvent._id,
        payment: new mongoose.Types.ObjectId(),
        attendanceMode: "online",
        ticket: { name: "VIP", price: 0, quantity: 1 },
        amountPaid: 0,
        currency: "INR",
        status: "confirmed",
    });

    const cancelRes = await apiJson("PATCH", `/api/bookings/${booking._id}/cancel`, {}, orgToken);
    assert.equal(cancelRes.status, 200);

    const promotedEntry = await EventWaitlist.findById(joinRes.data.data.entry._id).lean();
    assert.equal(promotedEntry.status, "notified");
    assert.ok(promotedEntry.notifiedAt);

    // Leave waitlist works cleanly
    const leaveRes = await apiJson(
        "DELETE",
        `/api/events/${testEvent._id}/waitlist`,
        { ticketName: "VIP" },
        attendeeToken
    );
    assert.equal(leaveRes.status, 200);
});

test("Organizer attendees messaging, organizer activity feed, and multi-venue CRUD work end-to-end", async () => {
    // Seed a confirmed booking for attendeeUser
    const attBooking = await Booking.create({
        user: attendeeUser._id,
        organizer: orgUser._id,
        event: testEvent._id,
        payment: new mongoose.Types.ObjectId(),
        attendanceMode: "online",
        ticket: { name: "VIP", price: 0, quantity: 1 },
        amountPaid: 0,
        currency: "INR",
        status: "confirmed",
    });

    const msgRes = await apiJson(
        "POST",
        "/api/bookings/organizer/message",
        {
            bookingIds: [String(attBooking._id)],
            subject: "Gate Entry Opens Early",
            message: "Please arrive 30 minutes before showtime.",
            sendEmailCopy: false,
        },
        orgToken
    );
    assert.equal(msgRes.status, 200);
    assert.equal(msgRes.data.data.recipientCount, 1);

    const notif = await Notification.findOne({
        recipient: attendeeUser._id,
        type: "announcement",
        title: "Gate Entry Opens Early",
    }).lean();
    assert.ok(notif, "In-app announcement notification should be created for attendee");

    const actRes = await apiJson("GET", "/api/users/organizer/activity", undefined, orgToken);
    assert.equal(actRes.status, 200);
    assert.ok(Array.isArray(actRes.data.data.activities));
    assert.ok(actRes.data.data.activities.length >= 1);

    // Multiple venues CRUD in settings
    const v1 = await apiJson(
        "POST",
        "/api/venues",
        { name: "Main Auditorium", address: "10 Civic Road", city: "Mumbai", venueType: "Auditorium", capacity: 400 },
        orgToken
    );
    assert.equal(v1.status, 201);
    const v2 = await apiJson(
        "POST",
        "/api/venues",
        { name: "Rooftop Lounge", address: "22 Skyline Ave", city: "Pune", venueType: "Outdoor", capacity: 120 },
        orgToken
    );
    assert.equal(v2.status, 201);

    const listVenues = await apiJson("GET", "/api/venues/mine", undefined, orgToken);
    assert.equal(listVenues.status, 200);
    assert.equal(listVenues.data.data.length, 2);

    const updVenue = await apiJson(
        "PUT",
        `/api/venues/${v1.data.data.venue._id}`,
        { capacity: 550 },
        orgToken
    );
    assert.equal(updVenue.status, 200);
    assert.equal(updVenue.data.data.capacity, 550);

    const delVenue = await apiJson("DELETE", `/api/venues/${v2.data.data.venue._id}`, undefined, orgToken);
    assert.equal(delVenue.status, 200);

    const listAfterDel = await apiJson("GET", "/api/venues/mine", undefined, orgToken);
    assert.equal(listAfterDel.data.data.length, 1);
});
