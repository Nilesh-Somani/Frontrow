import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import app from "../src/app.js";
import User from "../src/models/User.js";
import Event from "../src/models/Event.js";
import Booking from "../src/models/Booking.js";
import Category from "../src/models/Category.js";
import AuditLog from "../src/models/AuditLog.js";
import ErrorLog from "../src/models/ErrorLog.js";
import connectDB from "../src/config/db.js";
import generateToken from "../src/utils/generateToken.js";
import { getDefaultPermissionsForRole } from "../src/config/permissions.js";

const JWT_SECRET = process.env.JWT_SECRET || "test_jwt_secret_key_12345";
process.env.JWT_SECRET = JWT_SECRET;

let server;
let baseUrl;
let adminUser;
let adminToken;
let orgAlpha;
let orgBeta;
let globalCat;
let pendingCustomCat;
let evAlpha;
let evBeta;
let createdBooking;
let createdAudit;
let createdError;

test.before(async () => {
    await connectDB();
    await User.deleteMany({ email: /@test-admin-dash\.com$/ });

    const pwd = await bcrypt.hash("AdminPass123!", 10);
    adminUser = await User.create({
        userId: `adm_dash_${Date.now()}`,
        email: `admin_${Date.now()}@test-admin-dash.com`,
        password: pwd,
        role: "admin",
        permissions: getDefaultPermissionsForRole("admin"),
        profile: { firstName: "Chief", lastName: "Moderator" },
    });
    adminToken = generateToken(adminUser, "sess_adm_1");

    orgAlpha = await User.create({
        userId: `org_alpha_${Date.now()}`,
        email: `alpha_${Date.now()}@test-admin-dash.com`,
        password: pwd,
        role: "organizer",
        permissions: getDefaultPermissionsForRole("organizer"),
        profile: { firstName: "Alpha", lastName: "Planner" },
        organizerProfile: {
            businessInfo: {
                businessName: "Alpha Stage Studios",
                phone: "9999911111",
                address: "10 Alpha Way",
            },
            isCompleted: true,
            status: "approved",
        },
    });

    orgBeta = await User.create({
        userId: `org_beta_${Date.now()}`,
        email: `beta_${Date.now()}@test-admin-dash.com`,
        password: pwd,
        role: "organizer",
        permissions: getDefaultPermissionsForRole("organizer"),
        profile: { firstName: "Beta", lastName: "Curator" },
        organizerProfile: {
            businessInfo: {
                businessName: "Beta Tech Gatherings",
                phone: "9999922222",
                address: "20 Beta Lane",
            },
            isCompleted: true,
            status: "approved",
        },
    });

    globalCat = await Category.create({
        name: `GlobalAdminTestCat ${Date.now()}`,
        slug: `global-adm-cat-${Date.now()}`,
        scope: "global",
        approvalStatus: "approved",
        isActive: true,
    });

    pendingCustomCat = await Category.create({
        name: `CustomDroneRacing ${Date.now()}`,
        slug: `custom-drone-${Date.now()}`,
        scope: "organizer",
        approvalStatus: "pending",
        ownerOrganizer: orgAlpha._id,
        isActive: true,
    });

    evAlpha = await Event.create({
        title: "Alpha Sound Live",
        slug: `alpha-sound-${Date.now()}`,
        description: "Live music performance by Alpha Stage.",
        organizer: orgAlpha._id,
        categories: [globalCat._id, pendingCustomCat._id],
        date: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000),
        startTime: "19:00",
        durationHours: 2,
        originalCurrency: "INR",
        currency: "INR",
        approvalStatus: "pending",
        location: { mode: "online", online: { platform: "Zoom" } },
        tickets: [{ name: "Standard", price: 1200, quantity: 50, sold: 2 }],
        bookingsCount: 2,
    });

    evBeta = await Event.create({
        title: "Beta Cloud Conf",
        slug: `beta-cloud-${Date.now()}`,
        description: "Cloud architecture summit.",
        organizer: orgBeta._id,
        categories: [globalCat._id],
        date: new Date(Date.now() + 9 * 24 * 60 * 60 * 1000),
        startTime: "10:00",
        durationHours: 4,
        originalCurrency: "INR",
        currency: "INR",
        approvalStatus: "approved",
        location: { mode: "online", online: { platform: "Meet" } },
        tickets: [{ name: "Pass", price: 800, quantity: 100, sold: 1 }],
        bookingsCount: 1,
    });

    createdBooking = await Booking.create({
        user: orgBeta._id,
        organizer: orgAlpha._id,
        event: evAlpha._id,
        payment: new mongoose.Types.ObjectId(),
        attendanceMode: "online",
        ticket: { name: "Standard", price: 1200, quantity: 2 },
        amountPaid: 2400,
        currency: "INR",
        status: "confirmed",
    });

    createdAudit = await AuditLog.create({
        userId: adminUser._id,
        action: "ADMIN_ACTION",
        resource: "Category",
        description: "Tested audit feed visibility",
        status: "SUCCESS",
    });

    createdError = await ErrorLog.create({
        message: "Test gateway timeout alert",
        severity: "fatal",
        status: "pending",
        isResolved: false,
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
    if (createdBooking?._id) await Booking.deleteOne({ _id: createdBooking._id });
    if (evAlpha?._id) await Event.deleteOne({ _id: evAlpha._id });
    if (evBeta?._id) await Event.deleteOne({ _id: evBeta._id });
    if (globalCat?._id) await Category.deleteOne({ _id: globalCat._id });
    if (pendingCustomCat?._id) await Category.deleteOne({ _id: pendingCustomCat._id });
    if (createdAudit?._id) await AuditLog.deleteOne({ _id: createdAudit._id });
    if (createdError?._id) await ErrorLog.deleteOne({ _id: createdError._id });
    await User.deleteMany({ email: /@test-admin-dash\.com$/ });
    await mongoose.connection.close();
});

async function apiJson(method, path, body = undefined, token = adminToken) {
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

test("Admin Events supports Category filter, Organizer filter by ID & name, and returns categoriesList + organizersList", async () => {
    const allRes = await apiJson("GET", "/api/admin/events?status=all&limit=50");
    assert.equal(allRes.status, 200);
    assert.ok(allRes.data.data.categoriesList.some((c) => String(c._id) === String(globalCat._id)));
    assert.ok(allRes.data.data.categoriesList.some((c) => String(c._id) === String(pendingCustomCat._id)));
    assert.ok(allRes.data.data.organizersList.some((o) => String(o._id) === String(orgAlpha._id)));

    const byOrgName = await apiJson("GET", "/api/admin/events?status=all&organizer=Alpha+Stage");
    assert.equal(byOrgName.status, 200);
    assert.ok(byOrgName.data.data.events.some((e) => String(e._id) === String(evAlpha._id)));
    assert.ok(!byOrgName.data.data.events.some((e) => String(e._id) === String(evBeta._id)));

    const byPendingCat = await apiJson("GET", `/api/admin/events?status=all&category=${pendingCustomCat._id}`);
    assert.equal(byPendingCat.status, 200);
    assert.ok(byPendingCat.data.data.events.some((e) => String(e._id) === String(evAlpha._id)));
    assert.ok(!byPendingCat.data.data.events.some((e) => String(e._id) === String(evBeta._id)));
});

test("Admin Category Management approves organizer proposals and edits/archives past categories", async () => {
    const allCats = await apiJson("GET", "/api/categories?all=true");
    assert.equal(allCats.status, 200);
    assert.ok(allCats.data.data.categories.some((c) => String(c._id) === String(pendingCustomCat._id)));

    const approveGlobal = await apiJson("PATCH", `/api/categories/${pendingCustomCat._id}/review`, {
        decision: "approve_global",
    });
    assert.equal(approveGlobal.status, 200);
    assert.equal(approveGlobal.data.data.scope, "global");
    assert.equal(approveGlobal.data.data.approvalStatus, "approved");

    const updatedCat = await apiJson("PUT", `/api/categories/${pendingCustomCat._id}`, {
        description: "Updated admin description",
    });
    assert.equal(updatedCat.status, 200);
    assert.equal(updatedCat.data.data.description, "Updated admin description");

    const archivedCat = await apiJson("DELETE", `/api/categories/${pendingCustomCat._id}`);
    assert.equal(archivedCat.status, 200);
});

test("Admin Dashboard Overview returns Active Organizers, Total Revenue, charts, Recent Admin Actions, and System Alerts", async () => {
    const ov = await apiJson("GET", "/api/admin/dashboard-overview");
    assert.equal(ov.status, 200);
    const { stats, charts, recentAdminActions, systemAlerts } = ov.data.data;

    assert.ok(stats.activeOrganizers >= 2, "Must count active approved organizers");
    assert.ok(stats.totalRevenue >= 2400, "Must include confirmed booking revenue");
    assert.ok(Array.isArray(charts.revenueByEvent));
    assert.ok(typeof charts.userRoles.organizers === "number");
    assert.ok(recentAdminActions.some((a) => a.resource === "Category"));
    assert.ok(systemAlerts.some((s) => s.severity === "critical" || s.title.includes("System Error")));
});

test("Translation API exposes provider metadata and batch bundle endpoint", async () => {
    const meta = await apiJson("GET", "/api/translations/bundle/es");
    assert.equal(meta.status, 200);
    assert.equal(meta.data.data.mode, "dynamic-api");

    const sameLang = await apiJson("POST", "/api/translations/bundle", {
        targetLang: "en",
        sourceLang: "en",
        keys: { "button.save": "Save" },
    });
    assert.equal(sameLang.status, 200);
    assert.equal(sameLang.data.data.translations["button.save"], "Save");
});
