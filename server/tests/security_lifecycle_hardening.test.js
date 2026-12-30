import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import crypto from "crypto";
import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import "../src/config/env.js";
import app from "../src/app.js";
import connectDB from "../src/config/db.js";
import User from "../src/models/User.js";
import Event from "../src/models/Event.js";
import Booking from "../src/models/Booking.js";
import EventWaitlist from "../src/models/EventWaitlist.js";
import generateToken from "../src/utils/generateToken.js";
import { generateBase32Secret, generateTOTP, verifyTOTP } from "../src/utils/totp.js";
import { getDefaultPermissionsForRole } from "../src/config/permissions.js";
import { getOAuthConfig } from "../src/controllers/oauth.controller.js";
import { checkRateLimit, prototypePollutionGuard, generalApiLimiter } from "../src/middleware/securityGateway.middleware.js";
import { errorHandler } from "../src/middleware/error.middleware.js";
import { buildBookingConfirmationEmail } from "../src/services/bookingEmail.service.js";
import { escapeCssUrl } from "../src/utils/sanitizeHtml.js";
import { registerSseClient, closeAllSseClients } from "../src/services/notification.service.js";

if (!process.env.JWT_SECRET) {
    process.env.JWT_SECRET = "test_security_hardening_secret_12345";
}

let server;
let baseUrl;
let port;
let organizerUser;
let attendeeUser;
let otherUser;
let twoFactorUser;
let twoFactorSecret;
let organizerToken;
let attendeeToken;
let otherToken;
let slug12Event;

const createdUserIds = [];
const createdEventIds = [];
const createdBookingIds = [];
const createdWaitlistIds = [];

function unsignedNoneJwt(payload) {
    const header = Buffer.from(JSON.stringify({ alg: "none", typ: "JWT" })).toString("base64url");
    const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
    return `${header}.${body}.`;
}

test.before(async () => {
    await connectDB();
    await mongoose.connection
        .collection("ratelimitrecords")
        .deleteMany({ key: { $regex: /^(sec_hard_|auth_login:|auth_2fa:)/ } })
        .catch(() => {});

    const ts = Date.now();
    const pwd = await bcrypt.hash("HardeningPass123!", 10);
    twoFactorSecret = generateBase32Secret();

    organizerUser = await User.create({
        userId: `sec_org_${ts}`,
        email: `sec_org_${ts}@test-sec-hard.com`,
        password: pwd,
        role: "organizer",
        permissions: getDefaultPermissionsForRole("organizer"),
        profile: { firstName: "Sec", lastName: "Organizer" },
        organizerProfile: { status: "approved", isCompleted: true },
    });
    createdUserIds.push(organizerUser._id);
    organizerToken = generateToken(organizerUser, `sec-org-sess-${ts}`);

    attendeeUser = await User.create({
        userId: `sec_att_${ts}`,
        email: `sec_att_${ts}@test-sec-hard.com`,
        password: pwd,
        role: "user",
        permissions: getDefaultPermissionsForRole("user"),
        profile: { firstName: "Sec", lastName: "Attendee" },
    });
    createdUserIds.push(attendeeUser._id);
    attendeeToken = generateToken(attendeeUser, `sec-att-sess-${ts}`);

    otherUser = await User.create({
        userId: `sec_oth_${ts}`,
        email: `sec_oth_${ts}@test-sec-hard.com`,
        password: pwd,
        role: "user",
        permissions: getDefaultPermissionsForRole("user"),
        profile: { firstName: "Other", lastName: "User" },
    });
    createdUserIds.push(otherUser._id);
    otherToken = generateToken(otherUser, `sec-oth-sess-${ts}`);

    twoFactorUser = await User.create({
        userId: `sec_2fa_${ts}`,
        email: `sec_2fa_${ts}@test-sec-hard.com`,
        password: pwd,
        role: "user",
        permissions: getDefaultPermissionsForRole("user"),
        profile: { firstName: "Two", lastName: "Factor" },
        security: {
            twoFactorEnabled: true,
            twoFactorSecret,
        },
    });
    createdUserIds.push(twoFactorUser._id);

    // 12-character slug ("summer-music") that mongoose.Types.ObjectId.isValid() falsely accepts
    slug12Event = await Event.create({
        title: "Summer Music",
        description: "Event with exact 12-char slug for strict ObjectId validation.",
        organizer: organizerUser._id,
        eventType: "public",
        approvalStatus: "approved",
        allowWaitList: true,
        date: new Date(Date.now() + 7 * 86400000),
        currency: "INR",
        tickets: [{ name: "General", price: 100, currency: "INR", quantity: 10, sold: 2 }],
        bookingsCount: 2,
    });
    // Force exact 12-char slug if another test left "summer-music"
    if (slug12Event.slug !== "summer-music") {
        await Event.deleteMany({ slug: "summer-music" });
        slug12Event.slug = "summer-music";
        await slug12Event.save();
    }
    createdEventIds.push(slug12Event._id);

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
    await mongoose.connection
        .collection("ratelimitrecords")
        .deleteMany({ key: { $regex: /^(sec_hard_|auth_login:|auth_2fa:)/ } })
        .catch(() => {});
    if (createdWaitlistIds.length) {
        await EventWaitlist.deleteMany({ _id: { $in: createdWaitlistIds } });
    }
    if (createdBookingIds.length) {
        await Booking.deleteMany({ _id: { $in: createdBookingIds } });
    }
    if (createdEventIds.length) {
        await Event.deleteMany({ _id: { $in: createdEventIds } });
    }
    if (createdUserIds.length) {
        await User.deleteMany({ _id: { $in: createdUserIds } });
    }
    await mongoose.connection.close();
});

