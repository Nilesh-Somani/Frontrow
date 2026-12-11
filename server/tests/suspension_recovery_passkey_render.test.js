import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import "../src/config/env.js";
import app from "../src/app.js";
import connectDB from "../src/config/db.js";
import User from "../src/models/User.js";
import Event from "../src/models/Event.js";
import Notification from "../src/models/Notification.js";
import AuditLog from "../src/models/AuditLog.js";
import ErrorLog from "../src/models/ErrorLog.js";
import generateToken from "../src/utils/generateToken.js";
import { getDefaultPermissionsForRole } from "../src/config/permissions.js";

if (!process.env.JWT_SECRET) {
    process.env.JWT_SECRET = "test_suspension_recovery_passkey_secret";
}

let server;
let baseUrl;
let adminUser;
let adminToken;
let regularUser;
let regularUserPassword = "UserPass123!";
let regularUserToken;
let organizerUser;
let organizerToken;
let pendingEvent;
let recoveryToken;

const prevWebhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET;
const createdUserIds = [];
const createdEventIds = [];

function authHeaders(token) {
    return {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
    };
}

async function clearLoginRateLimits() {
    if (mongoose.connection?.readyState === 1) {
        await mongoose.connection
            .collection("ratelimitrecords")
            .deleteMany({ key: /^auth_login:/ });
    }
}

test.before(async () => {
    await connectDB();
    await clearLoginRateLimits();

    if (!process.env.RAZORPAY_WEBHOOK_SECRET) {
        process.env.RAZORPAY_WEBHOOK_SECRET = "test_razorpay_webhook_secret_regression";
    }

    const suffix = Date.now();
    const hashedUserPassword = await bcrypt.hash(regularUserPassword, 10);
    const hashedAdminPassword = await bcrypt.hash("AdminPass123!", 10);

    // Create a regular admin (NEVER create extra headAdmin accounts)
    adminUser = await User.create({
        userId: `sr_admin_${suffix}`,
        email: `sr_admin_${suffix}@test-suspension-recovery.com`,
        password: hashedAdminPassword,
        role: "admin",
        permissions: getDefaultPermissionsForRole("admin"),
        profile: { firstName: "Mod", lastName: "Admin" },
    });
    createdUserIds.push(adminUser._id);
    adminToken = generateToken(adminUser, `sr-admin-sess-${suffix}`);

    regularUser = await User.create({
        userId: `sr_user_${suffix}`,
        email: `sr_user_${suffix}@test-suspension-recovery.com`,
        password: hashedUserPassword,
        role: "user",
        permissions: getDefaultPermissionsForRole("user"),
        profile: { firstName: "Alex", lastName: "Attendee" },
    });
    createdUserIds.push(regularUser._id);

    organizerUser = await User.create({
        userId: `sr_org_${suffix}`,
        email: `sr_org_${suffix}@test-suspension-recovery.com`,
        password: hashedUserPassword,
        role: "organizer",
        permissions: getDefaultPermissionsForRole("organizer"),
        profile: { firstName: "Sam", lastName: "Organizer" },
        organizerProfile: {
            status: "pending",
            isCompleted: false,
            businessInfo: {
                businessName: "Pending Org",
                phone: "9876543210",
                address: "100 Main St",
            },
        },
    });
    createdUserIds.push(organizerUser._id);
    organizerToken = generateToken(organizerUser, `sr-org-sess-${suffix}`);

    const futureDate = new Date(Date.now() + 7 * 86400000);
    pendingEvent = await Event.create({
        title: `Pending Mass Assignment Event ${suffix}`,
        description: "Pending event for mass assignment guard verification",
        organizer: organizerUser._id,
        eventType: "public",
        approvalStatus: "pending",
        date: futureDate,
        startsAt: futureDate,
        endsAt: new Date(futureDate.getTime() + 2 * 3600000),
        currency: "INR",
        tickets: [{ name: "General", price: 100, currency: "INR", quantity: 50, sold: 0 }],
    });
    createdEventIds.push(pendingEvent._id);

    await new Promise((resolve) => {
        server = app.listen(0, () => {
            const { port } = server.address();
            baseUrl = `http://127.0.0.1:${port}`;
            resolve();
        });
    });
});

