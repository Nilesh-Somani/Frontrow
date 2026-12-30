import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import jwt from "jsonwebtoken";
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
import Notification from "../src/models/Notification.js";
import PlatformSettings, { updatePlatformSettings } from "../src/models/PlatformSettings.js";
import generateToken from "../src/utils/generateToken.js";
import {
    resolveStripeCredentials,
    getAvailableStripeModes,
    createStripeCheckoutSession,
    retrieveStripeCheckoutSession,
} from "../src/config/stripe.js";

let server;
let baseUrl;
let headAdmin;
let buyerUser;
let organizerUser;
let paidEvent;

function authHeaders(user) {
    const token = generateToken(user, `gos-test-${user._id}`);
    return {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
    };
}

test.before(async () => {
    if (!process.env.JWT_SECRET) {
        process.env.JWT_SECRET = "test_google_otp_stripe_secret";
    }
    await connectDB();
    await User.deleteMany({ email: /@test-gos\.com$/ });
    await PlatformSettings.deleteMany({ key: "global" });
    await mongoose.connection.collection("ratelimitrecords").deleteMany({}).catch(() => {});

    const ts = Date.now();
    headAdmin = await User.findOne({ role: "headAdmin" });
    if (!headAdmin) {
        headAdmin = await User.create({
            userId: `ha_gos_${ts}`,
            email: `ha_gos_${ts}@test-gos.com`,
            password: "hashedpassword123",
            role: "headAdmin",
            profile: { firstName: "Head", lastName: "Admin" },
        });
    }

    buyerUser = await User.create({
        userId: `buyer_gos_${ts}`,
        email: `buyer_gos_${ts}@test-gos.com`,
        password: "hashedpassword123",
        role: "user",
        profile: { firstName: "Ananya", lastName: "Rao", phone: "9876543210" },
        permissions: {
            events_view: true,
            bookings_view: true,
            bookings_create: true,
            notifications_view: true,
        },
    });

    organizerUser = await User.create({
        userId: `org_gos_${ts}`,
        email: `org_gos_${ts}@test-gos.com`,
        password: "hashedpassword123",
        role: "organizer",
        organizerProfile: { status: "approved", isCompleted: true },
        profile: { firstName: "Rohan", lastName: "Kapoor" },
    });

    paidEvent = await Event.create({
        title: `Stripe & Gateway Summit ${ts}`,
        description: "Multi-gateway checkout test event.",
        eventType: "public",
        approvalStatus: "approved",
        date: new Date(Date.now() + 10 * 86400000),
        startTime: "09:30 AM",
        durationHours: 3,
        currency: "INR",
        location: {
            mode: "online",
            online: { platform: "Zoom", joinUrl: "https://example.com/gos-summit" },
        },
        tickets: [{ name: "VIP", price: 1000, currency: "INR", quantity: 50, sold: 0 }],
        organizer: organizerUser._id,
        organizerSnapshot: { name: "Rohan Kapoor" },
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
    const userIds = [buyerUser?._id, organizerUser?._id].filter(Boolean);
    if (userIds.length > 0) {
        await Booking.deleteMany({ user: { $in: userIds } });
        await Payment.deleteMany({ user: { $in: userIds } });
        await BookingIntent.deleteMany({ user: { $in: userIds } });
        await Notification.deleteMany({ $or: [{ recipient: { $in: userIds } }, { sender: { $in: userIds } }] });
    }
    if (paidEvent?._id) {
        await Event.deleteMany({ _id: paidEvent._id });
    }
    await PlatformSettings.deleteMany({ key: "global" });
    await mongoose.connection.collection("ratelimitrecords").deleteMany({}).catch(() => {});
    await User.deleteMany({ email: /@test-gos\.com$/ });
    if (server) {
        await new Promise((resolve) => server.close(resolve));
    }
    await mongoose.connection.close();
});

test("1. Instagram OAuth removed & Google Auth admin toggle enforces providers/initiate/callback", async () => {
    const prevGoogleId = process.env.GOOGLE_CLIENT_ID;
    const prevGoogleSecret = process.env.GOOGLE_CLIENT_SECRET;
    process.env.GOOGLE_CLIENT_ID = "mock-google-client-id";
    process.env.GOOGLE_CLIENT_SECRET = "mock-google-client-secret";

    try {
        // 1. Instagram is completely rejected
        const igJson = await fetch(`${baseUrl}/api/auth/oauth/instagram?format=json`);
        assert.equal(igJson.status, 400);

        const igRedirect = await fetch(`${baseUrl}/api/auth/oauth/instagram`, { redirect: "manual" });
        assert.equal(igRedirect.status, 302);
        assert.ok((igRedirect.headers.get("location") || "").endsWith("/auth/signin/error/unsupported_provider"));

        // 2. Providers defaults to Google enabled=true, configured=true, no Instagram
        const prov1 = await (await fetch(`${baseUrl}/api/auth/oauth/providers`)).json();
        assert.equal(prov1.data.providers.google.enabled, true);
        assert.equal(prov1.data.providers.google.configured, true);
        assert.equal(prov1.data.providers.instagram, undefined);

        // 3. Admin disables googleAuthEnabled
        const disableRes = await fetch(`${baseUrl}/api/admin/settings`, {
            method: "PUT",
            headers: authHeaders(headAdmin),
            body: JSON.stringify({ googleAuthEnabled: false }),
        });
        assert.equal(disableRes.status, 200);
        const disableJson = await disableRes.json();
        assert.equal(disableJson.data.settings.googleAuthEnabled, false);
        assert.equal(disableJson.data.oauthProviders.google.configured, true);

        const prov2 = await (await fetch(`${baseUrl}/api/auth/oauth/providers`)).json();
        assert.equal(prov2.data.providers.google.enabled, false);

        // 4. Initiate OAuth blocked with 403 (JSON) or redirect to google_auth_disabled
        const initBlockedJson = await fetch(`${baseUrl}/api/auth/oauth/google?format=json`);
        assert.equal(initBlockedJson.status, 403);

        const initBlockedRedir = await fetch(`${baseUrl}/api/auth/oauth/google/mode/signup`, { redirect: "manual" });
        assert.equal(initBlockedRedir.status, 302);
        assert.ok((initBlockedRedir.headers.get("location") || "").endsWith("/auth/signup/error/google_auth_disabled"));

        // 5. Callback also respects googleAuthEnabled === false
        const stateJwt = jwt.sign(
            { provider: "google", mode: "signin", role: "user", nonce: "n1" },
            process.env.JWT_SECRET,
            { expiresIn: "10m" }
        );
        const cbBlocked = await fetch(
            `${baseUrl}/api/auth/oauth/google/callback?code=abc&state=${encodeURIComponent(stateJwt)}`,
            { redirect: "manual" }
        );
        assert.equal(cbBlocked.status, 302);
        assert.ok((cbBlocked.headers.get("location") || "").endsWith("/auth/signin/error/google_auth_disabled"));

        // Re-enable Google auth
        await updatePlatformSettings({ googleAuthEnabled: true }, headAdmin._id);
    } finally {
        if (prevGoogleId === undefined) delete process.env.GOOGLE_CLIENT_ID;
        else process.env.GOOGLE_CLIENT_ID = prevGoogleId;
        if (prevGoogleSecret === undefined) delete process.env.GOOGLE_CLIENT_SECRET;
        else process.env.GOOGLE_CLIENT_SECRET = prevGoogleSecret;
    }
});

test("2. Unconnected Google OAuth -> Email OTP challenge -> verify/resend -> direct login -> connect & disconnect", async () => {
    await mongoose.connection.collection("ratelimitrecords").deleteMany({}).catch(() => {});
    const prevGoogleId = process.env.GOOGLE_CLIENT_ID;
    const prevGoogleSecret = process.env.GOOGLE_CLIENT_SECRET;
    const prevSmtpUser = process.env.SMTP_USER;
    const prevSmtpPass = process.env.SMTP_PASS;
    const origCreateTransport = nodemailer.createTransport;
    const origFetch = globalThis.fetch;

    process.env.GOOGLE_CLIENT_ID = "mock-google-client-id";
    process.env.GOOGLE_CLIENT_SECRET = "mock-google-client-secret";
    process.env.SMTP_USER = "noreply@frontrow.test";
    process.env.SMTP_PASS = "test-smtp-pass";

    const sentEmails = [];
    nodemailer.createTransport = () => ({
        sendMail: async (mailOptions) => {
            sentEmails.push(mailOptions);
            return { messageId: `msg-${crypto.randomUUID()}` };
        },
    });

    let activeGoogleProfile = {
        sub: "goog-existing-101",
        email: buyerUser.email,
        given_name: "Ananya",
        family_name: "Rao",
        picture: "https://example.com/ananya.png",
    };

    globalThis.fetch = async (url, opts) => {
        if (String(url).includes("oauth2.googleapis.com/token")) {
            return { ok: true, json: async () => ({ access_token: "mock-access-token" }) };
        }
        if (String(url).includes("googleapis.com/oauth2/v3/userinfo")) {
            return { ok: true, json: async () => activeGoogleProfile };
        }
        return origFetch(url, opts);
    };

    try {
        // A. Existing user without googleId triggers Email OTP challenge
        const stateExisting = jwt.sign(
            { provider: "google", mode: "signin", role: "user", nonce: "n-exist" },
            process.env.JWT_SECRET,
            { expiresIn: "10m" }
        );
        const cb1 = await fetch(
            `${baseUrl}/api/auth/oauth/google/callback?code=code1&state=${encodeURIComponent(stateExisting)}`,
            { redirect: "manual" }
        );
        assert.equal(cb1.status, 302);
        const loc1 = cb1.headers.get("location") || "";
        assert.ok(loc1.includes("/auth/oauth/callback/provider/google/challenge/"));
        const challengeToken1 = decodeURIComponent(loc1.split("/challenge/")[1]);

        assert.equal(sentEmails.length, 1);
        assert.equal(sentEmails[0].to, buyerUser.email);
        const otpMatch1 = sentEmails[0].text.match(/\b(\d{6})\b/);
        assert.ok(otpMatch1, "Email must contain 6-digit OTP");
        const otp1 = otpMatch1[1];

        // Wrong OTP fails
        const badVerify = await origFetch(`${baseUrl}/api/auth/oauth/verify-connect-otp`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ challengeToken: challengeToken1, otp: "000000" }),
        });
        assert.equal(badVerify.status, 400);

        // Correct OTP succeeds, connects Google, and issues session
        const goodVerify = await origFetch(`${baseUrl}/api/auth/oauth/verify-connect-otp`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ challengeToken: challengeToken1, otp: otp1 }),
        });
        assert.equal(goodVerify.status, 200);
        const verifyJson = await goodVerify.json();
        assert.ok(verifyJson.data.token);
        assert.equal(verifyJson.data.connected, true);
        assert.equal(verifyJson.data.user.oauth.googleConnected, true);
        assert.equal(verifyJson.data.user.oauth.googleEmail, buyerUser.email);
        assert.equal(verifyJson.data.user.oauth.pendingGoogleOtpHash, undefined);
        assert.equal(verifyJson.data.user.oauth.instagramId, undefined);

        // Replay of same challengeToken is blocked (single-use)
        const replayVerify = await origFetch(`${baseUrl}/api/auth/oauth/verify-connect-otp`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ challengeToken: challengeToken1, otp: otp1 }),
        });
        assert.equal(replayVerify.status, 400);

        // B. Already-connected user logs in directly via exchange code (no OTP)
        const cbDirect = await fetch(
            `${baseUrl}/api/auth/oauth/google/callback?code=code2&state=${encodeURIComponent(stateExisting)}`,
            { redirect: "manual" }
        );
        assert.equal(cbDirect.status, 302);
        const locDirect = cbDirect.headers.get("location") || "";
        assert.ok(locDirect.includes("/auth/oauth/callback/provider/google/code/"));
        assert.equal(sentEmails.length, 1, "Connected user must not receive another OTP email");

        const activeToken = verifyJson.data.token;
        const activeHeaders = {
            "Content-Type": "application/json",
            Authorization: `Bearer ${activeToken}`,
        };

        // C. Disconnect Google account via POST /api/users/oauth/google/disconnect
        const discRes = await origFetch(`${baseUrl}/api/users/oauth/google/disconnect`, {
            method: "POST",
            headers: activeHeaders,
        });
        assert.equal(discRes.status, 200);
        const discJson = await discRes.json();
        assert.equal(discJson.data.oauth.googleConnected, false);
        assert.equal(discJson.data.oauth.googleEmail, "");
        assert.deepEqual(discJson.data.oauth.providers, []);

        // D. Initiate connect mode with auth cookie -> callback connects Google and redirects to /connected/1
        const initConnectRes = await origFetch(
            `${baseUrl}/api/auth/oauth/google/mode/connect`,
            {
                redirect: "manual",
                headers: { Cookie: `eh_auth_token=${activeToken}` },
            }
        );
        assert.equal(initConnectRes.status, 302);
        const googleAuthLoc = initConnectRes.headers.get("location") || "";
        const authUrlObj = new URL(googleAuthLoc);
        const connectState = authUrlObj.searchParams.get("state");
        assert.ok(connectState);

        const cbConnect = await fetch(
            `${baseUrl}/api/auth/oauth/google/callback?code=code3&state=${encodeURIComponent(connectState)}`,
            { redirect: "manual" }
        );
        assert.equal(cbConnect.status, 302);
        assert.ok((cbConnect.headers.get("location") || "").endsWith("/auth/oauth/callback/provider/google/connected/1"));

        const meAfterConnect = await (
            await origFetch(`${baseUrl}/api/users/me`, { headers: activeHeaders })
        ).json();
        assert.equal(meAfterConnect.data.oauth.googleConnected, true);
        assert.equal(meAfterConnect.data.settings.paymentMethods, undefined);

        // E. Brand-new unconnected Google user -> OTP challenge -> Resend OTP -> Verify creates user
        await mongoose.connection.collection("ratelimitrecords").deleteMany({}).catch(() => {});
        const newGoogleEmail = `new_google_${Date.now()}@test-gos.com`;
        activeGoogleProfile = {
            sub: `goog-new-${Date.now()}`,
            email: newGoogleEmail,
            given_name: "New",
            family_name: "Member",
            picture: "https://example.com/new.png",
        };
        const stateNew = jwt.sign(
            { provider: "google", mode: "signup", role: "user", nonce: "n-new" },
            process.env.JWT_SECRET,
            { expiresIn: "10m" }
        );
        const cbNew = await fetch(
            `${baseUrl}/api/auth/oauth/google/callback?code=code4&state=${encodeURIComponent(stateNew)}`,
            { redirect: "manual" }
        );
        assert.equal(cbNew.status, 302);
        const locNew = cbNew.headers.get("location") || "";
        assert.ok(locNew.includes("/auth/oauth/callback/provider/google/challenge/"));
        const newChallenge1 = decodeURIComponent(locNew.split("/challenge/")[1]);

        // Resend OTP
        const resendRes = await origFetch(`${baseUrl}/api/auth/oauth/resend-connect-otp`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ challengeToken: newChallenge1 }),
        });
        assert.equal(resendRes.status, 200);
        const resendJson = await resendRes.json();
        assert.equal(resendJson.data.emailConfigured, true);
        assert.ok(resendJson.data.challengeToken);
        const newChallenge2 = resendJson.data.challengeToken;
        const resentOtp = sentEmails[sentEmails.length - 1].text.match(/\b(\d{6})\b/)[1];

        // Old challengeToken must fail after resend
        const oldChalRes = await origFetch(`${baseUrl}/api/auth/oauth/verify-connect-otp`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ challengeToken: newChallenge1, otp: resentOtp }),
        });
        assert.equal(oldChalRes.status, 400);

        // New challengeToken + resent OTP creates user & logs in
        const newVerifyRes = await origFetch(`${baseUrl}/api/auth/oauth/verify-connect-otp`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ challengeToken: newChallenge2, otp: resentOtp }),
        });
        assert.equal(newVerifyRes.status, 200);
        const newVerifyJson = await newVerifyRes.json();
        assert.equal(newVerifyJson.data.user.email, newGoogleEmail);
        assert.equal(newVerifyJson.data.user.oauth.googleConnected, true);
    } finally {
        globalThis.fetch = origFetch;
        nodemailer.createTransport = origCreateTransport;
        if (prevGoogleId === undefined) delete process.env.GOOGLE_CLIENT_ID;
        else process.env.GOOGLE_CLIENT_ID = prevGoogleId;
        if (prevGoogleSecret === undefined) delete process.env.GOOGLE_CLIENT_SECRET;
        else process.env.GOOGLE_CLIENT_SECRET = prevGoogleSecret;
        if (prevSmtpUser === undefined) delete process.env.SMTP_USER;
        else process.env.SMTP_USER = prevSmtpUser;
        if (prevSmtpPass === undefined) delete process.env.SMTP_PASS;
        else process.env.SMTP_PASS = prevSmtpPass;
    }
});