test("1. JWT algorithm pinning rejects alg=none and HS512 tokens", async () => {
    const noneToken = unsignedNoneJwt({ id: String(attendeeUser._id), role: "user" });
    const hs512Token = jwt.sign(
        { id: String(attendeeUser._id), role: "user" },
        process.env.JWT_SECRET,
        { algorithm: "HS512", expiresIn: "1h" }
    );

    const resNone = await fetch(`${baseUrl}/api/users/me`, {
        headers: { Authorization: `Bearer ${noneToken}` },
    });
    assert.equal(resNone.status, 401);

    const res512 = await fetch(`${baseUrl}/api/users/me`, {
        headers: { Authorization: `Bearer ${hs512Token}` },
    });
    assert.equal(res512.status, 401);
});

test("2. Cross-origin cookie mutation is blocked (403) while Bearer requests succeed", async () => {
    // Cross-origin POST with eh_auth_token cookie -> 403
    const csrfBlocked = await fetch(`${baseUrl}/api/notifications/read-all`, {
        method: "PATCH",
        headers: {
            Cookie: `eh_auth_token=${attendeeToken}`,
            Origin: "https://evil-attacker.example",
        },
    });
    assert.equal(csrfBlocked.status, 403);

    // Cross-origin Referer without Origin -> 403
    const refererBlocked = await fetch(`${baseUrl}/api/notifications/read-all`, {
        method: "PATCH",
        headers: {
            Cookie: `eh_auth_token=${attendeeToken}`,
            Referer: "https://evil-attacker.example/attack.html",
        },
    });
    assert.equal(refererBlocked.status, 403);

    // Production + CROSS_SITE_COOKIES=true without Origin/Referer -> 403
    const prevEnv = process.env.NODE_ENV;
    const prevCrossSite = process.env.CROSS_SITE_COOKIES;
    process.env.NODE_ENV = "production";
    process.env.CROSS_SITE_COOKIES = "true";
    try {
        const missingOriginProd = await fetch(`${baseUrl}/api/notifications/read-all`, {
            method: "PATCH",
            headers: {
                Cookie: `eh_auth_token=${attendeeToken}`,
            },
        });
        assert.equal(missingOriginProd.status, 403);
    } finally {
        process.env.NODE_ENV = prevEnv;
        if (prevCrossSite === undefined) delete process.env.CROSS_SITE_COOKIES;
        else process.env.CROSS_SITE_COOKIES = prevCrossSite;
    }

    // Bearer header bypasses cookie CSRF check cleanly -> 200
    const bearerOk = await fetch(`${baseUrl}/api/notifications/read-all`, {
        method: "PATCH",
        headers: {
            Authorization: `Bearer ${attendeeToken}`,
            Origin: "https://evil-attacker.example",
        },
    });
    assert.equal(bearerOk.status, 200);
});

