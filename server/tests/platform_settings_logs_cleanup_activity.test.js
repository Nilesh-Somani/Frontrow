import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import "../src/config/env.js";
import app from "../src/app.js";
import connectDB from "../src/config/db.js";
import User from "../src/models/User.js";
import Event from "../src/models/Event.js";
import Booking from "../src/models/Booking.js";
import Notification from "../src/models/Notification.js";
import ErrorLog from "../src/models/ErrorLog.js";
import AuditLog from "../src/models/AuditLog.js";
import Payment from "../src/models/Payment.js";
import BookingIntent from "../src/models/BookingIntent.js";
import PlatformSettings, {
    getOrCreatePlatformSettings,
    updatePlatformSettings,
} from "../src/models/PlatformSettings.js";
import generateToken from "../src/utils/generateToken.js";
import { razorpay } from "../src/config/razorpay.js";

let server;
let baseUrl;
let headAdmin;
let settingsAdmin;
let restrictedAdmin;
let regularUser;
let organizerUser;
let testEvent;

const createdErrorIds = [];
const createdAuditIds = [];
const createdBookingIds = [];
const createdNotificationIds = [];

function authHeaders(user) {
    const token = generateToken(user, `plat-test-${user._id}`);
    return {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
    };
}

test.before(async () => {
    if (!process.env.JWT_SECRET) {
        process.env.JWT_SECRET = "test_platform_settings_secret";
    }
    await connectDB();
    await User.deleteMany({ email: /@test-pslca\.com$/ });
    await PlatformSettings.deleteMany({ key: "global" });

    const ts = Date.now();
    headAdmin = await User.create({
        userId: `ha_pslca_${ts}`,
        email: `ha_${ts}@test-pslca.com`,
        password: "hashedpassword",
        role: "headAdmin",
        profile: { firstName: "Head", lastName: "Admin" },
    });

    settingsAdmin = await User.create({
        userId: `adm_set_${ts}`,
        email: `adm_set_${ts}@test-pslca.com`,
        password: "hashedpassword",
        role: "admin",
        profile: { firstName: "Settings", lastName: "Admin" },
        permissions: {
            settings_manage: true,
            error_logs_view: true,
            error_logs_manage: true,
            audit_logs_view: true,
            audit_logs_manage: true,
        },
    });

    restrictedAdmin = await User.create({
        userId: `adm_res_${ts}`,
        email: `adm_res_${ts}@test-pslca.com`,
        password: "hashedpassword",
        role: "admin",
        profile: { firstName: "Restricted", lastName: "Admin" },
        permissions: {
            settings_manage: false,
            permissions_manage: false,
            error_logs_view: true,
            error_logs_manage: false,
            audit_logs_view: true,
            audit_logs_manage: false,
        },
    });

    regularUser = await User.create({
        userId: `usr_pslca_${ts}`,
        email: `usr_${ts}@test-pslca.com`,
        password: "hashedpassword",
        role: "user",
        profile: { firstName: "Regular", lastName: "Buyer", phone: "9876543210" },
        permissions: {
            events_view: true,
            bookings_view: true,
            bookings_create: true,
            notifications_view: true,
        },
    });

    organizerUser = await User.create({
        userId: `org_pslca_${ts}`,
        email: `org_${ts}@test-pslca.com`,
        password: "hashedpassword",
        role: "organizer",
        profile: { firstName: "Org", lastName: "Host" },
        organizerProfile: { status: "approved", isCompleted: true },
        permissions: {
            events_view: true,
            events_create: true,
            events_edit: true,
            bookings_view: true,
            bookings_create: true,
            bookings_status: true,
        },
    });

    testEvent = await Event.create({
        title: `Settings Payment Event ${ts}`,
        description: "Event for platform payment settings verification.",
        eventType: "public",
        approvalStatus: "approved",
        date: new Date(Date.now() + 7 * 86400000),
        startTime: "10:00 AM",
        durationHours: 3,
        currency: "INR",
        location: {
            mode: "online",
            online: { platform: "Zoom", joinUrl: "https://example.com/pslca" },
        },
        tickets: [{ name: "Standard", price: 250, currency: "INR", quantity: 100, sold: 0 }],
        organizer: organizerUser._id,
        organizerSnapshot: { name: "Org Host" },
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
    if (createdErrorIds.length) {
        await ErrorLog.deleteMany({ _id: { $in: createdErrorIds } });
    }
    if (createdAuditIds.length) {
        await AuditLog.deleteMany({ _id: { $in: createdAuditIds } });
    }
    if (createdBookingIds.length) {
        await Booking.deleteMany({ _id: { $in: createdBookingIds } });
    }
    if (createdNotificationIds.length) {
        await Notification.deleteMany({ _id: { $in: createdNotificationIds } });
    }
    await ErrorLog.deleteMany({ route: /^\/api\/test-pslca/ });
    await AuditLog.deleteMany({
        userId: { $in: [headAdmin?._id, settingsAdmin?._id, restrictedAdmin?._id, regularUser?._id, organizerUser?._id].filter(Boolean) },
    });
    await Payment.deleteMany({ user: regularUser?._id });
    await BookingIntent.deleteMany({ user: regularUser?._id });
    await Booking.deleteMany({ $or: [{ user: regularUser?._id }, { organizer: organizerUser?._id }] });
    await Notification.deleteMany({ $or: [{ recipient: regularUser?._id }, { recipient: organizerUser?._id }] });
    if (testEvent?._id) {
        await Event.deleteMany({ organizer: organizerUser._id });
    }
    await PlatformSettings.deleteMany({ key: "global" });
    await User.deleteMany({ email: /@test-pslca\.com$/ });
    if (server) {
        await new Promise((resolve) => server.close(resolve));
    }
    await mongoose.connection.close();
});

test("1. PlatformSettings model singleton & Website Settings admin endpoints + Razorpay mode enforcement", async () => {
    // Model helpers
    const s1 = await getOrCreatePlatformSettings();
    const s2 = await getOrCreatePlatformSettings();
    assert.equal(String(s1._id), String(s2._id), "getOrCreatePlatformSettings must be a singleton");
    assert.equal(s1.key, "global");
    assert.equal(s1.errorLogRetentionDays, 30);
    assert.equal(s1.auditLogRetentionDays, 30);
    assert.equal(s1.autoCleanLogsEnabled, true);

    const updatedModel = await updatePlatformSettings({ errorLogRetentionDays: 45 }, headAdmin._id);
    assert.equal(updatedModel.errorLogRetentionDays, 45);
    assert.equal(String(updatedModel.updatedBy), String(headAdmin._id));

    // Permission checks on GET/PUT /api/admin/settings
    const userGetRes = await fetch(`${baseUrl}/api/admin/settings`, { headers: authHeaders(regularUser) });
    assert.equal(userGetRes.status, 403);

    const restrictedGetRes = await fetch(`${baseUrl}/api/admin/settings`, { headers: authHeaders(restrictedAdmin) });
    assert.equal(restrictedGetRes.status, 403);

    const adminGetRes = await fetch(`${baseUrl}/api/admin/settings`, { headers: authHeaders(settingsAdmin) });
    assert.equal(adminGetRes.status, 200);
    const adminGetJson = await adminGetRes.json();
    assert.equal(adminGetJson.data.settings.errorLogRetentionDays, 45);
    assert.ok(adminGetJson.data.paymentGateway?.modes);

    // Invalid retention bounds & boolean rejected
    const badRetentionRes = await fetch(`${baseUrl}/api/admin/settings`, {
        method: "PUT",
        headers: authHeaders(settingsAdmin),
        body: JSON.stringify({ errorLogRetentionDays: 3 }),
    });
    assert.equal(badRetentionRes.status, 400);

    const badBoolRes = await fetch(`${baseUrl}/api/admin/settings`, {
        method: "PUT",
        headers: authHeaders(settingsAdmin),
        body: JSON.stringify({ autoCleanLogsEnabled: "yes" }),
    });
    assert.equal(badBoolRes.status, 400);

    // Valid settings update creates AuditLog(action: "update", resource: "system")
    const validPutRes = await fetch(`${baseUrl}/api/admin/settings`, {
        method: "PUT",
        headers: authHeaders(headAdmin),
        body: JSON.stringify({
            razorpayMode: "test",
            errorLogRetentionDays: 30,
            auditLogRetentionDays: 60,
            autoCleanLogsEnabled: false,
        }),
    });
    assert.equal(validPutRes.status, 200);
    const validPutJson = await validPutRes.json();
    assert.equal(validPutJson.data.settings.auditLogRetentionDays, 60);
    assert.equal(validPutJson.data.settings.autoCleanLogsEnabled, false);

    const settingsAudit = await AuditLog.findOne({
        userId: headAdmin._id,
        action: "update",
        resource: "system",
    }).sort({ createdAt: -1 });
    assert.ok(settingsAudit, "PUT /api/admin/settings must record AuditLog with action='update', resource='system'");

    // Temporarily test live mode validation & live mode switching
    const prevLiveId = process.env.RAZORPAY_LIVE_KEY_ID;
    const prevLiveSecret = process.env.RAZORPAY_LIVE_KEY_SECRET;
    const prevTestId = process.env.RAZORPAY_TEST_KEY_ID;
    const prevTestSecret = process.env.RAZORPAY_TEST_KEY_SECRET;
    try {
        delete process.env.RAZORPAY_LIVE_KEY_ID;
        delete process.env.RAZORPAY_LIVE_KEY_SECRET;
        if (!prevLiveId && process.env.RAZORPAY_KEY_ID?.startsWith("rzp_live_")) {
            // Skip negative live key check only if generic env key itself is live
        } else {
            const noLiveRes = await fetch(`${baseUrl}/api/admin/settings`, {
                method: "PUT",
                headers: authHeaders(headAdmin),
                body: JSON.stringify({ razorpayMode: "live" }),
            });
            assert.equal(noLiveRes.status, 400, "Switching to live mode without live keys must fail with 400");
        }

        // Now provide test & live env keys and verify /api/payments/config + /create-order follow settings
        process.env.RAZORPAY_TEST_KEY_ID = "rzp_test_unit_key";
        process.env.RAZORPAY_TEST_KEY_SECRET = "rzp_test_unit_secret";
        process.env.RAZORPAY_LIVE_KEY_ID = "rzp_live_unit_key";
        process.env.RAZORPAY_LIVE_KEY_SECRET = "rzp_live_unit_secret";

        // Admin receives keyId in /payments/config, non-admin does NOT
        const admCfgRes = await fetch(`${baseUrl}/api/payments/config`, { headers: authHeaders(settingsAdmin) });
        assert.equal(admCfgRes.status, 200);
        const admCfg = (await admCfgRes.json()).data;
        assert.equal(admCfg.modes.test.keyId, "rzp_test_unit_key");
        assert.equal(admCfg.modes.live.keyId, "rzp_live_unit_key");
        assert.equal(admCfg.activeMode, "test");
        assert.equal(admCfg.razorpayTestMode, true);

        const usrCfgRes = await fetch(`${baseUrl}/api/payments/config`, { headers: authHeaders(regularUser) });
        assert.equal(usrCfgRes.status, 200);
        const usrCfg = (await usrCfgRes.json()).data;
        assert.equal(usrCfg.modes.test.enabled, true);
        assert.equal(usrCfg.modes.test.keyId, undefined);
        assert.equal(usrCfg.modes.live.keyId, undefined);

        // Switch website setting to LIVE
        const setLiveRes = await fetch(`${baseUrl}/api/admin/settings`, {
            method: "PUT",
            headers: authHeaders(headAdmin),
            body: JSON.stringify({ razorpayMode: "live" }),
        });
        assert.equal(setLiveRes.status, 200);

        const usrLiveCfgRes = await fetch(`${baseUrl}/api/payments/config`, { headers: authHeaders(regularUser) });
        const usrLiveCfg = (await usrLiveCfgRes.json()).data;
        assert.equal(usrLiveCfg.activeMode, "live");
        assert.equal(usrLiveCfg.defaultMode, "live");
        assert.equal(usrLiveCfg.razorpayTestMode, false);

        // Regular user tries to pass paymentMode: "test" in create-order, but server forces LIVE mode from settings
        // Note: With fake live key, Razorpay SDK rejects order creation at gateway -> returns 500 or succeeds if mocked;
        // Let's check with a free or mocked order or verify gatewayMode error/resolution!
        // Switch back to test mode so remaining tests work cleanly
        await updatePlatformSettings({ razorpayMode: "test" }, headAdmin._id);
    } finally {
        if (prevLiveId === undefined) delete process.env.RAZORPAY_LIVE_KEY_ID;
        else process.env.RAZORPAY_LIVE_KEY_ID = prevLiveId;
        if (prevLiveSecret === undefined) delete process.env.RAZORPAY_LIVE_KEY_SECRET;
        else process.env.RAZORPAY_LIVE_KEY_SECRET = prevLiveSecret;
        if (prevTestId === undefined) delete process.env.RAZORPAY_TEST_KEY_ID;
        else process.env.RAZORPAY_TEST_KEY_ID = prevTestId;
        if (prevTestSecret === undefined) delete process.env.RAZORPAY_TEST_KEY_SECRET;
        else process.env.RAZORPAY_TEST_KEY_SECRET = prevTestSecret;
    }

    // Confirm create-order ignores req.body.paymentMode = "live" when PlatformSettings.razorpayMode is "test"
    const orderRes = await fetch(`${baseUrl}/api/payments/create-order`, {
        method: "POST",
        headers: authHeaders(regularUser),
        body: JSON.stringify({
            eventId: testEvent._id,
            ticketName: "Standard",
            quantity: 1,
            paymentMode: "live",
            attendee: {
                first_name: "Regular",
                last_name: "Buyer",
                email: regularUser.email,
            },
        }),
    });
    assert.equal(orderRes.status, 200);
    const orderJson = await orderRes.json();
    assert.equal(orderJson.data.mode, "test", "Client req.body.paymentMode must be ignored in favor of PlatformSettings");
    void razorpay;
});

test("2. ErrorLogs & AuditLogs: strict limit cap <= 50, marked filter, mark/unmark endpoints, and log cleanup confirmation", async () => {
    const oldDate = new Date(Date.now() - 45 * 24 * 60 * 60 * 1000);
    const recentDate = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000);

    // Seed 55 ErrorLogs (2 old unmarked, 1 old marked, 52 recent unmarked)
    const errDocs = [];
    for (let i = 0; i < 52; i++) {
        errDocs.push({
            message: `Recent pagination error ${i}`,
            route: "/api/test-pslca-err",
            method: "GET",
            severity: "warn",
            createdAt: recentDate,
            updatedAt: recentDate,
        });
    }
    errDocs.push(
        {
            message: "Old unmarked error 1",
            route: "/api/test-pslca-err",
            method: "GET",
            severity: "error",
            isMarked: false,
            createdAt: oldDate,
            updatedAt: oldDate,
        },
        {
            message: "Old unmarked error 2",
            route: "/api/test-pslca-err",
            method: "GET",
            severity: "error",
            isMarked: false,
            createdAt: oldDate,
            updatedAt: oldDate,
        },
        {
            message: "Old marked error preserved",
            route: "/api/test-pslca-err",
            method: "POST",
            severity: "fatal",
            isMarked: false, // will be marked via PATCH /api/errors/:id/mark
            createdAt: oldDate,
            updatedAt: oldDate,
        }
    );
    const insertedErrors = await ErrorLog.insertMany(errDocs);
    createdErrorIds.push(...insertedErrors.map((d) => d._id));
    const errorToMark = insertedErrors[insertedErrors.length - 1];

    // Seed AuditLogs (2 old unmarked, 1 old to be marked, 52 recent)
    const auditDocs = [];
    for (let i = 0; i < 52; i++) {
        auditDocs.push({
            userId: headAdmin._id,
            action: "GENERAL_REQUEST",
            resource: "System",
            description: `Recent audit ${i}`,
            ipAddress: "127.0.0.88",
            createdAt: recentDate,
            updatedAt: recentDate,
        });
    }
    auditDocs.push(
        {
            userId: headAdmin._id,
            action: "GENERAL_REQUEST",
            resource: "System",
            description: "Old unmarked audit 1",
            ipAddress: "127.0.0.88",
            isMarked: false,
            createdAt: oldDate,
            updatedAt: oldDate,
        },
        {
            userId: headAdmin._id,
            action: "GENERAL_REQUEST",
            resource: "System",
            description: "Old unmarked audit 2",
            ipAddress: "127.0.0.88",
            isMarked: false,
            createdAt: oldDate,
            updatedAt: oldDate,
        },
        {
            userId: headAdmin._id,
            action: "ADMIN_ACTION",
            resource: "System",
            description: "Old marked audit preserved",
            ipAddress: "127.0.0.88",
            isMarked: false, // will be marked via PATCH /api/admin/audit-logs/:id/mark
            createdAt: oldDate,
            updatedAt: oldDate,
        }
    );
    const insertedAudits = await AuditLog.insertMany(auditDocs);
    createdAuditIds.push(...insertedAudits.map((d) => d._id));
    const auditToMark = insertedAudits[insertedAudits.length - 1];

    // Enforce limit <= 50 even when client requests limit=500
    const errListRes = await fetch(`${baseUrl}/api/errors?limit=500`, {
        headers: authHeaders(settingsAdmin),
    });
    assert.equal(errListRes.status, 200);
    const errListJson = await errListRes.json();
    assert.equal(errListJson.data.limit, 50);
    assert.equal(errListJson.data.errors.length, 50);
    assert.equal(typeof errListJson.data.retentionDays, "number");
    assert.equal(typeof errListJson.data.markedCount, "number");

    const auditListRes = await fetch(`${baseUrl}/api/admin/audit-logs?limit=500`, {
        headers: authHeaders(settingsAdmin),
    });
    assert.equal(auditListRes.status, 200);
    const auditListJson = await auditListRes.json();
    assert.equal(auditListJson.data.limit, 50);
    assert.equal(auditListJson.data.auditLogs.length, 50);
    assert.equal(typeof auditListJson.data.retentionDays, "number");

    // Restricted admin cannot mark error or audit logs
    const deniedErrMark = await fetch(`${baseUrl}/api/errors/${errorToMark._id}/mark`, {
        method: "PATCH",
        headers: authHeaders(restrictedAdmin),
        body: JSON.stringify({ isMarked: true }),
    });
    assert.equal(deniedErrMark.status, 403);

    const deniedAuditMark = await fetch(`${baseUrl}/api/admin/audit-logs/${auditToMark._id}/mark`, {
        method: "PATCH",
        headers: authHeaders(restrictedAdmin),
        body: JSON.stringify({ isMarked: true }),
    });
    assert.equal(deniedAuditMark.status, 403);

    // Authorized admin marks both
    const errMarkRes = await fetch(`${baseUrl}/api/errors/${errorToMark._id}/mark`, {
        method: "PATCH",
        headers: authHeaders(settingsAdmin),
        body: JSON.stringify({ isMarked: true }),
    });
    assert.equal(errMarkRes.status, 200);
    const errMarkJson = await errMarkRes.json();
    assert.equal(errMarkJson.data.error.isMarked, true);
    assert.equal(String(errMarkJson.data.error.markedBy._id), String(settingsAdmin._id));
    assert.ok(errMarkJson.data.error.markedAt);

    const auditMarkRes = await fetch(`${baseUrl}/api/admin/audit-logs/${auditToMark._id}/mark`, {
        method: "PATCH",
        headers: authHeaders(settingsAdmin),
        body: JSON.stringify({ isMarked: true }),
    });
    assert.equal(auditMarkRes.status, 200);
    const auditMarkJson = await auditMarkRes.json();
    assert.equal(auditMarkJson.data.auditLog.isMarked, true);

    // Filter by marked=true
    const markedErrorsRes = await fetch(`${baseUrl}/api/errors?marked=true`, {
        headers: authHeaders(settingsAdmin),
    });
    const markedErrorsJson = await markedErrorsRes.json();
    assert.ok(markedErrorsJson.data.errors.some((e) => String(e._id) === String(errorToMark._id)));

    const markedAuditsRes = await fetch(`${baseUrl}/api/admin/audit-logs?marked=true`, {
        headers: authHeaders(settingsAdmin),
    });
    const markedAuditsJson = await markedAuditsRes.json();
    assert.ok(markedAuditsJson.data.auditLogs.some((a) => String(a._id) === String(auditToMark._id)));

    // Cleanup preview with retentionDays=30
    const previewRes = await fetch(`${baseUrl}/api/admin/logs/cleanup-preview?target=both&retentionDays=30`, {
        headers: authHeaders(settingsAdmin),
    });
    assert.equal(previewRes.status, 200);
    const previewJson = await previewRes.json();
    assert.ok(previewJson.data.errorLogsToDelete >= 2);
    assert.ok(previewJson.data.auditLogsToDelete >= 2);
    assert.ok(previewJson.data.preservedErrorLogs >= 1);
    assert.ok(previewJson.data.preservedAuditLogs >= 1);

    // Cleanup without confirmed: true must fail with 400
    const unconfirmedRes = await fetch(`${baseUrl}/api/admin/logs/cleanup`, {
        method: "POST",
        headers: authHeaders(settingsAdmin),
        body: JSON.stringify({ target: "both", retentionDays: 30, confirmed: false }),
    });
    assert.equal(unconfirmedRes.status, 400);

    // Execute confirmed cleanup
    const execRes = await fetch(`${baseUrl}/api/admin/logs/cleanup`, {
        method: "POST",
        headers: authHeaders(settingsAdmin),
        body: JSON.stringify({ target: "both", retentionDays: 30, confirmed: true }),
    });
    assert.equal(execRes.status, 200);
    const execJson = await execRes.json();
    assert.ok(execJson.data.errorLogsDeleted >= 2);
    assert.ok(execJson.data.auditLogsDeleted >= 2);
    assert.ok(execJson.data.preservedErrorLogs >= 1);
    assert.ok(execJson.data.preservedAuditLogs >= 1);

    // Verify marked old logs STILL exist, unmarked old logs are deleted, and recent logs remain
    const stillMarkedErr = await ErrorLog.findById(errorToMark._id);
    const stillMarkedAudit = await AuditLog.findById(auditToMark._id);
    assert.ok(stillMarkedErr, "Marked ErrorLog older than retention must be preserved");
    assert.ok(stillMarkedAudit, "Marked AuditLog older than retention must be preserved");

    const remainingOldUnmarkedErr = await ErrorLog.countDocuments({
        route: "/api/test-pslca-err",
        isMarked: { $ne: true },
        createdAt: { $lt: new Date(Date.now() - 30 * 86400000) },
    });
    assert.equal(remainingOldUnmarkedErr, 0);

    const remainingRecentErr = await ErrorLog.countDocuments({
        route: "/api/test-pslca-err",
        createdAt: { $gte: new Date(Date.now() - 30 * 86400000) },
    });
    assert.equal(remainingRecentErr, 52);

    const latestSettings = await getOrCreatePlatformSettings();
    assert.ok(latestSettings.lastLogCleanupAt);
    assert.ok(latestSettings.lastLogCleanupSummary.errorLogsDeleted >= 2);
    assert.ok(latestSettings.lastLogCleanupSummary.preservedErrorLogs >= 1);
});

test("3. User & Organizer Activity Feeds: capped at last 30 days and maximum 30 items", async () => {
    const fortyDaysAgo = new Date(Date.now() - 40 * 24 * 60 * 60 * 1000);
    const now = Date.now();

    // Seed 1 old notification (>30d) + 35 recent notifications for regularUser
    const userNotifs = [
        {
            recipient: regularUser._id,
            sender: organizerUser._id,
            type: "system",
            title: "Old User Activity",
            message: "Should be excluded (>30 days)",
            createdAt: fortyDaysAgo,
            updatedAt: fortyDaysAgo,
        },
    ];
    for (let i = 0; i < 35; i++) {
        const ts = new Date(now - i * 60 * 1000);
        userNotifs.push({
            recipient: regularUser._id,
            sender: organizerUser._id,
            type: "system",
            title: `Recent User Activity ${i}`,
            message: `Message ${i}`,
            createdAt: ts,
            updatedAt: ts,
        });
    }
    const insertedUserNotifs = await Notification.insertMany(userNotifs);
    createdNotificationIds.push(...insertedUserNotifs.map((n) => n._id));

    // Seed 1 old notification (>30d) + 35 recent notifications for organizerUser
    const orgNotifs = [
        {
            recipient: organizerUser._id,
            sender: headAdmin._id,
            type: "system",
            title: "Old Organizer Activity",
            message: "Should be excluded (>30 days)",
            createdAt: fortyDaysAgo,
            updatedAt: fortyDaysAgo,
        },
    ];
    for (let i = 0; i < 35; i++) {
        const ts = new Date(now - i * 60 * 1000);
        orgNotifs.push({
            recipient: organizerUser._id,
            sender: headAdmin._id,
            type: "system",
            title: `Recent Organizer Activity ${i}`,
            message: `Org Message ${i}`,
            createdAt: ts,
            updatedAt: ts,
        });
    }
    const insertedOrgNotifs = await Notification.insertMany(orgNotifs);
    createdNotificationIds.push(...insertedOrgNotifs.map((n) => n._id));

    const userActRes = await fetch(`${baseUrl}/api/users/activity`, {
        headers: authHeaders(regularUser),
    });
    assert.equal(userActRes.status, 200);
    const userActJson = await userActRes.json();
    assert.equal(userActJson.data.windowDays, 30);
    assert.equal(userActJson.data.limit, 30);
    assert.equal(userActJson.data.activities.length, 30);
    assert.ok(
        !userActJson.data.activities.some((a) => a.title === "Old User Activity"),
        "User activity older than 30 days must be excluded"
    );

    const cutoff = Date.now() - 30 * 24 * 60 * 60 * 1000;
    for (const item of userActJson.data.activities) {
        assert.ok(new Date(item.timestamp).getTime() >= cutoff);
    }

    const orgActRes = await fetch(`${baseUrl}/api/users/organizer/activity`, {
        headers: authHeaders(organizerUser),
    });
    assert.equal(orgActRes.status, 200);
    const orgActJson = await orgActRes.json();
    assert.equal(orgActJson.data.windowDays, 30);
    assert.equal(orgActJson.data.limit, 30);
    assert.equal(orgActJson.data.activities.length, 30);
    assert.ok(
        !orgActJson.data.activities.some((a) => a.title === "Old Organizer Activity"),
        "Organizer activity older than 30 days must be excluded"
    );
});

test("4. Organizers are blocked (403) from booking or joining waitlist on their own events", async () => {
    // 1. Organizer cannot call createOrder on their own paid event
    const selfOrderRes = await fetch(`${baseUrl}/api/payments/create-order`, {
        method: "POST",
        headers: authHeaders(organizerUser),
        body: JSON.stringify({
            eventId: testEvent._id,
            ticketName: "Standard",
            quantity: 1,
            attendee: {
                first_name: "Org",
                last_name: "Host",
                email: organizerUser.email,
            },
        }),
    });
    assert.equal(selfOrderRes.status, 403);
    const selfOrderJson = await selfOrderRes.json();
    assert.match(selfOrderJson.message, /Organizers cannot book tickets for their own events/i);

    // 2. Organizer cannot call createOrder on their own FREE event either
    const freeOwnEvent = await Event.create({
        title: `Free Own Event ${Date.now()}`,
        description: "Free own event",
        eventType: "public",
        approvalStatus: "approved",
        date: new Date(Date.now() + 7 * 86400000),
        startTime: "12:00 PM",
        durationHours: 2,
        currency: "INR",
        allowWaitList: true,
        location: { mode: "online", online: { platform: "Zoom", joinUrl: "https://example.com/free" } },
        tickets: [{ name: "Free", price: 0, currency: "INR", quantity: 1, sold: 1 }],
        organizer: organizerUser._id,
        organizerSnapshot: { name: "Org Host" },
    });

    const selfFreeOrderRes = await fetch(`${baseUrl}/api/payments/create-order`, {
        method: "POST",
        headers: authHeaders(organizerUser),
        body: JSON.stringify({
            eventId: freeOwnEvent._id,
            ticketName: "Free",
            quantity: 1,
            attendee: {
                first_name: "Org",
                last_name: "Host",
                email: organizerUser.email,
            },
        }),
    });
    assert.equal(selfFreeOrderRes.status, 403);

    // 3. Organizer cannot call verifyPayment on a payment whose organizer matches req.user._id
    const ownPayment = await Payment.create({
        user: regularUser._id,
        event: testEvent._id,
        organizer: organizerUser._id,
        razorpayOrderId: `order_mock_self_guard_${Date.now()}`,
        amount: 29500,
        currency: "INR",
        status: "created",
        gatewayMode: "test",
    });

    const selfVerifyRes = await fetch(`${baseUrl}/api/payments/verify`, {
        method: "POST",
        headers: authHeaders(organizerUser),
        body: JSON.stringify({
            razorpay_order_id: ownPayment.razorpayOrderId,
            razorpay_payment_id: "pay_mock_self_guard",
            razorpay_signature: "sig_mock_self_guard",
        }),
    });
    assert.equal(selfVerifyRes.status, 403);
    const selfVerifyJson = await selfVerifyRes.json();
    assert.match(selfVerifyJson.message, /Organizers cannot book tickets for their own events/i);
    await Payment.deleteOne({ _id: ownPayment._id });

    // 4. Organizer cannot join the waitlist for their own sold-out event
    const selfWaitlistRes = await fetch(`${baseUrl}/api/events/${freeOwnEvent._id}/waitlist`, {
        method: "POST",
        headers: authHeaders(organizerUser),
        body: JSON.stringify({ ticketName: "Free", quantity: 1 }),
    });
    assert.equal(selfWaitlistRes.status, 403);
    const selfWaitlistJson = await selfWaitlistRes.json();
    assert.match(selfWaitlistJson.message, /Organizers cannot join the waitlist for their own events/i);

    // 5. Normal user can still book testEvent cleanly
    const userOrderRes = await fetch(`${baseUrl}/api/payments/create-order`, {
        method: "POST",
        headers: authHeaders(regularUser),
        body: JSON.stringify({
            eventId: testEvent._id,
            ticketName: "Standard",
            quantity: 1,
            attendee: {
                first_name: "Regular",
                last_name: "Buyer",
                email: regularUser.email,
            },
        }),
    });
    assert.equal(userOrderRes.status, 200);
});
