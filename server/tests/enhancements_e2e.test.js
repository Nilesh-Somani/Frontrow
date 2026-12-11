import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import "../src/config/env.js";
import app from "../src/app.js";
import connectDB from "../src/config/db.js";
import User from "../src/models/User.js";
import Event from "../src/models/Event.js";
import Booking from "../src/models/Booking.js";
import Payment from "../src/models/Payment.js";
import BookingIntent from "../src/models/BookingIntent.js";
import ScannerAccess from "../src/models/ScannerAccess.js";
import OrganizerPayout from "../src/models/OrganizerPayout.js";
import generateToken from "../src/utils/generateToken.js";
import { buildTicketQrPayload, encryptTicketPayload, generateTicketCode } from "../src/utils/ticketCrypto.js";
import { convertAmount } from "../src/services/currency.service.js";

let server;
let baseUrl;
let organizerUser;
let buyerUser;
let approvedEvent;
let otherEvent;
let confirmedBooking;

function authHeaders(user) {
    const token = generateToken(user, `enh-test-${user._id}`);
    return {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
    };
}

test.before(async () => {
    if (!process.env.JWT_SECRET) {
        process.env.JWT_SECRET = "test_enhancements_secret";
    }
    await connectDB();
    await User.deleteMany({ email: /@test-enh\.com$/ });

    const ts = Date.now();
    organizerUser = await User.create({
        userId: `enh_org_${ts}`,
        email: `enh_org_${ts}@test-enh.com`,
        password: "hashedpassword",
        role: "organizer",
        profile: { firstName: "Elena", lastName: "Rostova", phone: "9876500001" },
        organizerProfile: { status: "approved", isCompleted: true },
        permissions: {
            events_view: true,
            events_create: true,
            events_edit: true,
            bookings_status: true,
            bookings_view: true,
            bookings_create: true,
        },
    });

    buyerUser = await User.create({
        userId: `enh_buyer_${ts}`,
        email: `enh_buyer_${ts}@test-enh.com`,
        password: "hashedpassword",
        role: "user",
        profile: { firstName: "Kabir", lastName: "Sen", phone: "9876500002" },
        settings: {
            billing: {
                address: "42 Park Street",
                city: "Kolkata",
                state: "WB",
                zip: "700016",
                country: "India",
                taxId: "19AABCU9603R1ZM",
                businessName: "Sen Studios",
            },
        },
        permissions: {
            events_view: true,
            bookings_view: true,
            bookings_create: true,
        },
    });

    const today = new Date();
    approvedEvent = await Event.create({
        organizer: organizerUser._id,
        title: `Enhancement Live Summit ${ts}`,
        description: "Today live event for scanner & currency testing.",
        eventType: "public",
        approvalStatus: "approved",
        date: today,
        startsAt: new Date(today.getTime() - 3600 * 1000),
        endsAt: new Date(today.getTime() + 4 * 3600 * 1000),
        startTime: "10:00 AM",
        durationHours: 4,
        timezone: "UTC",
        currency: "USD",
        originalCurrency: "USD",
        currencyRateMode: "fixed",
        lockedExchangeRates: { USD: 1, INR: 85, EUR: 0.9 },
        payoutConfig: {
            useDefaultMethod: false,
            primaryMethod: "upi",
            upi: { vpa: "elena@okicici", accountHolder: "Elena Rostova" },
            payoutSchedule: "during_event",
            duringEventAdvancePercent: 60,
        },
        location: {
            mode: "hybrid",
            physical: { venueSnapshot: { name: "Expo Center", address: "1 Main", city: "Mumbai" } },
            online: { platform: "Zoom", joinUrl: "https://example.com/live" },
        },
        tickets: [{ name: "VIP", price: 100, currency: "USD", originalCurrency: "USD", quantity: 50, sold: 1 }],
    });

    otherEvent = await Event.create({
        organizer: organizerUser._id,
        title: `Other Event ${ts}`,
        description: "Second event for temporary scanner scope boundary.",
        eventType: "public",
        approvalStatus: "approved",
        date: today,
        startsAt: new Date(today.getTime() - 3600 * 1000),
        endsAt: new Date(today.getTime() + 4 * 3600 * 1000),
        startTime: "11:00 AM",
        durationHours: 4,
        timezone: "UTC",
        currency: "INR",
        originalCurrency: "INR",
        location: { mode: "physical", physical: { venueSnapshot: { name: "Hall B", address: "2 Main", city: "Delhi" } } },
        tickets: [{ name: "General", price: 500, currency: "INR", originalCurrency: "INR", quantity: 50, sold: 0 }],
    });

    const bId = new mongoose.Types.ObjectId();
    const tCode = generateTicketCode(bId);
    const qrToken = encryptTicketPayload(
        buildTicketQrPayload(
            {
                _id: bId,
                event: approvedEvent._id,
                organizer: organizerUser._id,
                user: buyerUser._id,
                ticket: { name: "VIP", price: 100, quantity: 1 },
                attendee: { first_name: "Kabir", last_name: "Sen", email: buyerUser.email },
                attendanceMode: "hybrid",
                ticketCode: tCode,
            },
            approvedEvent
        )
    );

    confirmedBooking = await Booking.create({
        _id: bId,
        user: buyerUser._id,
        event: approvedEvent._id,
        organizer: organizerUser._id,
        ticket: { name: "VIP", price: 100, quantity: 1 },
        attendee: { first_name: "Kabir", last_name: "Sen", email: buyerUser.email },
        attendanceMode: "hybrid",
        amountPaid: 118,
        currency: "USD",
        originalAmountPaid: 118,
        originalCurrency: "USD",
        payment: new mongoose.Types.ObjectId(),
        ticketCode: tCode,
        qrToken,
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
    const orgId = organizerUser?._id;
    const buyerId = buyerUser?._id;
    if (orgId) {
        await ScannerAccess.deleteMany({ organizer: orgId });
        await OrganizerPayout.deleteMany({ organizer: orgId });
        await Event.deleteMany({ organizer: orgId });
    }
    if (buyerId || orgId) {
        await Booking.deleteMany({ $or: [{ user: buyerId }, { organizer: orgId }] });
        await Payment.deleteMany({ $or: [{ user: buyerId }, { organizer: orgId }] });
        await BookingIntent.deleteMany({ $or: [{ user: buyerId }, { organizer: orgId }] });
    }
    await User.deleteMany({ email: /@test-enh\.com$/ });
    if (server) {
        await new Promise((resolve) => server.close(resolve));
    }
    await mongoose.connection.close();
});

test("Billing & Razorpay Info Transfer + Environment/Test Mode Status", async () => {
    const cfgRes = await fetch(`${baseUrl}/api/payments/config`, { headers: authHeaders(buyerUser) });
    assert.equal(cfgRes.status, 200);
    const cfg = (await cfgRes.json()).data;
    assert.ok(cfg.environment);
    assert.equal(typeof cfg.isProduction, "boolean");
    assert.equal(typeof cfg.razorpayTestMode, "boolean");

    const orderRes = await fetch(`${baseUrl}/api/payments/create-order`, {
        method: "POST",
        headers: authHeaders(buyerUser),
        body: JSON.stringify({
            eventId: approvedEvent._id,
            ticketName: "VIP",
            quantity: 1,
            paymentMode: "test",
            attendanceMode: "hybrid",
            attendee: {
                first_name: "Kabir",
                last_name: "Sen",
                email: buyerUser.email,
                phone: "9876500002",
                billing_address: "42 Park Street",
                city: "Kolkata",
                state: "WB",
                zip_code: "700016",
            },
        }),
    });
    assert.equal(orderRes.status, 200);
    const orderData = (await orderRes.json()).data;
    assert.equal(orderData.originalCurrency, "USD");
    assert.equal(orderData.currencyRateMode, "fixed");
    assert.equal(orderData.notes.billingAddress, "42 Park Street");
    assert.equal(orderData.notes.billingZip, "700016");
    assert.equal(orderData.prefill.contact, "+919876500002");

    const paymentDoc = await Payment.findOne({ razorpayOrderId: orderData.orderId });
    assert.equal(paymentDoc.billingDetails.address, "42 Park Street");
    assert.equal(paymentDoc.billingDetails.taxId, "19AABCU9603R1ZM");
    assert.equal(paymentDoc.originalCurrency, "USD");
});

test("Gate Scanner Staff Access (Temporary 4 Exits & Permanent): Not Counted as Real Users & Strictly Scoped", async () => {
    const userCountBefore = await User.countDocuments();

    // 1. Batch-create 4 temporary exit gate scanners for approvedEvent
    const createRes = await fetch(`${baseUrl}/api/scanners`, {
        method: "POST",
        headers: authHeaders(organizerUser),
        body: JSON.stringify({
            scope: "temporary",
            eventId: approvedEvent._id,
            expiresHours: 12,
            gates: ["North Exit", "South Exit", "East Exit", "West Exit"],
        }),
    });
    assert.equal(createRes.status, 201);
    const created = (await createRes.json()).data.scanners;
    assert.equal(created.length, 4);

    // Must NOT increment real User count
    const userCountAfter = await User.countDocuments();
    assert.equal(userCountAfter, userCountBefore, "Gate scanner credentials must not create User accounts");

    const gate1 = created[0];
    assert.ok(gate1.accessCode && gate1.plainPasscode);

    // 2. Log in with gate1 scanner credentials
    const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            identifier: gate1.accessCode,
            password: gate1.plainPasscode,
        }),
    });
    assert.equal(loginRes.status, 200);
    const loginJson = await loginRes.json();
    const scannerToken = loginJson.data.token;
    assert.equal(loginJson.data.user.isScannerAccount, true);
    assert.equal(loginJson.data.user.role, "scanner");

    const scannerHeaders = {
        "Content-Type": "application/json",
        Authorization: `Bearer ${scannerToken}`,
    };

    // 3. Scanner can view ONLY its scoped temporary event and verify its QR
    const verifyEventsRes = await fetch(`${baseUrl}/api/bookings/organizer/verify-events`, {
        headers: scannerHeaders,
    });
    assert.equal(verifyEventsRes.status, 200);
    const verifyEventsData = (await verifyEventsRes.json()).data;
    assert.equal(verifyEventsData.events.length, 1);
    assert.equal(String(verifyEventsData.events[0]._id), String(approvedEvent._id));

    const checkInRes = await fetch(`${baseUrl}/api/bookings/verify-ticket`, {
        method: "POST",
        headers: scannerHeaders,
        body: JSON.stringify({ token: confirmedBooking.qrToken, mode: "checkin" }),
    });
    assert.equal(checkInRes.status, 200);
    const checkInJson = await checkInRes.json();
    assert.equal(checkInJson.data.outcome, "CHECKED_IN");

    // 4. Scanner is strictly blocked from non-scanner actions (booking, creating events, managing scanners)
    const forbiddenCreateEvent = await fetch(`${baseUrl}/api/events`, {
        method: "POST",
        headers: scannerHeaders,
        body: JSON.stringify({ title: "Illegal" }),
    });
    assert.equal(forbiddenCreateEvent.status, 403);

    const forbiddenScanners = await fetch(`${baseUrl}/api/scanners`, {
        headers: scannerHeaders,
    });
    assert.equal(forbiddenScanners.status, 403);

    // 5. Revoking scanner blocks subsequent requests
    const delRes = await fetch(`${baseUrl}/api/scanners/${gate1._id}`, {
        method: "DELETE",
        headers: authHeaders(organizerUser),
    });
    assert.equal(delRes.status, 200);

    const revokedAttempt = await fetch(`${baseUrl}/api/bookings/organizer/verify-events`, {
        headers: scannerHeaders,
    });
    assert.equal(revokedAttempt.status, 401);
});