test("3. OAuth getOAuthConfig prevents Host-header poisoning", () => {
    const prevClientId = process.env.GOOGLE_CLIENT_ID;
    const prevClientSecret = process.env.GOOGLE_CLIENT_SECRET;
    const prevCallbackBase = process.env.OAUTH_CALLBACK_BASE_URL;
    const prevBase = process.env.BASE_URL;
    const prevRender = process.env.RENDER_EXTERNAL_URL;
    const prevEnv = process.env.NODE_ENV;

    process.env.GOOGLE_CLIENT_ID = "cid";
    process.env.GOOGLE_CLIENT_SECRET = "csec";
    delete process.env.OAUTH_CALLBACK_BASE_URL;
    delete process.env.BASE_URL;
    delete process.env.RENDER_EXTERNAL_URL;

    try {
        const poisonedReq = {
            protocol: "https",
            get: (h) => (h.toLowerCase() === "host" ? "attacker-phish.com" : ""),
            headers: { host: "attacker-phish.com" },
        };

        // Non-production ignores arbitrary host and falls back to localhost
        process.env.NODE_ENV = "test";
        const devCfg = getOAuthConfig("google", poisonedReq);
        assert.ok(!devCfg.redirectUri.includes("attacker-phish.com"));
        assert.match(devCfg.redirectUri, /^http:\/\/localhost:/);

        // Production without configured base URL disables OAuth rather than trusting Host
        process.env.NODE_ENV = "production";
        const prodUnconfigured = getOAuthConfig("google", poisonedReq);
        assert.equal(prodUnconfigured.configured, false);
        assert.equal(prodUnconfigured.redirectUri, "");

        // Production with explicit OAUTH_CALLBACK_BASE_URL uses configured origin
        process.env.OAUTH_CALLBACK_BASE_URL = "https://api.frontrow.example";
        const prodConfigured = getOAuthConfig("google", poisonedReq);
        assert.equal(prodConfigured.configured, true);
        assert.equal(prodConfigured.redirectUri, "https://api.frontrow.example/api/auth/oauth/google/callback");
    } finally {
        process.env.NODE_ENV = prevEnv;
        if (prevClientId === undefined) delete process.env.GOOGLE_CLIENT_ID;
        else process.env.GOOGLE_CLIENT_ID = prevClientId;
        if (prevClientSecret === undefined) delete process.env.GOOGLE_CLIENT_SECRET;
        else process.env.GOOGLE_CLIENT_SECRET = prevClientSecret;
        if (prevCallbackBase === undefined) delete process.env.OAUTH_CALLBACK_BASE_URL;
        else process.env.OAUTH_CALLBACK_BASE_URL = prevCallbackBase;
        if (prevBase === undefined) delete process.env.BASE_URL;
        else process.env.BASE_URL = prevBase;
        if (prevRender === undefined) delete process.env.RENDER_EXTERNAL_URL;
        else process.env.RENDER_EXTERNAL_URL = prevRender;
    }
});

