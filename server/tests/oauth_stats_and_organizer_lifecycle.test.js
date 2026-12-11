import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import jwt from "jsonwebtoken";
import "../src/config/env.js";
import app from "../src/app.js";
import connectDB from "../src/config/db.js";
import User from "../src/models/User.js";
import Event from "../src/models/Event.js";
import Booking from "../src/models/Booking.js";
import generateToken from "../src/utils/generateToken.js";
import {
    exchangeProviderCode,
    findOrCreateOAuthUser,
    getOAuthConfig,
} from "../src/controllers/oauth.controller.js";

let server;
let baseUrl;
let approvedOrg;
let pendingOrg;
let headAdminUser;
let standardUser;
const createdEventIds = [];
const createdBookingIds = [];

function makeHeaders(user) {
    const token = generateToken(user, `oauth-test-${user._id}`);
    return {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
    };
}

test.before(async () => {
    if (!process.env.JWT_SECRET) {
        process.env.JWT_SECRET = "test_oauth_stats_secret";
    }
    await connectDB();
    await User.deleteMany({ email: /@test-oauth\.com$/ });

    const ts = Date.now();
    headAdminUser = await User.findOne({ role: "headAdmin" });
    if (!headAdminUser) {
        headAdminUser = await User.create({
            userId: `ha_oauth_${ts}`,
            email: `ha_oauth_${ts}@test-oauth.com`,
            password: "hashedpassword",
            role: "headAdmin",
            profile: { firstName: "Head", lastName: "Admin" },
        });
    }

    approvedOrg = await User.create({
        userId: `apporg_oauth_${ts}`,
        email: `apporg_oauth_${ts}@test-oauth.com`,
        password: "hashedpassword",
        role: "organizer",
        organizerProfile: { status: "approved", isCompleted: true },
        profile: { firstName: "Approved", lastName: "Organizer" },
    });

    pendingOrg = await User.create({
        userId: `pendorg_oauth_${ts}`,
        email: `pendorg_oauth_${ts}@test-oauth.com`,
        password: "hashedpassword",
        role: "organizer",
        organizerProfile: { status: "pending", isCompleted: false },
        profile: { firstName: "Pending", lastName: "Organizer" },
    });

    standardUser = await User.create({
        userId: `std_oauth_${ts}`,
        email: `std_oauth_${ts}@test-oauth.com`,
        password: "hashedpassword",
        role: "user",
        profile: { firstName: "Regular", lastName: "Attendee" },
    });

    const approvedEv = await Event.create({
        organizer: approvedOrg._id,
        title: "Dynamic Stats Approved Event",
        description: "Counts in platform stats.",
        date: new Date(Date.now() + 86400000 * 14),
        time: "11:00 AM",
        eventType: "public",
        approvalStatus: "approved",
        location: {
            mode: "physical",
            physical: { venueSnapshot: { name: "Hall A", address: "123 MI Road", city: "Jaipur" } },
        },
        tickets: [{ name: "Pass", price: 50, quantity: 100, sold: 3 }],
    });

    const unapprovedEv = await Event.create({
        organizer: pendingOrg._id,
        title: "Pending Organizer Draft Event",
        description: "Awaiting admin approval.",
        date: new Date(Date.now() + 86400000 * 21),
        time: "03:00 PM",
        eventType: "public",
        approvalStatus: "pending",
        location: {
            mode: "physical",
            physical: { venueSnapshot: { name: "Hall B", address: "45 Lake Palace Rd", city: "UdaipurOnlyPending" } },
        },
        tickets: [{ name: "Pass", price: 0, quantity: 40, sold: 0 }],
    });
    createdEventIds.push(approvedEv._id, unapprovedEv._id);

    const b1 = await Booking.create({
        user: standardUser._id,
        organizer: approvedOrg._id,
        event: approvedEv._id,
        ticket: { name: "Pass", price: 50, quantity: 3 },
        attendanceMode: "physical",
        payment: new mongoose.Types.ObjectId(),
        amountPaid: 150,
        status: "confirmed",
    });
    createdBookingIds.push(b1._id);

    await new Promise((resolve) => {
        server = app.listen(0, () => {
            const addr = server.address();
            baseUrl = `http://127.0.0.1:${addr.port}`;
            resolve();
        });
    });
});