test("Saved Events, Recent Activity, Drafts, Payout Preferences & Fixed Currency Rate", async () => {
    // Fixed currency rate calculation
    const converted = convertAmount(100, "USD", "INR", approvedEvent.lockedExchangeRates);
    assert.equal(converted, 8500);

    // Toggle Saved Event
    const saveRes = await fetch(`${baseUrl}/api/users/saved-events/${approvedEvent._id}`, {
        method: "POST",
        headers: authHeaders(buyerUser),
    });
    assert.equal(saveRes.status, 200);
    const saveJson = await saveRes.json();
    assert.equal(saveJson.data.saved, true);
    assert.equal(saveJson.data.savedEvents.length, 1);

    // Activity feed includes booking + saved event
    const actRes = await fetch(`${baseUrl}/api/users/activity`, {
        headers: authHeaders(buyerUser),
    });
    assert.equal(actRes.status, 200);
    const activities = (await actRes.json()).data.activities;
    assert.ok(activities.length >= 2);

    // Organizer application draft persistence
    const draftSaveRes = await fetch(`${baseUrl}/api/users/organizer-application/draft`, {
        method: "PUT",
        headers: authHeaders(buyerUser),
        body: JSON.stringify({ draft: { fields: { businessName: "Sen Events Draft" } } }),
    });
    assert.equal(draftSaveRes.status, 200);
    const draftGetRes = await fetch(`${baseUrl}/api/users/organizer-application/draft`, {
        headers: authHeaders(buyerUser),
    });
    assert.equal((await draftGetRes.json()).data.draft.fields.businessName, "Sen Events Draft");

    // Organizer payout preference update
    const payoutRes = await fetch(`${baseUrl}/api/users/organizer/payout`, {
        method: "PUT",
        headers: authHeaders(organizerUser),
        body: JSON.stringify({
            primaryMethod: "bank",
            payoutSchedule: "during_event",
            duringEventAdvancePercent: 65,
            bank: {
                accountHolder: "Elena Rostova",
                accountNumber: "1234567890",
                ifsc: "HDFC0001234",
                bankName: "HDFC",
            },
        }),
    });
    assert.equal(payoutRes.status, 200);
    const payoutJson = (await payoutRes.json()).data.payout;
    assert.equal(payoutJson.payoutSchedule, "during_event");
    assert.equal(payoutJson.duringEventAdvancePercent, 65);
});