test("4. Single-use OAuth exchangeToken and 2FA tempToken reject replay attempts", async () => {
    // A. OAuth exchangeToken replay
    const exchangeCode = jwt.sign(
        {
            uid: String(attendeeUser._id),
            provider: "google",
            type: "oauth_exchange",
            jti: crypto.randomUUID(),
        },
        process.env.JWT_SECRET,
        { expiresIn: "2m" }
    );

    const ex1 = await fetch(`${baseUrl}/api/auth/oauth/exchange`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: exchangeCode }),
    });
    assert.equal(ex1.status, 200);

    const ex2 = await fetch(`${baseUrl}/api/auth/oauth/exchange`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: exchangeCode }),
    });
    assert.equal(ex2.status, 401);

    // B. 2FA tempToken replay
    const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            identifier: twoFactorUser.email,
            password: "HardeningPass123!",
        }),
    });
    assert.equal(loginRes.status, 200);
    const loginBody = await loginRes.json();
    assert.equal(loginBody.data.requires2FA, true);
    const tempToken = loginBody.data.tempToken;
    assert.ok(tempToken);

    const totpCode = generateTOTP(twoFactorSecret);
    assert.equal(verifyTOTP(twoFactorSecret, totpCode), true);

    const v1 = await fetch(`${baseUrl}/api/auth/verify-2fa`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tempToken, token: totpCode }),
    });
    assert.equal(v1.status, 200);

    const v2 = await fetch(`${baseUrl}/api/auth/verify-2fa`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tempToken, token: totpCode }),
    });
    assert.equal(v2.status, 401);
});

test("5. Login returns uniform 401 Invalid credentials for unknown identifier and wrong password", async () => {
    const unknownRes = await fetch(`${baseUrl}/api/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            identifier: "nonexistent_user_12345@example.com",
            password: "SomePassword123!",
        }),
    });
    assert.equal(unknownRes.status, 401);
    const unknownBody = await unknownRes.json();
    assert.equal(unknownBody.message, "Invalid credentials");

    const wrongPwdRes = await fetch(`${baseUrl}/api/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            identifier: attendeeUser.email,
            password: "WrongPassword123!",
        }),
    });
    assert.equal(wrongPwdRes.status, 401);
    const wrongPwdBody = await wrongPwdRes.json();
    assert.equal(wrongPwdBody.message, "Invalid credentials");
});

test("6. 12-character event slug lookup succeeds in event and waitlist controllers", async () => {
    assert.equal(slug12Event.slug.length, 12);

    const evRes = await fetch(`${baseUrl}/api/events/${slug12Event.slug}`);
    assert.equal(evRes.status, 200);
    const evBody = await evRes.json();
    assert.equal(String(evBody.data.event._id), String(slug12Event._id));

    const wlRes = await fetch(`${baseUrl}/api/events/${slug12Event.slug}/waitlist/status`);
    assert.equal(wlRes.status, 200);
    const wlBody = await wlRes.json();
    assert.equal(wlBody.data.allowWaitList, true);
});

test("7. MongoDB rate limiter resets expired window even before TTL reaper runs", async () => {
    const testKey = `sec_hard_rl_${Date.now()}`;
    const r1 = await checkRateLimit({ key: testKey, windowSeconds: 60, maxLimit: 2, blockSeconds: 60 });
    assert.equal(r1.hits, 1);
    assert.equal(r1.isBlocked, false);

    // Simulate window expiry in MongoDB prior to background TTL reaper deleting the document
    await mongoose.connection.collection("ratelimitrecords").updateOne(
        { key: testKey },
        {
            $set: {
                hits: 5,
                blockedUntil: new Date(Date.now() - 1000),
                expireAt: new Date(Date.now() - 1000),
            },
        }
    );

    const rAfterExpiry = await checkRateLimit({ key: testKey, windowSeconds: 60, maxLimit: 2, blockSeconds: 60 });
    assert.equal(rAfterExpiry.hits, 1, "Expired window must reset hits back to 1");
    assert.equal(rAfterExpiry.isBlocked, false);
    assert.equal(rAfterExpiry.remaining, 1);
});

