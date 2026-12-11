import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import nodemailer from "nodemailer";
import "../src/config/env.js";
import app from "../src/app.js";
import connectDB from "../src/config/db.js";
import User from "../src/models/User.js";
import Event from "../src/models/Event.js";
import Booking from "../src/models/Booking.js";
import Payment from "../src/models/Payment.js";
import BookingIntent from "../src/models/BookingIntent.js";
import Notification from "../src/models/Notification.js";
import generateToken from "../src/utils/generateToken.js";

let server;
let baseUrl;
let testAttendee;
let testNonBuyer;
let testOrganizer;
let testAdmin;
let publicEvent;
let privateEvent;

function authHeaders(user) {
    const token = generateToken(user, `rev-test-${user._id}`);
    return {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
    };
}

test.before(async () => {
    if (!process.env.JWT_SECRET) {
        process.env.JWT_SECRET = "test_razorpay_reviews_editions_secret";
    }
    await connectDB();
    await User.deleteMany({ email: /@test-rre\.com$/ });

    const ts = Date.now();
    testAttendee = await User.create({
        userId: `rre_buyer_${ts}`,
        email: `rre_buyer_${ts}@test-rre.com`,
        password: "hashedpassword",
        role: "user",
        profile: { firstName: "Aarav", lastName: "Patel", phone: "9876543210" },
        permissions: {
            events_view: true,
            bookings_view: true,
            bookings_create: true,
            notifications_view: true,
        },
    });

    testNonBuyer = await User.create({
        userId: `rre_guest_${ts}`,
        email: `rre_guest_${ts}@test-rre.com`,
        password: "hashedpassword",
        role: "user",
        profile: { firstName: "Riya", lastName: "Kapoor" },
        permissions: {
            events_view: true,
            bookings_view: true,
            bookings_create: true,
            notifications_view: true,
        },
    });

    testOrganizer = await User.create({
        userId: `rre_org_${ts}`,
        email: `rre_org_${ts}@test-rre.com`,
        password: "hashedpassword",
        role: "organizer",
        profile: { firstName: "Vikram", lastName: "Mehta" },
        permissions: {
            events_view: true,
            events_create: true,
            events_edit: true,
            categories_create: true,
        },
        organizerProfile: { status: "approved", isCompleted: true },
    });

    testAdmin = await User.create({
        userId: `rre_admin_${ts}`,
        email: `rre_admin_${ts}@test-rre.com`,
        password: "hashedpassword",
        role: "admin",
        profile: { firstName: "Priya", lastName: "Nair" },
        permissions: {
            events_view: true,
            events_manage: true,
            events_approve: true,
        },
    });

    publicEvent = await Event.create({
        title: `Tech Makers Expo ${ts}`,
        description: "Hands-on engineering and hardware summit.",
        eventType: "public",
        approvalStatus: "approved",
        date: new Date(Date.now() + 7 * 86400000),
        startTime: "10:00 AM",
        durationHours: 4,
        currency: "INR",
        location: {
            mode: "physical",
            physical: {
                venueSnapshot: {
                    name: "Innovation Center",
                    address: "100 Main Rd",
                    city: "Pune",
                    country: "India",
                },
            },
        },
        tickets: [{ name: "Standard Pass", price: 500, currency: "INR", quantity: 100, sold: 0 }],
        organizer: testOrganizer._id,
        organizerSnapshot: { name: "Vikram Mehta" },
    });

    privateEvent = await Event.create({
        title: `VIP Founders Roundtable ${ts}`,
        description: "Invite-only leadership gathering.",
        eventType: "private",
        approvalStatus: "approved",
        date: new Date(Date.now() + 10 * 86400000),
        startTime: "06:00 PM",
        durationHours: 2,
        currency: "INR",
        location: {
            mode: "online",
            online: { platform: "Zoom", joinUrl: "https://example.com/private-vip" },
        },
        tickets: [{ name: "VIP Pass", price: 0, currency: "INR", quantity: 25, sold: 0 }],
        organizer: testOrganizer._id,
        organizerSnapshot: { name: "Vikram Mehta" },
    });

    await Booking.create({
        user: testAttendee._id,
        event: publicEvent._id,
        organizer: testOrganizer._id,
        ticket: { name: "Standard Pass", price: 500, quantity: 1 },
        attendanceMode: "physical",
        amountPaid: 0,
        currency: "INR",
        status: "confirmed",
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
    const userIds = [testAttendee?._id, testNonBuyer?._id, testOrganizer?._id, testAdmin?._id].filter(Boolean);
    if (userIds.length > 0) {
        await Booking.deleteMany({ user: { $in: userIds } });
        await Payment.deleteMany({ user: { $in: userIds } });
        await BookingIntent.deleteMany({ user: { $in: userIds } });
        await Notification.deleteMany({ $or: [{ recipient: { $in: userIds } }, { sender: { $in: userIds } }] });
    }
    if (testOrganizer?._id) {
        await Event.deleteMany({ organizer: testOrganizer._id });
    }
    await User.deleteMany({ email: /@test-rre\.com$/ });
    if (server) {
        await new Promise((resolve) => server.close(resolve));
    }
    await mongoose.connection.close();
});

test("Razorpay Dual Mode Config & Create Order Payload: controlled by PlatformSettings and ignores client paymentMode override", async () => {
    const cfgRes = await fetch(`${baseUrl}/api/payments/config`, {
        headers: authHeaders(testAttendee),
    });
    assert.equal(cfgRes.status, 200);
    const cfgJson = await cfgRes.json();
    assert.ok(["test", "live"].includes(cfgJson.data.defaultMode));
    assert.equal(cfgJson.data.activeMode, cfgJson.data.defaultMode);
    assert.equal(cfgJson.data.razorpayTestMode, cfgJson.data.activeMode === "test");
    assert.equal(typeof cfgJson.data.modes?.test?.enabled, "boolean");
    assert.equal(typeof cfgJson.data.modes?.live?.enabled, "boolean");
    assert.equal(cfgJson.data.modes?.test?.keyId, undefined, "Non-admin user must not receive keyId in /config");
    assert.equal(cfgJson.data.modes?.test?.keySecret, undefined, "Never expose secret to client");

    // Create Test Mode order and verify order metadata + notes are passed
    const orderRes = await fetch(`${baseUrl}/api/payments/create-order`, {
        method: "POST",
        headers: authHeaders(testAttendee),
        body: JSON.stringify({
            eventId: publicEvent._id,
            ticketName: "Standard Pass",
            quantity: 2,
            paymentMode: "test",
            paymentMethod: "upi",
            attendanceMode: "physical",
            attendee: {
                first_name: "Aarav",
                last_name: "Patel",
                email: testAttendee.email,
                phone: "9876543210",
                city: "Pune",
                state: "MH",
            },
        }),
    });
    assert.equal(orderRes.status, 200);
    const orderJson = await orderRes.json();
    assert.equal(orderJson.data.mode, "test");
    assert.ok(orderJson.data.orderId);
    assert.equal(orderJson.data.amount, 118000); // 2 * 500 * 1.18 * 100
    assert.equal(orderJson.data.notes.ticketName, "Standard Pass");
    assert.equal(orderJson.data.notes.quantity, "2");
    assert.equal(orderJson.data.notes.attendeeEmail, testAttendee.email);

    // Regular users attempting to override paymentMode in request body must be ignored (server enforces PlatformSettings)
    const overrideRes = await fetch(`${baseUrl}/api/payments/create-order`, {
        method: "POST",
        headers: authHeaders(testAttendee),
        body: JSON.stringify({
            eventId: publicEvent._id,
            ticketName: "Standard Pass",
            quantity: 1,
            paymentMode: "live",
            attendanceMode: "physical",
            attendee: { first_name: "Aarav", last_name: "Patel", email: testAttendee.email },
        }),
    });
    assert.equal(overrideRes.status, 200);
    const overrideJson = await overrideRes.json();
    assert.equal(overrideJson.data.mode, cfgJson.data.activeMode);
});

test("Event Reviews: purchase eligibility, photo attachments, duplicate block, and admin takedown/restore", async () => {
    // 1. Non-buyer is ineligible & blocked with 403
    const nonBuyerEligRes = await fetch(`${baseUrl}/api/events/${publicEvent._id}/reviews/eligibility`, {
        headers: authHeaders(testNonBuyer),
    });
    assert.equal(nonBuyerEligRes.status, 200);
    const nonBuyerElig = await nonBuyerEligRes.json();
    assert.equal(nonBuyerElig.data.eligible, false);
    assert.equal(nonBuyerElig.data.hasPurchasedTicket, false);

    const blockedRes = await fetch(`${baseUrl}/api/events/${publicEvent._id}/reviews`, {
        method: "POST",
        headers: authHeaders(testNonBuyer),
        body: JSON.stringify({ rating: 5, comment: "Tried without ticket" }),
    });
    assert.equal(blockedRes.status, 403);

    // 2. Confirmed ticket buyer is eligible & can post review with uploaded photos
    const buyerEligRes = await fetch(`${baseUrl}/api/events/${publicEvent._id}/reviews/eligibility`, {
        headers: authHeaders(testAttendee),
    });
    assert.equal(buyerEligRes.status, 200);
    const buyerElig = await buyerEligRes.json();
    assert.equal(buyerElig.data.eligible, true);
    assert.equal(buyerElig.data.hasPurchasedTicket, true);

    const submitRes = await fetch(`${baseUrl}/api/events/${publicEvent._id}/reviews`, {
        method: "POST",
        headers: authHeaders(testAttendee),
        body: JSON.stringify({
            rating: 4,
            comment: "Well organized event with great hardware booths!",
            images: [{ url: "/uploads/test-review-photo.jpg", alt: "Booth floor" }],
        }),
    });
    assert.equal(submitRes.status, 201);
    const submitJson = await submitRes.json();
    assert.equal(submitJson.data.rating, 4);
    assert.equal(submitJson.data.reviews.length, 1);
    assert.equal(submitJson.data.reviews[0].images[0].url, "/uploads/test-review-photo.jpg");
    const reviewId = submitJson.data.review._id;

    // 3. Duplicate review returns 409
    const dupRes = await fetch(`${baseUrl}/api/events/${publicEvent._id}/reviews`, {
        method: "POST",
        headers: authHeaders(testAttendee),
        body: JSON.stringify({ rating: 5, comment: "Second attempt" }),
    });
    assert.equal(dupRes.status, 409);

    // 4. Non-admin cannot take down review
    const unauthorizedModRes = await fetch(
        `${baseUrl}/api/events/${publicEvent._id}/reviews/${reviewId}/takedown`,
        {
            method: "PATCH",
            headers: authHeaders(testNonBuyer),
            body: JSON.stringify({ action: "takedown", reason: "No permission" }),
        }
    );
    assert.equal(unauthorizedModRes.status, 403);

    // 5. Admin takes down review -> hidden from public viewers, rating drops to 0
    const takedownRes = await fetch(
        `${baseUrl}/api/events/${publicEvent._id}/reviews/${reviewId}/takedown`,
        {
            method: "PATCH",
            headers: authHeaders(testAdmin),
            body: JSON.stringify({ action: "takedown", reason: "Spam test takedown" }),
        }
    );
    assert.equal(takedownRes.status, 200);
    const takedownJson = await takedownRes.json();
    assert.equal(takedownJson.data.rating, 0);

    const publicViewRes = await fetch(`${baseUrl}/api/events/${publicEvent._id}`);
    const publicViewJson = await publicViewRes.json();
    assert.equal(publicViewJson.data.event.reviews.length, 0);

    // Admin view still sees moderated review so it can be restored
    const adminViewRes = await fetch(`${baseUrl}/api/events/${publicEvent._id}`, {
        headers: authHeaders(testAdmin),
    });
    const adminViewJson = await adminViewRes.json();
    assert.equal(adminViewJson.data.event.reviews.length, 1);
    assert.equal(adminViewJson.data.event.reviews[0].isTakenDown, true);

    // Restore review
    const restoreRes = await fetch(
        `${baseUrl}/api/events/${publicEvent._id}/reviews/${reviewId}/takedown`,
        {
            method: "PATCH",
            headers: authHeaders(testAdmin),
            body: JSON.stringify({ action: "restore" }),
        }
    );
    assert.equal(restoreRes.status, 200);
    const restoreJson = await restoreRes.json();
    assert.equal(restoreJson.data.rating, 4);
});

test("Recurring Event Editions (1st/2nd Edition) & Private Event Email Invitations", async () => {
    // 1. Organizer creates 2nd Edition of publicEvent
    const editionRes = await fetch(`${baseUrl}/api/events/${publicEvent._id}/editions`, {
        method: "POST",
        headers: authHeaders(testOrganizer),
        body: JSON.stringify({
            date: new Date(Date.now() + 30 * 86400000).toISOString(),
            startTime: "11:00 AM",
        }),
    });
    assert.equal(editionRes.status, 201);
    const editionJson = await editionRes.json();
    const secondEdition = editionJson.data.event;
    assert.equal(secondEdition.editionNumber, 2);
    assert.equal(secondEdition.editionLabel, "2nd Edition");
    assert.equal(secondEdition.seriesId, String(publicEvent._id));

    await Event.findByIdAndUpdate(secondEdition._id, { approvalStatus: "approved" });

    const parentDetailsRes = await fetch(`${baseUrl}/api/events/${publicEvent._id}`);
    const parentDetailsJson = await parentDetailsRes.json();
    assert.ok(parentDetailsJson.data.event.editions.length >= 2);
    assert.deepEqual(
        parentDetailsJson.data.event.editions.map((e) => e.editionNumber),
        [1, 2]
    );

    // 2. Private Event Sharing via Email: existing DB user gets notification + access; non-DB email gets invite
    const origCreateTransport = nodemailer.createTransport;
    const prevSmtpUser = process.env.SMTP_USER;
    const prevSmtpPass = process.env.SMTP_PASS;
    process.env.SMTP_USER = "invites@test-rre.com";
    process.env.SMTP_PASS = "secret-test";

    const sentEmails = [];
    nodemailer.createTransport = () => ({
        sendMail: async (mail) => {
            sentEmails.push(mail);
            return { messageId: `msg_${sentEmails.length}` };
        },
    });

    try {
        // Non-invited user cannot access private event yet
        const deniedRes = await fetch(`${baseUrl}/api/events/${privateEvent._id}`, {
            headers: authHeaders(testAttendee),
        });
        assert.equal(deniedRes.status, 403);

        const externalEmail = "external.guest@example.org";
        const inviteRes = await fetch(`${baseUrl}/api/events/${privateEvent._id}/invite`, {
            method: "POST",
            headers: authHeaders(testOrganizer),
            body: JSON.stringify({
                emails: `${testAttendee.email}, ${externalEmail}`,
                message: "Join our exclusive founders table!",
            }),
        });
        assert.equal(inviteRes.status, 200);
        const inviteJson = await inviteRes.json();
        assert.equal(inviteJson.data.totalInvited, 2);

        const existingResult = inviteJson.data.results.find((r) => r.email === testAttendee.email);
        const externalResult = inviteJson.data.results.find((r) => r.email === externalEmail);
        assert.equal(existingResult.inDatabase, true);
        assert.equal(existingResult.notificationSent, true);
        assert.equal(externalResult.inDatabase, false);
        assert.equal(externalResult.notificationSent, false);

        // Verify in-app notification created for DB user
        const notif = await Notification.findOne({
            recipient: testAttendee._id,
            type: "event_invitation",
        });
        assert.ok(notif, "In-app notification must be created for existing user");

        // Verify emails dispatched to both (access link for DB user, signup link for external user)
        const existingMail = sentEmails.find((m) => m.to === testAttendee.email);
        const externalMail = sentEmails.find((m) => m.to === externalEmail);
        assert.ok(existingMail);
        assert.ok(externalMail && externalMail.text.includes("/auth/signup"));

        // Invited DB user can now view private event, while uninvited nonBuyer still gets 403
        const allowedRes = await fetch(`${baseUrl}/api/events/${privateEvent._id}`, {
            headers: authHeaders(testAttendee),
        });
        assert.equal(allowedRes.status, 200);

        const stillDeniedRes = await fetch(`${baseUrl}/api/events/${privateEvent._id}`, {
            headers: authHeaders(testNonBuyer),
        });
        assert.equal(stillDeniedRes.status, 403);
    } finally {
        nodemailer.createTransport = origCreateTransport;
        if (prevSmtpUser === undefined) delete process.env.SMTP_USER;
        else process.env.SMTP_USER = prevSmtpUser;
        if (prevSmtpPass === undefined) delete process.env.SMTP_PASS;
        else process.env.SMTP_PASS = prevSmtpPass;
    }
});