test("3. Stripe config helpers, Admin paymentPlatform/stripeMode/enabledPaymentMethods validation, and Stripe checkout + verify flow", async () => {
    await User.updateOne({ _id: buyerUser._id }, { $set: { sessions: [] } });
    // A. Stripe config helper prefix resolution
    const prevTestSk = process.env.STRIPE_TEST_SECRET_KEY;
    const prevTestPk = process.env.STRIPE_TEST_PUBLISHABLE_KEY;
    const prevLiveSk = process.env.STRIPE_LIVE_SECRET_KEY;
    const prevLivePk = process.env.STRIPE_LIVE_PUBLISHABLE_KEY;
    const prevGenericSk = process.env.STRIPE_SECRET_KEY;
    const prevGenericPk = process.env.STRIPE_PUBLISHABLE_KEY;

    delete process.env.STRIPE_TEST_SECRET_KEY;
    delete process.env.STRIPE_TEST_PUBLISHABLE_KEY;
    delete process.env.STRIPE_LIVE_SECRET_KEY;
    delete process.env.STRIPE_LIVE_PUBLISHABLE_KEY;
    delete process.env.STRIPE_SECRET_KEY;
    delete process.env.STRIPE_PUBLISHABLE_KEY;

    try {
        process.env.STRIPE_SECRET_KEY = "sk_test_generic_123";
        process.env.STRIPE_PUBLISHABLE_KEY = "pk_test_generic_123";
        const testResolved = resolveStripeCredentials("test");
        assert.equal(testResolved.isConfigured, true);
        assert.equal(testResolved.secretKey, "sk_test_generic_123");
        assert.equal(testResolved.publishableKey, "pk_test_generic_123");
        assert.equal(getAvailableStripeModes().modes.live.enabled, false);

        // Live mode without live key fails admin settings update (400)
        const noLiveRes = await fetch(`${baseUrl}/api/admin/settings`, {
            method: "PUT",
            headers: authHeaders(headAdmin),
            body: JSON.stringify({ paymentPlatform: "stripe", stripeMode: "live" }),
        });
        assert.equal(noLiveRes.status, 400);

        // Allowing stripe in test mode without keys succeeds cleanly (200)
        delete process.env.STRIPE_SECRET_KEY;
        delete process.env.STRIPE_PUBLISHABLE_KEY;

        const allFalseMethodsRes = await fetch(`${baseUrl}/api/admin/settings`, {
            method: "PUT",
            headers: authHeaders(headAdmin),
            body: JSON.stringify({
                enabledPaymentMethods: {
                    card: false,
                    upi: false,
                    netbanking: false,
                    wallet: false,
                    emi: false,
                    paylater: false,
                },
            }),
        });
        assert.equal(allFalseMethodsRes.status, 400);

        // Enable Stripe (test mode) + disable UPI, enable EMI
        const setStripeRes = await fetch(`${baseUrl}/api/admin/settings`, {
            method: "PUT",
            headers: authHeaders(headAdmin),
            body: JSON.stringify({
                paymentPlatform: "stripe",
                stripeMode: "test",
                enabledPaymentMethods: {
                    card: true,
                    upi: false,
                    emi: true,
                },
            }),
        });
        assert.equal(setStripeRes.status, 200);
        const setStripeJson = await setStripeRes.json();
        assert.equal(setStripeJson.data.settings.paymentPlatform, "stripe");
        assert.equal(setStripeJson.data.settings.enabledPaymentMethods.upi, false);
        assert.equal(setStripeJson.data.settings.enabledPaymentMethods.emi, true);

        // B. GET /api/payments/config reflects paymentPlatform, stripe, enabledPaymentMethods
        const cfgRes = await fetch(`${baseUrl}/api/payments/config`, { headers: authHeaders(buyerUser) });
        assert.equal(cfgRes.status, 200);
        const cfg = (await cfgRes.json()).data;
        assert.equal(cfg.paymentPlatform, "stripe");
        assert.equal(cfg.stripe.enabled, true);
        assert.equal(cfg.stripe.mode, "test");
        assert.equal(cfg.enabledPaymentMethods.upi, false);
        assert.equal(cfg.enabledPaymentMethods.emi, true);

        // C. Disabled paymentMethod ('upi') rejected with 400
        const disabledMethodRes = await fetch(`${baseUrl}/api/payments/create-order`, {
            method: "POST",
            headers: authHeaders(buyerUser),
            body: JSON.stringify({
                eventId: paidEvent._id,
                ticketName: "VIP",
                quantity: 1,
                paymentMethod: "upi",
                attendee: { first_name: "Ananya", last_name: "Rao", email: buyerUser.email },
            }),
        });
        assert.equal(disabledMethodRes.status, 400);

        // D. Requesting razorpay when paymentPlatform === 'stripe' rejected with 400
        const wrongGwRes = await fetch(`${baseUrl}/api/payments/create-order`, {
            method: "POST",
            headers: authHeaders(buyerUser),
            body: JSON.stringify({
                eventId: paidEvent._id,
                ticketName: "VIP",
                quantity: 1,
                gateway: "razorpay",
                paymentMethod: "card",
                attendee: { first_name: "Ananya", last_name: "Rao", email: buyerUser.email },
            }),
        });
        assert.equal(wrongGwRes.status, 400);

        // E. Mock Stripe order creation (keys absent in test env) & verification creates booking
        const stripeMockOrderRes = await fetch(`${baseUrl}/api/payments/create-order`, {
            method: "POST",
            headers: authHeaders(buyerUser),
            body: JSON.stringify({
                eventId: paidEvent._id,
                ticketName: "VIP",
                quantity: 1,
                paymentMethod: "card",
                attendee: { first_name: "Ananya", last_name: "Rao", email: buyerUser.email },
            }),
        });
        assert.equal(stripeMockOrderRes.status, 200);
        const stripeMockOrder = (await stripeMockOrderRes.json()).data;
        assert.equal(stripeMockOrder.gateway, "stripe");
        assert.ok(stripeMockOrder.sessionId.startsWith("cs_mock_"));
        assert.equal(stripeMockOrder.isMockOrder, true);

        const verifyMockRes = await fetch(`${baseUrl}/api/payments/verify`, {
            method: "POST",
            headers: authHeaders(buyerUser),
            body: JSON.stringify({
                gateway: "stripe",
                stripe_session_id: stripeMockOrder.sessionId,
            }),
        });
        assert.equal(verifyMockRes.status, 200);
        const verifyMockJson = await verifyMockRes.json();
        assert.ok(verifyMockJson.data.booking?._id);
        assert.equal(verifyMockJson.data.booking.status, "confirmed");

        // F. Switch to 'both' + configured Stripe test keys -> mocked Stripe REST API create & retrieve
        await updatePlatformSettings({ paymentPlatform: "both" }, headAdmin._id);
        process.env.STRIPE_TEST_SECRET_KEY = "sk_test_unit_mock";
        process.env.STRIPE_TEST_PUBLISHABLE_KEY = "pk_test_unit_mock";

        const origFetch = globalThis.fetch;
        globalThis.fetch = async (url, opts) => {
            if (String(url) === "https://api.stripe.com/v1/checkout/sessions" && opts?.method === "POST") {
                return {
                    ok: true,
                    json: async () => ({
                        id: "cs_test_real_mock_123",
                        url: "https://checkout.stripe.com/c/pay/cs_test_real_mock_123",
                        payment_status: "unpaid",
                    }),
                };
            }
            if (String(url) === "https://api.stripe.com/v1/checkout/sessions/cs_test_real_mock_123" && opts?.method === "GET") {
                return {
                    ok: true,
                    json: async () => ({
                        id: "cs_test_real_mock_123",
                        payment_status: "paid",
                        payment_intent: "pi_test_12345",
                        customer_email: buyerUser.email,
                    }),
                };
            }
            return origFetch(url, opts);
        };

        try {
            const directSession = await createStripeCheckoutSession({
                mode: "test",
                amountSubunits: 118000,
                currency: "INR",
                lineItemName: "Test Ticket",
                successUrl: "http://localhost:5173/success",
                cancelUrl: "http://localhost:5173/cancel",
            });
            assert.equal(directSession.id, "cs_test_real_mock_123");

            const directRetrieved = await retrieveStripeCheckoutSession("cs_test_real_mock_123", "test");
            assert.equal(directRetrieved.payment_status, "paid");

            const stripeRealOrderRes = await origFetch(`${baseUrl}/api/payments/create-order`, {
                method: "POST",
                headers: authHeaders(buyerUser),
                body: JSON.stringify({
                    eventId: paidEvent._id,
                    ticketName: "VIP",
                    quantity: 1,
                    gateway: "stripe",
                    paymentMethod: "card",
                    attendee: { first_name: "Ananya", last_name: "Rao", email: buyerUser.email },
                }),
            });
            assert.equal(stripeRealOrderRes.status, 200);
            const stripeRealOrder = (await stripeRealOrderRes.json()).data;
            assert.equal(stripeRealOrder.gateway, "stripe");
            assert.equal(stripeRealOrder.sessionId, "cs_test_real_mock_123");
            assert.equal(stripeRealOrder.publishableKey, "pk_test_unit_mock");
            assert.equal(stripeRealOrder.isMockOrder, false);

            const verifyRealRes = await origFetch(`${baseUrl}/api/payments/verify`, {
                method: "POST",
                headers: authHeaders(buyerUser),
                body: JSON.stringify({
                    gateway: "stripe",
                    stripe_session_id: "cs_test_real_mock_123",
                }),
            });
            assert.equal(verifyRealRes.status, 200);
            const verifyRealJson = await verifyRealRes.json();
            assert.ok(verifyRealJson.data.booking?._id);
        } finally {
            globalThis.fetch = origFetch;
        }
    } finally {
        if (prevTestSk === undefined) delete process.env.STRIPE_TEST_SECRET_KEY;
        else process.env.STRIPE_TEST_SECRET_KEY = prevTestSk;
        if (prevTestPk === undefined) delete process.env.STRIPE_TEST_PUBLISHABLE_KEY;
        else process.env.STRIPE_TEST_PUBLISHABLE_KEY = prevTestPk;
        if (prevLiveSk === undefined) delete process.env.STRIPE_LIVE_SECRET_KEY;
        else process.env.STRIPE_LIVE_SECRET_KEY = prevLiveSk;
        if (prevLivePk === undefined) delete process.env.STRIPE_LIVE_PUBLISHABLE_KEY;
        else process.env.STRIPE_LIVE_PUBLISHABLE_KEY = prevLivePk;
        if (prevGenericSk === undefined) delete process.env.STRIPE_SECRET_KEY;
        else process.env.STRIPE_SECRET_KEY = prevGenericSk;
        if (prevGenericPk === undefined) delete process.env.STRIPE_PUBLISHABLE_KEY;
        else process.env.STRIPE_PUBLISHABLE_KEY = prevGenericPk;
    }
});