test.after(async () => {
    if (createdBookingIds.length) {
        await Booking.deleteMany({ _id: { $in: createdBookingIds } });
    }
    if (createdEventIds.length) {
        await Event.deleteMany({ _id: { $in: createdEventIds } });
    }
    await User.deleteMany({ email: /@test-oauth\.com$/ });
    if (server) {
        await new Promise((resolve) => server.close(resolve));
    }
    await mongoose.connection.close();
});

test("Public Platform Stats: computes live approved events, confirmed ticket quantities, approved organizers, and cities", async () => {
    const res = await fetch(`${baseUrl}/api/events/stats`);
    assert.equal(res.status, 200);
    const body = await res.json();
    const stats = body.data?.stats;

    assert.ok(stats.eventsHosted >= 1, "Includes approved public events");
    assert.ok(stats.happyAttendees >= 3, "Sums ticket quantities across confirmed bookings");
    assert.ok(stats.eventOrganizers >= 1, "Counts only approved organizers");
    assert.ok(stats.citiesCovered >= 1, "Counts distinct approved event cities");

    // Ensure pending organizer & unapproved city were NOT counted cleanly
    const approvedCount = await User.countDocuments({
        role: "organizer",
        "organizerProfile.status": "approved",
        "security.accountDeleted": { $ne: true },
    });
    assert.equal(stats.eventOrganizers, approvedCount);
});

test("OAuth Flow: providers discovery (Google only), config check, provider code exchange, user linking, and session code exchange", async () => {
    const provRes = await fetch(`${baseUrl}/api/auth/oauth/providers`);
    assert.equal(provRes.status, 200);
    const provBody = await provRes.json();
    assert.ok(provBody.data?.providers?.google);
    assert.equal(typeof provBody.data.providers.google.enabled, "boolean");
    assert.equal(provBody.data?.providers?.instagram, undefined, "Instagram OAuth must be removed");

    // Instagram provider is cleanly rejected
    const igUnconfRes = await fetch(`${baseUrl}/api/auth/oauth/instagram?format=json`);
    assert.equal(igUnconfRes.status, 400);
    assert.equal(getOAuthConfig("instagram"), null);

    // Unconfigured provider returns 503 JSON when format=json is passed
    const prevGoogleId = process.env.GOOGLE_CLIENT_ID;
    const prevGoogleSecret = process.env.GOOGLE_CLIENT_SECRET;
    delete process.env.GOOGLE_CLIENT_ID;
    delete process.env.GOOGLE_CLIENT_SECRET;

    const unconfRes = await fetch(`${baseUrl}/api/auth/oauth/google/mode/signin/role/user?format=json`);
    assert.equal(unconfRes.status, 503);

    // Browser OAuth error redirect uses clean semantic path (/auth/signin/error/google_not_configured) without ?, =, or +
    const redirectRes = await fetch(`${baseUrl}/api/auth/oauth/google/mode/signin/role/user`, {
        redirect: "manual",
    });
    assert.equal(redirectRes.status, 302);
    const redirectLoc = redirectRes.headers.get("location") || "";
    assert.ok(redirectLoc.endsWith("/auth/signin/error/google_not_configured"));
    assert.ok(!redirectLoc.includes("?") && !redirectLoc.includes("=") && !redirectLoc.includes("+"));

    // Configured provider exchanges code cleanly via mocked provider endpoints
    process.env.GOOGLE_CLIENT_ID = "mock-google-id";
    process.env.GOOGLE_CLIENT_SECRET = "mock-google-secret";

    const originalFetch = globalThis.fetch;
    globalThis.fetch = async (url) => {
        if (String(url).includes("oauth2.googleapis.com")) {
            return { ok: true, json: async () => ({ access_token: "google-at-123" }) };
        }
        if (String(url).includes("googleapis.com/oauth2/v3/userinfo")) {
            return {
                ok: true,
                json: async () => ({
                    sub: "goog-sub-999",
                    email: "google_oauth_user@test-oauth.com",
                    given_name: "Google",
                    family_name: "Tester",
                    picture: "https://example.com/g.png",
                }),
            };
        }
        return originalFetch(url);
    };

    try {
        const googleCfg = getOAuthConfig("google");
        const gProfile = await exchangeProviderCode(googleCfg, "sample-code");
        assert.equal(gProfile.provider, "google");
        assert.equal(gProfile.email, "google_oauth_user@test-oauth.com");

        const gUser = await findOrCreateOAuthUser(gProfile, "user");
        assert.equal(gUser.role, "user");
        assert.equal(gUser.oauth.googleId, "goog-sub-999");
        assert.equal(gUser.oauth.googleEmail, "google_oauth_user@test-oauth.com");

        // Exchange short-lived OAuth exchange code via HTTP endpoint
        globalThis.fetch = originalFetch;
        const exchangeJwt = jwt.sign(
            { uid: gUser._id.toString(), provider: "google", type: "oauth_exchange" },
            process.env.JWT_SECRET,
            { expiresIn: "2m" }
        );
        const exchangeRes = await fetch(`${baseUrl}/api/auth/oauth/exchange`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ code: exchangeJwt }),
        });
        assert.equal(exchangeRes.status, 200);
        const exchangeJson = await exchangeRes.json();
        assert.ok(exchangeJson.data?.token);
        assert.equal(exchangeJson.data?.user?.email, "google_oauth_user@test-oauth.com");
        assert.equal(exchangeJson.data?.user?.oauth?.googleConnected, true);
    } finally {
        globalThis.fetch = originalFetch;
        if (prevGoogleId === undefined) delete process.env.GOOGLE_CLIENT_ID;
        else process.env.GOOGLE_CLIENT_ID = prevGoogleId;
        if (prevGoogleSecret === undefined) delete process.env.GOOGLE_CLIENT_SECRET;
        else process.env.GOOGLE_CLIENT_SECRET = prevGoogleSecret;
    }
});

