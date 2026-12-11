import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import "../src/config/env.js";
import app from "../src/app.js";
import connectDB from "../src/config/db.js";
import User from "../src/models/User.js";
import RolePermission from "../src/models/RolePermission.js";
import AuditLog from "../src/models/AuditLog.js";
import generateToken from "../src/utils/generateToken.js";

let server;
let baseUrl;

const makeAuthHeaders = (user) => {
    const token = generateToken(user, `test-sess-${user._id}`);
    return {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
    };
};

test.before(async () => {
    if (!process.env.JWT_SECRET) {
        process.env.JWT_SECRET = "test_perm_e2e_secret";
    }
    await connectDB();
    await User.deleteMany({ email: /@test-perm-e2e\.com$/ });
    await new Promise((resolve) => {
        server = app.listen(0, () => {
            const addr = server.address();
            baseUrl = `http://127.0.0.1:${addr.port}`;
            resolve();
        });
    });
});

test.after(async () => {
    await User.deleteMany({ email: /@test-perm-e2e\.com$/ });
    await RolePermission.deleteOne({ role: "user" });
    await AuditLog.deleteMany({ "details.actor": /@test-perm-e2e\.com$/ });
    if (server) {
        await new Promise((resolve) => server.close(resolve));
    }
    await mongoose.connection.close();
});