test.after(async () => {
    if (server) {
        await new Promise((resolve) => server.close(resolve));
    }

    if (prevWebhookSecret === undefined) {
        delete process.env.RAZORPAY_WEBHOOK_SECRET;
    } else {
        process.env.RAZORPAY_WEBHOOK_SECRET = prevWebhookSecret;
    }

    await clearLoginRateLimits();

    if (createdEventIds.length) {
        await Event.deleteMany({ _id: { $in: createdEventIds } });
    }
    if (createdUserIds.length) {
        await Notification.deleteMany({
            $or: [
                { sender: { $in: createdUserIds } },
                { recipient: { $in: createdUserIds } },
            ],
        });
        await AuditLog.deleteMany({
            $or: [
                { userId: { $in: createdUserIds } },
                { resourceId: { $in: [...createdUserIds, ...createdEventIds] } },
            ],
        });
        await ErrorLog.deleteMany({ "user.id": { $in: createdUserIds } });
        await User.deleteMany({ _id: { $in: createdUserIds } });
    }

    await mongoose.connection.close();
});

test("a) Admin suspends user -> revokes existing sessions and returns 403 on protected /api/users/me", async () => {
    // Log in first so a DB-backed session exists
    const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            identifier: regularUser.email,
            password: regularUserPassword,
            sessionId: "sr-user-session-1",
        }),
    });
    assert.equal(loginRes.status, 200);
    const loginBody = await loginRes.json();
    regularUserToken = loginBody.data.token;
    assert.ok(regularUserToken);

    // Confirm protected route works before suspension
    const meBeforeRes = await fetch(`${baseUrl}/api/users/me`, {
        headers: authHeaders(regularUserToken),
    });
    assert.equal(meBeforeRes.status, 200);

    // Admin suspends user with reason
    const suspendRes = await fetch(`${baseUrl}/api/admin/users/${regularUser._id}/status`, {
        method: "PATCH",
        headers: authHeaders(adminToken),
        body: JSON.stringify({ reason: "Spamming event listings" }),
    });
    assert.equal(suspendRes.status, 200);
    const suspendBody = await suspendRes.json();
    assert.equal(suspendBody.data.user.security.accountDeleted, true);
    assert.equal(suspendBody.data.user.security.suspensionReason, "Spamming event listings");

    // Verify all DB sessions are revoked
    const refreshedUser = await User.findById(regularUser._id).lean();
    assert.ok(refreshedUser.sessions.length > 0);
    assert.ok(refreshedUser.sessions.every((s) => s.isRevoked === true));

    // Existing token is rejected with 403 on /api/users/me
    const meAfterRes = await fetch(`${baseUrl}/api/users/me`, {
        headers: authHeaders(regularUserToken),
    });
    assert.equal(meAfterRes.status, 403);
    const meAfterBody = await meAfterRes.json();
    assert.equal(meAfterBody.code, "ACCOUNT_SUSPENDED");
});

test("b) Suspended login: wrong password returns 401 without leaking reason/recoveryToken; valid password returns 403 ACCOUNT_SUSPENDED", async () => {
    const wrongRes = await fetch(`${baseUrl}/api/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            identifier: regularUser.email,
            password: "WrongPassword999!",
        }),
    });
    assert.equal(wrongRes.status, 401);
    const wrongBody = await wrongRes.json();
    assert.equal(wrongBody.data?.reason, undefined);
    assert.equal(wrongBody.data?.recoveryToken, undefined);
    assert.ok(!JSON.stringify(wrongBody).includes("Spamming event listings"));

    const validRes = await fetch(`${baseUrl}/api/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            identifier: regularUser.email,
            password: regularUserPassword,
        }),
    });
    assert.equal(validRes.status, 403);
    const validBody = await validRes.json();
    assert.equal(validBody.code, "ACCOUNT_SUSPENDED");
    assert.equal(validBody.data?.reason, "Spamming event listings");
    assert.ok(typeof validBody.data?.recoveryToken === "string" && validBody.data.recoveryToken.length > 0);
    recoveryToken = validBody.data.recoveryToken;
});