test("8. bulkUpdateOrganizerBookings cancel restores event ticket availability, clears qrCode, and promotes waitlist", async () => {
    const soldOutEvent = await Event.create({
        title: `Bulk Cancel Parity Event ${Date.now()}`,
        description: "Tests bulk cancel restoring inventory and promoting waitlist.",
        organizer: organizerUser._id,
        eventType: "public",
        approvalStatus: "approved",
        allowWaitList: true,
        date: new Date(Date.now() + 8 * 86400000),
        currency: "INR",
        tickets: [{ name: "VIP", price: 0, currency: "INR", quantity: 2, sold: 2 }],
        bookingsCount: 2,
    });
    createdEventIds.push(soldOutEvent._id);

    const booking = await Booking.create({
        user: attendeeUser._id,
        organizer: organizerUser._id,
        event: soldOutEvent._id,
        ticket: { name: "VIP", price: 0, quantity: 2 },
        attendanceMode: "online",
        amountPaid: 0,
        qrCode: "data:image/png;base64,dummyqr",
        status: "confirmed",
    });
    createdBookingIds.push(booking._id);

    const wlEntry = await EventWaitlist.create({
        event: soldOutEvent._id,
        user: otherUser._id,
        ticketName: "VIP",
        quantity: 1,
        name: "Waitlisted Guest",
        email: otherUser.email,
        position: 1,
        status: "waiting",
    });
    createdWaitlistIds.push(wlEntry._id);

    const res = await fetch(`${baseUrl}/api/bookings/organizer/bulk`, {
        method: "PATCH",
        headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${organizerToken}`,
        },
        body: JSON.stringify({
            bookingIds: [String(booking._id)],
            action: "cancel",
        }),
    });
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.data.updatedCount, 1);

    const refreshedEvent = await Event.findById(soldOutEvent._id).lean();
    assert.equal(refreshedEvent.tickets[0].sold, 0);
    assert.equal(refreshedEvent.bookingsCount, 0);

    const refreshedBooking = await Booking.findById(booking._id).lean();
    assert.equal(refreshedBooking.status, "cancelled");
    assert.equal(refreshedBooking.qrCode, null);

    const refreshedWaitlist = await EventWaitlist.findById(wlEntry._id).lean();
    assert.equal(refreshedWaitlist.status, "notified");
});

test("9. WebRTC room auth, proxy quota guard, HTML/CSS escaping, prototype pollution depth, and safe 500s", async () => {
    // A. Unauthorized WebRTC signaling room rejected with 403
    const sigRes = await fetch(`${baseUrl}/api/notifications/signal`, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${otherToken}`,
        },
        body: JSON.stringify({
            room: `event:${slug12Event._id}`,
            type: "join",
        }),
    });
    assert.equal(sigRes.status, 403);

    // B. Currency ?force=true requires admin (403 for unauthenticated/regular user)
    const forceCurrencyRes = await fetch(`${baseUrl}/api/currency/rates?force=true`, {
        headers: { Authorization: `Bearer ${attendeeToken}` },
    });
    assert.equal(forceCurrencyRes.status, 403);

    // C. HTML & CSS escaping
    const emailPayload = buildBookingConfirmationEmail({
        booking: {
            _id: "b123",
            ticketCode: "TCK-1",
            amountPaid: 0,
            attendee: { first_name: "<script>alert(1)</script>" },
            ticket: { name: "VIP", quantity: 1 },
        },
        event: {
            title: "<img src=x onerror=alert(2)>",
            location: { mode: "online", online: { joinUrl: "javascript:alert(3)" } },
        },
    });
    assert.ok(!emailPayload.html.includes("<script>"));
    assert.ok(!emailPayload.html.includes("javascript:alert(3)"));
    assert.equal(escapeCssUrl("javascript:alert(1)"), "");
    assert.ok(escapeCssUrl("https://cdn.example.com/a'b.png").includes("%27"));

    // D. Deeply nested prototype pollution (> depth 8) does not bypass guard
    let deepPayload = JSON.parse('{"__proto__": {"polluted": true}}');
    for (let i = 0; i < 10; i++) {
        deepPayload = { nested: deepPayload };
    }
    let deepErr = null;
    prototypePollutionGuard({ body: deepPayload, query: {}, params: {} }, {}, (err) => {
        deepErr = err;
    });
    assert.ok(deepErr);
    assert.equal(deepErr.statusCode, 400);

    // E. Production 500 errorHandler hides raw error.message
    const prevEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = "production";
    try {
        let statusOut = 200;
        let jsonOut = null;
        await errorHandler(
            new Error("MONGO_INTERNAL_SECRET_CONNECTION_STRING_LEAK"),
            { originalUrl: "/api/test", method: "GET", body: {}, params: {}, query: {} },
            {
                status(code) {
                    statusOut = code;
                    return this;
                },
                json(data) {
                    jsonOut = data;
                    return this;
                },
            }
        );
        assert.equal(statusOut, 500);
        assert.equal(jsonOut.message, "Internal server error");
    } finally {
        process.env.NODE_ENV = prevEnv;
    }

    // F. generalApiLimiter keeps forged Bearer token in api_pub (180 limit) instead of api_auth (300 limit)
    let pubLimitHeader = null;
    await new Promise((resolve, reject) => {
        generalApiLimiter(
            {
                headers: { authorization: "Bearer forged.invalid.jwt" },
                ip: "127.0.0.99",
            },
            {
                setHeader(k, v) {
                    if (k === "X-RateLimit-Limit") pubLimitHeader = v;
                },
            },
            (err) => (err ? reject(err) : resolve())
        );
    });
    assert.equal(pubLimitHeader, "180");

    // G. closeAllSseClients terminates registered SSE response streams cleanly
    let ended = false;
    const mockSseRes = {
        write() {},
        on() {},
        end() {
            ended = true;
        },
    };
    registerSseClient(attendeeUser._id, mockSseRes);
    closeAllSseClients();
    assert.equal(ended, true);
});