test("Public Events & Approved Organizers: unapproved events never leak publicly, subAdmin role is disallowed", async () => {
    // 1. Public /api/events must exclude pending events from unapproved organizers
    const pubEventsRes = await fetch(`${baseUrl}/api/events?search=Pending%20Organizer%20Draft%20Event`);
    assert.equal(pubEventsRes.status, 200);
    const pubEventsJson = await pubEventsRes.json();
    assert.equal(pubEventsJson.data.events.length, 0, "Pending event must NOT appear on public events endpoint");

    // 2. Pending organizer appears in Organizer Applications, NOT in approved organizers directory
    const appsRes = await fetch(`${baseUrl}/api/admin/organizers/applications?status=pending`, {
        headers: makeHeaders(headAdminUser),
    });
    assert.equal(appsRes.status, 200);
    const appsJson = await appsRes.json();
    assert.ok(
        appsJson.data.applications.some((a) => String(a._id) === String(pendingOrg._id)),
        "Pending organizer signup should appear in Organizer Applications for admin review"
    );

    const orgsRes = await fetch(`${baseUrl}/api/admin/organizers`, {
        headers: makeHeaders(headAdminUser),
    });
    assert.equal(orgsRes.status, 200);
    const orgsJson = await orgsRes.json();
    assert.equal(
        orgsJson.data.organizers.some((o) => String(o._id) === String(pendingOrg._id)),
        false,
        "Unapproved organizer must NOT be in approved organizers directory"
    );

    // 3. subAdmin role is rejected cleanly on User schema
    await assert.rejects(
        () =>
            User.create({
                userId: `sub_rej_${Date.now()}`,
                email: `sub_rej_${Date.now()}@test-oauth.com`,
                password: "hashedpassword",
                role: "subAdmin",
                profile: { firstName: "Legacy", lastName: "Sub" },
            }),
        /ValidationError|not a valid enum value/
    );
});