test("c) GET /api/auth/suspension-status returns masked email, reason, and appealStatus 'none'", async () => {
    const res = await fetch(
        `${baseUrl}/api/auth/suspension-status?recoveryToken=${encodeURIComponent(recoveryToken)}`
    );
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.data.suspended, true);
    assert.equal(body.data.reason, "Spamming event listings");
    assert.equal(body.data.appealStatus, "none");
    assert.ok(typeof body.data.maskedEmail === "string" && body.data.maskedEmail.includes("*"));
    assert.notEqual(body.data.maskedEmail, regularUser.email);
});

test("d) POST /api/auth/suspension-appeal validates message length, submits pending appeal, and blocks duplicates", async () => {
    // Too short (< 10 chars) -> 400
    const shortRes = await fetch(`${baseUrl}/api/auth/suspension-appeal`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            recoveryToken,
            message: "Too short",
        }),
    });
    assert.equal(shortRes.status, 400);

    // Valid appeal -> 200 & pending
    const validRes = await fetch(`${baseUrl}/api/auth/suspension-appeal`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            recoveryToken,
            message: "My account was compromised earlier; I have secured my password.",
        }),
    });
    assert.equal(validRes.status, 200);
    const validBody = await validRes.json();
    assert.equal(validBody.data.appealStatus, "pending");

    // Duplicate pending appeal -> 400 or 409
    const dupRes = await fetch(`${baseUrl}/api/auth/suspension-appeal`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            recoveryToken,
            message: "Submitting another duplicate appeal while still pending review.",
        }),
    });
    assert.ok(dupRes.status === 400 || dupRes.status === 409, `Expected 400 or 409, got ${dupRes.status}`);
});

test("e) Admin lists appeals, rejects with note, user re-appeals, admin approves -> account restored and user can log in", async () => {
    // Admin lists appeals
    const listRes = await fetch(`${baseUrl}/api/admin/suspension-appeals?status=pending`, {
        headers: authHeaders(adminToken),
    });
    assert.equal(listRes.status, 200);
    const listBody = await listRes.json();
    const foundAppeal = listBody.data.appeals.find((u) => String(u._id) === String(regularUser._id));
    assert.ok(foundAppeal, "Pending appeal should appear in admin appeals list");

    // Admin rejects with note
    const rejectRes = await fetch(`${baseUrl}/api/admin/users/${regularUser._id}/appeal`, {
        method: "PATCH",
        headers: authHeaders(adminToken),
        body: JSON.stringify({
            action: "reject",
            adminNote: "Need more details",
        }),
    });
    assert.equal(rejectRes.status, 200);
    const rejectBody = await rejectRes.json();
    assert.equal(rejectBody.data.user.security.suspensionAppeal.status, "rejected");
    assert.equal(rejectBody.data.user.security.suspensionAppeal.adminNote, "Need more details");
    assert.equal(rejectBody.data.user.security.accountDeleted, true);

    // User can re-appeal after rejection
    const reappealRes = await fetch(`${baseUrl}/api/auth/suspension-appeal`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            recoveryToken,
            message: "Enabled 2FA and revoked all old tokens as requested for verification.",
        }),
    });
    assert.equal(reappealRes.status, 200);
    const reappealBody = await reappealRes.json();
    assert.equal(reappealBody.data.appealStatus, "pending");

    // Admin approves appeal
    const approveRes = await fetch(`${baseUrl}/api/admin/users/${regularUser._id}/appeal`, {
        method: "PATCH",
        headers: authHeaders(adminToken),
        body: JSON.stringify({
            action: "approve",
            adminNote: "Verified",
        }),
    });
    assert.equal(approveRes.status, 200);
    const approveBody = await approveRes.json();
    assert.equal(approveBody.data.user.security.accountDeleted, false);
    assert.equal(approveBody.data.user.security.suspensionAppeal.status, "approved");
    assert.equal(approveBody.data.user.security.suspensionAppeal.adminNote, "Verified");

    // Restored user can log in with 200
    const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            identifier: regularUser.email,
            password: regularUserPassword,
        }),
    });
    assert.equal(loginRes.status, 200);
    const loginBody = await loginRes.json();
    assert.ok(loginBody.data?.token);
});

