import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import mongoose from "mongoose";
import connectDB from "../src/config/db.js";
import User from "../src/models/User.js";
import Event from "../src/models/Event.js";
import Booking from "../src/models/Booking.js";
import {
    encryptTicketPayload,
    decryptTicketToken,
    generateTicketCode,
    buildTicketQrPayload,
    isEventDayActive,
} from "../src/utils/ticketCrypto.js";
import {
    verifyTicketQr,
    getOrganizerVerifyEvents,
    getTicketPass,
} from "../src/controllers/booking.controller.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

let organizerUser;
let otherOrganizerUser;
let attendeeUser;

function makeMockRes() {
    let statusCode = 200;
    let body = null;
    return {
        status(code) {
            statusCode = code;
            return this;
        },
        json(data) {
            body = data;
            return this;
        },
        getResult() {
            return { statusCode, body };
        },
    };
}

test.before(async () => {
    await connectDB();
    const ts = Date.now();
    organizerUser = await User.create({
        userId: `qr_org_${ts}`,
        email: `qr_org_${ts}@test-qr.com`,
        password: "hashedpassword",
        role: "organizer",
        profile: { firstName: "Gate", lastName: "Organizer" },
    });
    otherOrganizerUser = await User.create({
        userId: `qr_other_${ts}`,
        email: `qr_other_${ts}@test-qr.com`,
        password: "hashedpassword",
        role: "organizer",
        profile: { firstName: "Other", lastName: "Organizer" },
    });
    attendeeUser = await User.create({
        userId: `qr_att_${ts}`,
        email: `qr_att_${ts}@test-qr.com`,
        password: "hashedpassword",
        role: "user",
        profile: { firstName: "Alice", lastName: "Tester" },
    });
});

test.after(async () => {
    await Booking.deleteMany({ user: attendeeUser?._id });
    await Event.deleteMany({ organizer: { $in: [organizerUser?._id, otherOrganizerUser?._id] } });
    await User.deleteMany({ email: /@test-qr\.com$/ });
    await mongoose.connection.close();
});

test("Ticket Crypto: AES-256-GCM encrypts, hides plaintext, decrypts, and rejects tampering", () => {
    const bookingId = new mongoose.Types.ObjectId();
    const eventId = new mongoose.Types.ObjectId();
    const orgId = new mongoose.Types.ObjectId();
    const userId = new mongoose.Types.ObjectId();

    const payload = {
        v: 1,
        bid: String(bookingId),
        eid: String(eventId),
        oid: String(orgId),
        uid: String(userId),
        tkt: "VIP Pass",
        qty: 2,
        mode: "physical",
        att: "Alice Tester",
        code: generateTicketCode(bookingId),
        iat: Date.now(),
    };

    const token = encryptTicketPayload(payload);
    assert.ok(token.startsWith("EH1."), "Token must carry EH1 version prefix");
    assert.equal(token.split(".").length, 4, "Token must have 4 segments");
    assert.ok(!token.includes("Alice Tester"), "Encrypted QR token must not expose attendee name");
    assert.ok(!token.includes("VIP Pass"), "Encrypted QR token must not expose ticket tier");

    const decrypted = decryptTicketToken(token);
    assert.equal(decrypted.valid, true);
    assert.equal(decrypted.payload.bid, String(bookingId));
    assert.equal(decrypted.payload.tkt, "VIP Pass");
    assert.equal(decrypted.payload.qty, 2);

    // Tamper 1 character in ciphertext
    const parts = token.split(".");
    const tamperedChar = parts[3][0] === "A" ? "B" : "A";
    parts[3] = tamperedChar + parts[3].slice(1);
    const tamperedRes = decryptTicketToken(parts.join("."));
    assert.equal(tamperedRes.valid, false, "Tampered token must fail GCM authentication");
});

test("Ticket Template: Redesigned perforated ticket HTML exists with expected structure", () => {
    const htmlPath = path.resolve(__dirname, "../src/templates/ticket.html");
    assert.ok(fs.existsSync(htmlPath));
    const html = fs.readFileSync(htmlPath, "utf-8");
    assert.ok(html.includes("perforation"), "Ticket template must include perforation divider");
    assert.ok(html.includes("notch-top") && html.includes("notch-bottom"), "Ticket template must include cutout notches");
    assert.ok(html.includes("stub"), "Ticket template must include tear-off stub");
    assert.ok(html.includes("{{ticketCode}}") && html.includes("{{qrCode}}"));
});

