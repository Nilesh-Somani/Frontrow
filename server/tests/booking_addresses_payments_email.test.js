import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import crypto from "crypto";
import nodemailer from "nodemailer";
import "../src/config/env.js";
import app from "../src/app.js";
import connectDB from "../src/config/db.js";
import User from "../src/models/User.js";
import Event from "../src/models/Event.js";
import Booking from "../src/models/Booking.js";
import Payment from "../src/models/Payment.js";
import BookingIntent from "../src/models/BookingIntent.js";
import generateToken from "../src/utils/generateToken.js";
import { buildBookingConfirmationEmail, sendBookingConfirmationEmail } from "../src/services/bookingEmail.service.js";
import sendEmail from "../src/utils/sendEmail.js";

let server;
let baseUrl;
let testUser;
let testOrganizer;
let freeEvent;
let paidEvent;

function authHeaders(user) {
    const token = generateToken(user, `book-test-${user._id}`);
    return {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
    };
}

test.before(async () => {
    if (!process.env.JWT_SECRET) {
        process.env.JWT_SECRET = "test_booking_enhancements_secret";
    }
    await connectDB();
    await User.deleteMany({ email: /@test-booking-enh\.com$/ });

    const ts = Date.now();
    testUser = await User.create({
        userId: `bk_user_${ts}`,
        email: `bk_user_${ts}@test-booking-enh.com`,
        password: "hashedpassword",
        role: "user",
        profile: { firstName: "Neha", lastName: "Sharma", phone: "9988776655" },
    });

    testOrganizer = await User.create({
        userId: `bk_org_${ts}`,
        email: `bk_org_${ts}@test-booking-enh.com`,
        password: "hashedpassword",
        role: "organizer",
        organizerProfile: { status: "approved", isCompleted: true },
        profile: { firstName: "Org", lastName: "Host" },
    });

    freeEvent = await Event.create({
        organizer: testOrganizer._id,
        title: "Free Community Meetup 2026",
        description: "Open community meetup.",
        date: new Date(Date.now() + 86400000 * 10),
        time: "10:00 AM",
        eventType: "public",
        approvalStatus: "approved",
        location: {
            mode: "physical",
            physical: { venueSnapshot: { name: "City Hall", address: "12 Civic Center", city: "Jaipur" } },
        },
        tickets: [{ name: "Free Entry", price: 0, quantity: 100, sold: 0 }],
    });

    paidEvent = await Event.create({
        organizer: testOrganizer._id,
        title: "Paid Design Workshop 2026",
        description: "Hands-on design systems conference.",
        date: new Date(Date.now() + 86400000 * 15),
        time: "11:00 AM",
        eventType: "public",
        approvalStatus: "approved",
        location: {
            mode: "hybrid",
            physical: { venueSnapshot: { name: "Design Hub", address: "88 Tech Park", city: "Bengaluru" } },
            online: { platform: "Zoom", joinUrl: "https://example.com/design-hub" },
        },
        tickets: [{ name: "Pro Seat", price: 500, quantity: 50, sold: 0 }],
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
    if (testUser?._id) {
        await Booking.deleteMany({ user: testUser._id });
        await Payment.deleteMany({ user: testUser._id });
        await BookingIntent.deleteMany({ user: testUser._id });
    }
    if (freeEvent?._id || paidEvent?._id) {
        await Event.deleteMany({ _id: { $in: [freeEvent?._id, paidEvent?._id].filter(Boolean) } });
    }
    await User.deleteMany({ email: /@test-booking-enh\.com$/ });
    if (server) {
        await new Promise((resolve) => server.close(resolve));
    }
    await mongoose.connection.close();
});

test("Saved Addresses API: supports qualifiers (Main, Office, custom), default selection, and removal", async () => {
    // 1. Add first address (auto-marked default)
    const res1 = await fetch(`${baseUrl}/api/users/addresses`, {
        method: "POST",
        headers: authHeaders(testUser),
        body: JSON.stringify({
            label: "Main",
            street: "21B Baker Street",
            city: "Jaipur",
            state: "RJ",
            zipCode: "302001",
            country: "India",
        }),
    });
    assert.equal(res1.status, 201);
    const body1 = await res1.json();
    assert.equal(body1.data.addresses.length, 1);
    assert.equal(body1.data.addresses[0].label, "Main");
    assert.equal(body1.data.addresses[0].isDefault, true);

    // 2. Add second address ("Office") marked as default
    const res2 = await fetch(`${baseUrl}/api/users/addresses`, {
        method: "POST",
        headers: authHeaders(testUser),
        body: JSON.stringify({
            label: "Office",
            street: "Tower B, Tech Park",
            city: "Bengaluru",
            state: "KA",
            zipCode: "560103",
            isDefault: true,
        }),
    });
    assert.equal(res2.status, 201);
    const body2 = await res2.json();
    assert.equal(body2.data.addresses.length, 2);
    const mainAddr = body2.data.addresses.find((a) => a.label === "Main");
    const officeAddr = body2.data.addresses.find((a) => a.label === "Office");
    assert.equal(mainAddr.isDefault, false);
    assert.equal(officeAddr.isDefault, true);

    // 3. Switch default back to Main via PUT /addresses/:id/default
    const defRes = await fetch(`${baseUrl}/api/users/addresses/${mainAddr._id}/default`, {
        method: "PUT",
        headers: authHeaders(testUser),
    });
    assert.equal(defRes.status, 200);
    const defBody = await defRes.json();
    assert.equal(defBody.data.addresses.find((a) => a._id === mainAddr._id).isDefault, true);

    // 4. Delete Main -> Office automatically becomes default
    const delRes = await fetch(`${baseUrl}/api/users/addresses/${mainAddr._id}`, {
        method: "DELETE",
        headers: authHeaders(testUser),
    });
    assert.equal(delRes.status, 200);
    const delBody = await delRes.json();
    assert.equal(delBody.data.addresses.length, 1);
    assert.equal(delBody.data.addresses[0].label, "Office");
    assert.equal(delBody.data.addresses[0].isDefault, true);
});

test("Booking Checkout & Confirmation Email: records saved payment method, sends confirmation email, and builds receipt", async () => {
    const sentEmails = [];
    const origCreateTransport = nodemailer.createTransport;
    const prevSmtpUser = process.env.SMTP_USER;
    const prevSmtpPass = process.env.SMTP_PASS;

    process.env.SMTP_USER = "noreply@frontrow.test";
    process.env.SMTP_PASS = "test-smtp-pass";

    nodemailer.createTransport = () => ({
        sendMail: async (mailOptions) => {
            sentEmails.push(mailOptions);
            return { messageId: `mock-msg-${crypto.randomUUID()}` };
        },
    });

    try {
        // 1. Free ticket order dispatches booking confirmation email with attachment/HTML
        const freeOrderRes = await fetch(`${baseUrl}/api/payments/create-order`, {
            method: "POST",
            headers: authHeaders(testUser),
            body: JSON.stringify({
                eventId: freeEvent._id,
                ticketName: "Free Entry",
                quantity: 2,
                attendee: {
                    first_name: "Neha",
                    last_name: "Sharma",
                    email: "neha.attendee@test-booking-enh.com",
                    phone: "9988776655",
                    billing_address: "Tower B, Tech Park",
                    city: "Bengaluru",
                    state: "KA",
                    zip_code: "560103",
                },
                attendanceMode: "physical",
            }),
        });
        assert.equal(freeOrderRes.status, 200);
        const freeOrderJson = await freeOrderRes.json();
        assert.equal(freeOrderJson.data.isFree, true);
        assert.ok(freeOrderJson.data.booking?._id);

        // Give non-blocking email dispatch a brief tick
        await new Promise((r) => setTimeout(r, 150));
        assert.ok(sentEmails.length >= 1, "Confirmation email should be dispatched via sendEmail");
        const lastFreeMail = sentEmails[sentEmails.length - 1];
        assert.equal(lastFreeMail.to, "neha.attendee@test-booking-enh.com");
        assert.ok(lastFreeMail.subject.includes("Free Community Meetup 2026"));
        assert.ok(lastFreeMail.html.includes("Booking Confirmed"));

        // 2. Paid hybrid order with UPI payment method
        const paidOrderRes = await fetch(`${baseUrl}/api/payments/create-order`, {
            method: "POST",
            headers: authHeaders(testUser),
            body: JSON.stringify({
                eventId: paidEvent._id,
                ticketName: "Pro Seat",
                quantity: 1,
                attendanceMode: "hybrid",
                paymentMethod: "upi",
                attendee: {
                    first_name: "Neha",
                    last_name: "Sharma",
                    email: "neha.paid@test-booking-enh.com",
                },
            }),
        });
        assert.equal(paidOrderRes.status, 200);
        const paidOrderJson = await paidOrderRes.json();
        const orderId = paidOrderJson.data.orderId;

        const recordedPayment = await Payment.findOne({ razorpayOrderId: orderId });
        assert.equal(recordedPayment.paymentMethod, "upi");

        // 3. Verify payment with valid HMAC signature and confirm email is sent for paid booking
        const paymentId = `pay_test_${Date.now()}`;
        const razorpaySignature = process.env.RAZORPAY_KEY_SECRET
            ? crypto
                  .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
                  .update(`${orderId}|${paymentId}`)
                  .digest("hex")
            : `mock_sig_${crypto.randomBytes(8).toString("hex")}`;

        const verifyRes = await fetch(`${baseUrl}/api/payments/verify`, {
            method: "POST",
            headers: authHeaders(testUser),
            body: JSON.stringify({
                razorpay_order_id: orderId,
                razorpay_payment_id: paymentId,
                razorpay_signature: razorpaySignature,
            }),
        });
        assert.equal(verifyRes.status, 200);
        const verifyJson = await verifyRes.json();
        assert.ok(verifyJson.data.booking?._id);

        await new Promise((r) => setTimeout(r, 150));
        const paidMail = sentEmails.find((m) => m.to === "neha.paid@test-booking-enh.com");
        assert.ok(paidMail, "Paid booking verification must dispatch confirmation email");
        assert.ok(paidMail.text.includes("https://example.com/design-hub"), "Hybrid email must include join URL");

        // 4. Direct helper smoke test for sendEmail & buildBookingConfirmationEmail
        const directPreview = buildBookingConfirmationEmail({
            booking: verifyJson.data.booking,
            event: paidEvent,
        });
        assert.ok(directPreview.subject.includes("Paid Design Workshop 2026"));

        const directSend = await sendBookingConfirmationEmail({
            booking: verifyJson.data.booking,
            event: paidEvent,
            toEmail: "direct@test-booking-enh.com",
        });
        assert.equal(directSend.sent, true);
        assert.ok(await sendEmail("smoke@test-booking-enh.com", "Subject", "Body"));
    } finally {
        nodemailer.createTransport = origCreateTransport;
        if (prevSmtpUser === undefined) delete process.env.SMTP_USER;
        else process.env.SMTP_USER = prevSmtpUser;
        if (prevSmtpPass === undefined) delete process.env.SMTP_PASS;
        else process.env.SMTP_PASS = prevSmtpPass;
    }
});
