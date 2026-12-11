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
import { validatePreferences } from "../src/utils/preferenceValidation.js";

let server;
let baseUrl;

const makeAuthHeaders = (user) => {
    const token = generateToken(user, `test-v2-${user._id}`);
    return {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
    };
};

test.before(async () => {
    if (!process.env.JWT_SECRET) {
        process.env.JWT_SECRET = "test_v2_secret";
    }
    await connectDB();
    await User.deleteMany({ email: /@test-v2\.com$/ });
    await new Promise((resolve) => {
        server = app.listen(0, () => {
            const addr = server.address();
            baseUrl = `http://127.0.0.1:${addr.port}`;
            resolve();
        });
    });
});

test.after(async () => {
    await User.deleteMany({ email: /@test-v2\.com$/ });
    await AuditLog.deleteMany({ "details.createdAdminEmail": /@test-v2\.com$/ });
    if (server) {
        await new Promise((resolve) => server.close(resolve));
    }
    await mongoose.connection.close();
});

test("Preferences: validatePreferences accepts valid dateFormat and rejects invalid dateFormat", () => {
    assert.equal(validatePreferences({ dateFormat: "DD/MM/YYYY" }).isValid, true);
    assert.equal(validatePreferences({ dateFormat: "YYYY-MM-DD" }).isValid, true);
    assert.equal(validatePreferences({ dateFormat: "MMM D, YYYY" }).isValid, true);
    assert.equal(validatePreferences({ dateFormat: "INVALID_FMT" }).isValid, false);
});