test("Event-Day Window & Ticket Verifier: enforces event day, organizer ownership, inspect vs checkin, and prevents duplicate entry", async () => {
    const now = new Date();
    const todayEvent = await Event.create({
        organizer: organizerUser._id,
        title: "Today Live Summit",
        description: "Happening today.",
        date: now,
        startTime: "10:00 AM",
        durationHours: 6,
        timezone: "UTC",
        startsAt: now,
        endsAt: new Date(now.getTime() + 6 * 3600 * 1000),
        approvalStatus: "approved",
        tickets: [{ name: "VIP", price: 50, quantity: 10, sold: 1 }],
    });

    const futureDate = new Date(now.getTime() + 5 * 86400000);
    const futureEvent = await Event.create({
        organizer: organizerUser._id,
        title: "Future Tech Expo",
        description: "Happening in 5 days.",
        date: futureDate,
        startTime: "10:00 AM",
        durationHours: 4,
        timezone: "UTC",
        startsAt: futureDate,
        endsAt: new Date(futureDate.getTime() + 4 * 3600 * 1000),
        approvalStatus: "approved",
        tickets: [{ name: "General", price: 20, quantity: 10, sold: 1 }],
    });

    assert.equal(isEventDayActive(todayEvent, now).isEventDay, true);
    assert.equal(isEventDayActive(futureEvent, now).isEventDay, false);

    // Create confirmed booking for todayEvent
    const bTodayId = new mongoose.Types.ObjectId();
    const bTodayCode = generateTicketCode(bTodayId);
    const bToday = await Booking.create({
        _id: bTodayId,
        user: attendeeUser._id,
        event: todayEvent._id,
        organizer: organizerUser._id,
        ticket: { name: "VIP", price: 50, quantity: 2 },
        attendee: { first_name: "Alice", last_name: "Tester", email: attendeeUser.email },
        attendanceMode: "physical",
        amountPaid: 100,
        payment: new mongoose.Types.ObjectId(),
        ticketCode: bTodayCode,
        status: "confirmed",
    });
    const bTodayToken = encryptTicketPayload(buildTicketQrPayload(bToday, todayEvent));
    bToday.qrToken = bTodayToken;
    await bToday.save();

    // Create confirmed booking for futureEvent
    const bFutureId = new mongoose.Types.ObjectId();
    const bFuture = await Booking.create({
        _id: bFutureId,
        user: attendeeUser._id,
        event: futureEvent._id,
        organizer: organizerUser._id,
        ticket: { name: "General", price: 20, quantity: 1 },
        attendee: { first_name: "Alice", last_name: "Tester", email: attendeeUser.email },
        attendanceMode: "physical",
        amountPaid: 20,
        payment: new mongoose.Types.ObjectId(),
        ticketCode: generateTicketCode(bFutureId),
        status: "confirmed",
    });
    const bFutureToken = encryptTicketPayload(buildTicketQrPayload(bFuture, futureEvent));

    // 1. Different organizer cannot verify todayEvent ticket (403)
    const resWrongOrg = makeMockRes();
    await verifyTicketQr(
        { user: otherOrganizerUser, body: { token: bTodayToken, mode: "checkin" } },
        resWrongOrg,
        (e) => { throw e; }
    );
    assert.equal(resWrongOrg.getResult().statusCode, 403);
    assert.equal(resWrongOrg.getResult().body.data.outcome, "WRONG_ORGANIZER");

    // 2. Future event cannot be verified before event day (403)
    const resNotDay = makeMockRes();
    await verifyTicketQr(
        { user: organizerUser, body: { token: bFutureToken, mode: "checkin" } },
        resNotDay,
        (e) => { throw e; }
    );
    assert.equal(resNotDay.getResult().statusCode, 403);
    assert.equal(resNotDay.getResult().body.data.outcome, "NOT_EVENT_DAY");

    // 3. Inspect mode decrypts & validates without checking in
    const resInspect = makeMockRes();
    await verifyTicketQr(
        { user: organizerUser, body: { token: bTodayToken, mode: "inspect" } },
        resInspect,
        (e) => { throw e; }
    );
    assert.equal(resInspect.getResult().statusCode, 200);
    assert.equal(resInspect.getResult().body.data.verified, true);
    assert.equal(resInspect.getResult().body.data.outcome, "VALID_FOR_ENTRY");
    assert.equal(resInspect.getResult().body.data.booking.checkIn.isCheckedIn, false);

    // 4. Check-in mode marks attendee checked in
    const resCheckin = makeMockRes();
    await verifyTicketQr(
        { user: organizerUser, body: { token: bTodayToken, mode: "checkin" } },
        resCheckin,
        (e) => { throw e; }
    );
    assert.equal(resCheckin.getResult().statusCode, 200);
    assert.equal(resCheckin.getResult().body.data.verified, true);
    assert.equal(resCheckin.getResult().body.data.outcome, "CHECKED_IN");
    assert.equal(resCheckin.getResult().body.data.booking.checkIn.isCheckedIn, true);

    // 5. Re-scanning same ticket returns ALREADY_CHECKED_IN (verified: false)
    const resDup = makeMockRes();
    await verifyTicketQr(
        { user: organizerUser, body: { token: bTodayToken, mode: "checkin" } },
        resDup,
        (e) => { throw e; }
    );
    assert.equal(resDup.getResult().statusCode, 200);
    assert.equal(resDup.getResult().body.data.verified, false);
    assert.equal(resDup.getResult().body.data.outcome, "ALREADY_CHECKED_IN");

    // 6. Organizer verify-events overview includes live checkInStats
    const resOverview = makeMockRes();
    await getOrganizerVerifyEvents({ user: organizerUser }, resOverview, (e) => { throw e; });
    assert.equal(resOverview.getResult().statusCode, 200);
    const todayItem = resOverview.getResult().body.data.events.find(
        (e) => String(e._id) === String(todayEvent._id)
    );
    assert.ok(todayItem);
    assert.equal(todayItem.eventDayInfo.isEventDay, true);
    assert.equal(todayItem.checkInStats.checkedInBookings, 1);
    assert.equal(todayItem.checkInStats.checkedInTickets, 2);

    // 7. Attendee getTicketPass returns encrypted qrToken + qrCode
    const resPass = makeMockRes();
    await getTicketPass(
        { params: { id: bToday._id }, user: attendeeUser },
        resPass,
        (e) => { throw e; }
    );
    assert.equal(resPass.getResult().statusCode, 200);
    assert.ok(resPass.getResult().body.data.booking.qrToken.startsWith("EH1."));
    assert.ok(resPass.getResult().body.data.booking.qrCode.startsWith("data:image/png;base64,"));
});