test("API E2E: Shared User Role, Per-Account Organizer & Admin, HeadAdmin, and Manage-Others", async () => {
    const ts = Date.now();

    const headAdmin = await User.create({
        userId: `ha_e2e_${ts}`,
        email: `ha_${ts}@test-perm-e2e.com`,
        password: "hashedpassword",
        role: "headAdmin",
        profile: { firstName: "Head", lastName: "Admin" },
    });

    const adminFull = await User.create({
        userId: `admf_e2e_${ts}`,
        email: `admf_${ts}@test-perm-e2e.com`,
        password: "hashedpassword",
        role: "admin",
        permissions: {
            users_view: true,
            users_manage: true,
            events_manage: false,
            events_approve: false,
            permissions_manage: true,
            analytics_view: false,
        },
        profile: { firstName: "Admin", lastName: "Full" },
    });

    const adminLimited = await User.create({
        userId: `adml_e2e_${ts}`,
        email: `adml_${ts}@test-perm-e2e.com`,
        password: "hashedpassword",
        role: "admin",
        permissions: {
            users_view: false,
            events_manage: true,
            permissions_manage: false,
            analytics_view: true,
        },
        profile: { firstName: "Admin", lastName: "Limited" },
    });

    const orgAllowed = await User.create({
        userId: `orga_e2e_${ts}`,
        email: `orga_${ts}@test-perm-e2e.com`,
        password: "hashedpassword",
        role: "organizer",
        permissions: {
            events_create: true,
            bookings_status: true,
            permissions_manage: true,
            analytics_view: true,
        },
        profile: { firstName: "Org", lastName: "Allowed" },
    });

    const orgBlocked = await User.create({
        userId: `orgb_e2e_${ts}`,
        email: `orgb_${ts}@test-perm-e2e.com`,
        password: "hashedpassword",
        role: "organizer",
        permissions: {
            events_create: false,
            bookings_status: false,
            permissions_manage: false,
            analytics_view: false,
        },
        profile: { firstName: "Org", lastName: "Blocked" },
    });

    const stdUser1 = await User.create({
        userId: `u1_e2e_${ts}`,
        email: `u1_${ts}@test-perm-e2e.com`,
        password: "hashedpassword",
        role: "user",
        profile: { firstName: "User", lastName: "One" },
    });

    const stdUser2 = await User.create({
        userId: `u2_e2e_${ts}`,
        email: `u2_${ts}@test-perm-e2e.com`,
        password: "hashedpassword",
        role: "user",
        profile: { firstName: "User", lastName: "Two" },
    });

    // 1. Admin account separation on real HTTP APIs
    const admUsersAllowedRes = await fetch(`${baseUrl}/api/admin/users`, {
        headers: makeAuthHeaders(adminFull),
    });
    assert.equal(admUsersAllowedRes.status, 200, "adminFull with users_view: true can GET /api/admin/users");

    const admEventsBlockedRes = await fetch(`${baseUrl}/api/admin/events`, {
        headers: makeAuthHeaders(adminFull),
    });
    assert.equal(admEventsBlockedRes.status, 403, "adminFull with events_manage: false gets 403 on /api/admin/events");

    const admLimEventsRes = await fetch(`${baseUrl}/api/admin/events`, {
        headers: makeAuthHeaders(adminLimited),
    });
    assert.equal(admLimEventsRes.status, 200, "adminLimited with events_manage: true can GET /api/admin/events");

    const admLimPermRes = await fetch(`${baseUrl}/api/admin/permissions`, {
        headers: makeAuthHeaders(adminLimited),
    });
    assert.equal(admLimPermRes.status, 403, "adminLimited with permissions_manage: false gets 403 on /api/admin/permissions");

    // 2. Head Admin has unrestricted access to all admin APIs
    for (const ep of ["/api/admin/users", "/api/admin/events", "/api/admin/permissions", "/api/admin/audit-logs", "/api/errors"]) {
        const res = await fetch(`${baseUrl}${ep}`, { headers: makeAuthHeaders(headAdmin) });
        assert.equal(res.status, 200, `headAdmin must access ${ep}`);
    }

    // 3. Organizer account separation on real HTTP APIs
    const orgAllowedDraftRes = await fetch(`${baseUrl}/api/event-draft`, {
        headers: makeAuthHeaders(orgAllowed),
    });
    assert.equal(orgAllowedDraftRes.status, 200, "orgAllowed with events_create: true can GET /api/event-draft");

    const orgBlockedDraftRes = await fetch(`${baseUrl}/api/event-draft`, {
        headers: makeAuthHeaders(orgBlocked),
    });
    assert.equal(orgBlockedDraftRes.status, 403, "orgBlocked with events_create: false gets 403 on /api/event-draft");

    // 4. Organizer with permissions_manage: true can access permissions API and update another organizer, NOT self or admin
    const orgPermListRes = await fetch(`${baseUrl}/api/admin/permissions`, {
        headers: makeAuthHeaders(orgAllowed),
    });
    assert.equal(orgPermListRes.status, 200, "orgAllowed with permissions_manage: true can GET /api/admin/permissions");

    const orgUpdateOtherRes = await fetch(`${baseUrl}/api/admin/permissions/account/${orgBlocked._id}`, {
        method: "PATCH",
        headers: makeAuthHeaders(orgAllowed),
        body: JSON.stringify({ permissions: { events_create: true } }),
    });
    assert.equal(orgUpdateOtherRes.status, 200, "orgAllowed can update orgBlocked permissions");

    const orgBlockedDraftAfter = await fetch(`${baseUrl}/api/event-draft`, {
        headers: makeAuthHeaders(orgBlocked),
    });
    assert.equal(orgBlockedDraftAfter.status, 200, "orgBlocked now has events_create: true and can GET /api/event-draft");

    const orgSelfUpdateRes = await fetch(`${baseUrl}/api/admin/permissions/account/${orgAllowed._id}`, {
        method: "PATCH",
        headers: makeAuthHeaders(orgAllowed),
        body: JSON.stringify({ permissions: { users_view: true } }),
    });
    assert.equal(orgSelfUpdateRes.status, 403, "orgAllowed cannot modify own permissions");

    const orgEscalateAdminRes = await fetch(`${baseUrl}/api/admin/permissions/account/${adminLimited._id}`, {
        method: "PATCH",
        headers: makeAuthHeaders(orgAllowed),
        body: JSON.stringify({ permissions: { users_view: true } }),
    });
    assert.equal(orgEscalateAdminRes.status, 403, "organizer cannot modify higher-rank admin permissions");

    // 5. Shared user role permission update affects ALL user accounts immediately
    const u1BookingsBefore = await fetch(`${baseUrl}/api/bookings/my-bookings`, {
        headers: makeAuthHeaders(stdUser1),
    });
    assert.equal(u1BookingsBefore.status, 200, "stdUser1 initially allowed to access /api/bookings/my-bookings");

    const revokeUserBookingsRes = await fetch(`${baseUrl}/api/admin/permissions/role/user`, {
        method: "PATCH",
        headers: makeAuthHeaders(adminFull),
        body: JSON.stringify({
            role: "user",
            permissions: { bookings_view: false, bookings_create: false },
        }),
    });
    assert.equal(revokeUserBookingsRes.status, 200, "adminFull can update shared user role permissions");

    const u1BookingsAfter = await fetch(`${baseUrl}/api/bookings/my-bookings`, {
        headers: makeAuthHeaders(stdUser1),
    });
    const u2BookingsAfter = await fetch(`${baseUrl}/api/bookings/my-bookings`, {
        headers: makeAuthHeaders(stdUser2),
    });
    assert.equal(u1BookingsAfter.status, 403, "stdUser1 gets 403 after shared user bookings_view revoked");
    assert.equal(u2BookingsAfter.status, 403, "stdUser2 ALSO gets 403 after shared user bookings_view revoked");
});