test("Signup Grants, Self Settings Without Permission, Organizer Pending vs Approved, and HeadAdmin-Only Admin Creation", async () => {
    const ts = Date.now();

    // Ensure HeadAdmin exists in test DB
    let headAdmin = await User.findOne({ role: "headAdmin" });
    if (!headAdmin) {
        headAdmin = await User.create({
            userId: `ha_v2_${ts}`,
            email: `ha_v2_${ts}@test-v2.com`,
            password: "hashedpassword",
            role: "headAdmin",
            profile: { firstName: "Head", lastName: "Admin" },
        });
    }

    // 1. Register a standard User -> gets event viewing, booking, self permissions
    const userRegRes = await fetch(`${baseUrl}/api/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            firstName: "Standard",
            lastName: "User",
            userId: `std_v2_${ts}`,
            email: `std_v2_${ts}@test-v2.com`,
            password: "StrongPassword@123",
            role: "user",
            preferences: { language: "en", currency: "INR", timezone: "Asia/Kolkata", dateFormat: "DD/MM/YYYY" },
        }),
    });
    assert.equal(userRegRes.status, 201);
    const userRegData = await userRegRes.json();
    const regUser = userRegData.data.user;
    const regUserToken = userRegData.data.token;

    assert.equal(regUser.permissions.events_view, true);
    assert.equal(regUser.permissions.bookings_view, true);
    assert.equal(regUser.permissions.bookings_create, true);
    assert.equal(regUser.permissions.bookings_cancel, true);
    assert.equal(regUser.permissions.settings_manage, false);
    assert.equal(regUser.settings.preferences.dateFormat, "DD/MM/YYYY");

    // 2. Self settings change succeeds WITHOUT settings_manage permission
    const selfSettingsRes = await fetch(`${baseUrl}/api/users/settings`, {
        method: "PUT",
        headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${regUserToken}`,
        },
        body: JSON.stringify({
            preferences: { dateFormat: "YYYY-MM-DD", currency: "USD" },
        }),
    });
    assert.equal(selfSettingsRes.status, 200, "Self settings update must succeed with only self auth token");
    const updatedSelf = await selfSettingsRes.json();
    assert.equal(updatedSelf.data.settings.preferences.dateFormat, "YYYY-MM-DD");

    // 3. Register an Organizer -> gets ONLY limited pending permissions until approved
    const orgRegRes = await fetch(`${baseUrl}/api/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            firstName: "Pending",
            lastName: "Org",
            userId: `org_v2_${ts}`,
            email: `org_v2_${ts}@test-v2.com`,
            password: "StrongPassword@123",
            role: "organizer",
        }),
    });
    assert.equal(orgRegRes.status, 201);
    const orgRegData = await orgRegRes.json();
    const pendingOrg = orgRegData.data.user;
    const pendingOrgToken = orgRegData.data.token;

    assert.equal(pendingOrg.organizerProfile.status, "pending");
    assert.equal(pendingOrg.permissions.events_view, true);
    assert.equal(pendingOrg.permissions.bookings_create, true);
    assert.equal(pendingOrg.permissions.organizers_apply, true);
    assert.equal(pendingOrg.permissions.events_create, true, "Pending organizer can create event drafts & request publication");
    assert.equal(pendingOrg.permissions.events_edit, false);
    assert.equal(pendingOrg.permissions.bookings_status, false);

    // Pending organizer can open event drafts for draft creation
    const draftRes = await fetch(`${baseUrl}/api/event-draft`, {
        headers: { Authorization: `Bearer ${pendingOrgToken}` },
    });
    assert.equal(draftRes.status, 200);

    // Pending organizer is NOT included in approved organizers directory yet
    const orgListBeforeRes = await fetch(`${baseUrl}/api/admin/organizers`, {
        headers: makeAuthHeaders(headAdmin),
    });
    assert.equal(orgListBeforeRes.status, 200);
    const orgListBefore = await orgListBeforeRes.json();
    assert.equal(
        orgListBefore.data.organizers.some((o) => String(o._id) === String(pendingOrg._id)),
        false,
        "Unapproved organizer must NOT appear in organizers list"
    );

    // Approve the organizer -> receives full organizer permissions and joins organizers list
    const approveRes = await fetch(`${baseUrl}/api/admin/organizers/applications/${pendingOrg._id}/approve`, {
        method: "PATCH",
        headers: makeAuthHeaders(headAdmin),
        body: JSON.stringify({}),
    });
    assert.equal(approveRes.status, 200);

    const orgListAfterRes = await fetch(`${baseUrl}/api/admin/organizers`, {
        headers: makeAuthHeaders(headAdmin),
    });
    const orgListAfter = await orgListAfterRes.json();
    assert.equal(
        orgListAfter.data.organizers.some((o) => String(o._id) === String(pendingOrg._id)),
        true,
        "Approved organizer now appears in organizers list"
    );

    // 4. Only HeadAdmin can create Admin / SubAdmin accounts with explicit permissions
    const limitedAdminRes = await fetch(`${baseUrl}/api/admin/users/create-admin`, {
        method: "POST",
        headers: makeAuthHeaders(headAdmin),
        body: JSON.stringify({
            firstName: "Scoped",
            lastName: "Admin",
            userId: `scadm_v2_${ts}`,
            email: `scadm_v2_${ts}@test-v2.com`,
            password: "StrongPassword@123",
            role: "admin",
            permissions: {
                events_manage: true,
                users_view: true,
            },
        }),
    });
    assert.equal(limitedAdminRes.status, 201);
    const limitedAdminPayload = await limitedAdminRes.json();
    const createdAdmin = limitedAdminPayload.data.user;
    assert.equal(createdAdmin.permissions.events_manage, true);
    assert.equal(createdAdmin.permissions.users_view, true);
    assert.equal(createdAdmin.permissions.permissions_manage, false, "Ungranted permission must be false");
    assert.equal(createdAdmin.permissions.users_delete, false, "Ungranted permission must be false");

    // Regular admin (even with permissions_manage: true) CANNOT create another admin
    const adminWithPerm = await User.create({
        userId: `adm_p_${ts}`,
        email: `adm_p_${ts}@test-v2.com`,
        password: "hashedpassword",
        role: "admin",
        permissions: { users_manage: true, permissions_manage: true, settings_manage: true },
        profile: { firstName: "Regular", lastName: "Admin" },
    });

    const nonHeadCreateRes = await fetch(`${baseUrl}/api/admin/users/create-admin`, {
        method: "POST",
        headers: makeAuthHeaders(adminWithPerm),
        body: JSON.stringify({
            firstName: "Blocked",
            lastName: "Admin",
            userId: `blk_v2_${ts}`,
            email: `blk_v2_${ts}@test-v2.com`,
            password: "StrongPassword@123",
            role: "admin",
            permissions: { events_view: true },
        }),
    });
    assert.equal(nonHeadCreateRes.status, 403, "Non-headAdmin must be blocked from creating admin accounts");

    // Admin with settings_manage CAN update another user's settings
    const adminManageUserSettings = await fetch(`${baseUrl}/api/admin/users/${regUser._id}/settings`, {
        method: "PUT",
        headers: makeAuthHeaders(adminWithPerm),
        body: JSON.stringify({ preferences: { dateFormat: "D MMM YYYY" } }),
    });
    assert.equal(adminManageUserSettings.status, 200);
});