test("10. Suspended OAuth user callback redirects to clean path /auth/signin/recovery/:token", async () => {
    const prevGoogleId = process.env.GOOGLE_CLIENT_ID;
    const prevGoogleSecret = process.env.GOOGLE_CLIENT_SECRET;
    const origFetch = globalThis.fetch;

    process.env.GOOGLE_CLIENT_ID = "mock-gid";
    process.env.GOOGLE_CLIENT_SECRET = "mock-gsec";

    const suspUser = await User.create({
        userId: `sec_oauth_susp_${Date.now()}`,
        email: `sec_oauth_susp_${Date.now()}@test-sec-hard.com`,
        password: "hashedpassword",
        role: "user",
        profile: { firstName: "Suspended", lastName: "OAuth" },
        oauth: { googleId: `goog_susp_${Date.now()}`, providers: ["google"] },
        security: { accountDeleted: true, suspensionReason: "Policy violation" },
    });
    createdUserIds.push(suspUser._id);

    globalThis.fetch = async (url, opts) => {
        if (String(url).includes("oauth2.googleapis.com/token")) {
            return { ok: true, json: async () => ({ access_token: "mock-at" }) };
        }
        if (String(url).includes("googleapis.com/oauth2/v3/userinfo")) {
            return {
                ok: true,
                json: async () => ({
                    sub: suspUser.oauth.googleId,
                    email: suspUser.email,
                    given_name: "Suspended",
                    family_name: "OAuth",
                }),
            };
        }
        return origFetch(url, opts);
    };

    try {
        const state = jwt.sign(
            { provider: "google", mode: "signin", role: "user", nonce: "susp-n1" },
            process.env.JWT_SECRET,
            { expiresIn: "10m" }
        );
        const cbRes = await fetch(
            `${baseUrl}/api/auth/oauth/google/callback?code=mock_code&state=${encodeURIComponent(state)}`,
            { redirect: "manual" }
        );
        assert.equal(cbRes.status, 302);
        const loc = cbRes.headers.get("location") || "";
        assert.ok(loc.includes("/auth/signin/recovery/"), `Expected clean recovery path, got ${loc}`);
        assert.ok(!loc.includes("?recoveryToken="), `Must not use ?recoveryToken= query param, got ${loc}`);
    } finally {
        globalThis.fetch = origFetch;
        if (prevGoogleId === undefined) delete process.env.GOOGLE_CLIENT_ID;
        else process.env.GOOGLE_CLIENT_ID = prevGoogleId;
        if (prevGoogleSecret === undefined) delete process.env.GOOGLE_CLIENT_SECRET;
        else process.env.GOOGLE_CLIENT_SECRET = prevGoogleSecret;
    }
});