test("f) GET /api/auth/passkey/authentication-options without identifier returns 200 with challenge and challengeToken", async () => {
    const res = await fetch(`${baseUrl}/api/auth/passkey/authentication-options`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.ok(typeof body.data?.challenge === "string" && body.data.challenge.length > 0);
    assert.ok(typeof body.data?.challengeToken === "string" && body.data.challengeToken.length > 0);
    assert.equal(body.data?._userId, null);
});

test("g) Mass assignment guards prevent organizer self-approval on PUT /api/users/organizer and PUT /api/events/:id", async () => {
    const orgRes = await fetch(`${baseUrl}/api/users/organizer`, {
        method: "PUT",
        headers: authHeaders(organizerToken),
        body: JSON.stringify({
            status: "approved",
            organizerProfile: { status: "approved" },
            businessInfo: {
                businessName: "Updated Org Name",
                phone: "9876543210",
                address: "100 Main St",
            },
        }),
    });
    assert.equal(orgRes.status, 200);
    const orgBody = await orgRes.json();
    assert.equal(orgBody.data.organizerProfile.status, "pending");

    const refreshedOrg = await User.findById(organizerUser._id).lean();
    assert.equal(refreshedOrg.organizerProfile.status, "pending");

    const eventRes = await fetch(`${baseUrl}/api/events/${pendingEvent._id}`, {
        method: "PUT",
        headers: authHeaders(organizerToken),
        body: JSON.stringify({
            title: `Updated Event Title ${Date.now()}`,
            approvalStatus: "approved",
            isDeleted: true,
        }),
    });
    assert.equal(eventRes.status, 200);
    const eventBody = await eventRes.json();
    assert.equal(eventBody.data.event.approvalStatus, "pending");

    const refreshedEvent = await Event.findById(pendingEvent._id).lean();
    assert.equal(refreshedEvent.approvalStatus, "pending");
    assert.equal(refreshedEvent.isDeleted, false);
});

test("h) GET /api/health returns 200 and POST /api/payments/webhook with invalid signature returns 400/503 JSON without Buffer TypeError", async () => {
    const healthRes = await fetch(`${baseUrl}/api/health`);
    assert.equal(healthRes.status, 200);
    const healthBody = await healthRes.json();
    assert.equal(healthBody.status, "ok");

    const webhookRes = await fetch(`${baseUrl}/api/payments/webhook`, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "x-razorpay-signature": "invalid_signature_value",
        },
        body: JSON.stringify({
            event: "payment.captured",
            payload: { payment: { entity: { order_id: "order_test_123" } } },
        }),
    });
    assert.ok(
        webhookRes.status === 400 || webhookRes.status === 503,
        `Expected 400 or 503 JSON response, got ${webhookRes.status}`
    );
    const contentType = webhookRes.headers.get("content-type") || "";
    assert.match(contentType, /application\/json/);
    const webhookBody = await webhookRes.json();
    assert.equal(webhookBody.success, false);
    assert.ok(typeof webhookBody.message === "string" && !/TypeError/i.test(webhookBody.message));
});
