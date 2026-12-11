import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import User from "../src/models/User.js";
import AuditLog from "../src/models/AuditLog.js";
import ErrorLog from "../src/models/ErrorLog.js";
import RolePermission from "../src/models/RolePermission.js";
import connectDB from "../src/config/db.js";
import { logError, sanitizeLogData } from "../src/utils/logError.js";
import {
    checkUserPermission,
    checkAnyUserPermission,
    requirePermission,
    requireAnyPermission,
    getEffectiveUserPermissions,
} from "../src/middleware/permission.middleware.js";
import { getErrors, getErrorById, resolveError } from "../src/controllers/error.controller.js";
import {
    getAuditLogs,
    getAuditLogById,
    getPermissions,
    updateRolePermissions,
    updateAccountPermissions,
} from "../src/controllers/admin.controller.js";

test.before(async () => {
    await connectDB();
});

test.after(async () => {
    await User.deleteMany({ email: /@test-logging\.com$/ });
    await AuditLog.deleteMany({ ipAddress: "127.0.0.99" });
    await ErrorLog.deleteMany({ route: "/test-error-endpoint" });
    await mongoose.connection.close();
});

test("Log Sanitization: Redacts passwords, tokens, 2FA secrets, and credit cards at source", () => {
    const rawData = {
        email: "test@example.com",
        password: "SuperSecretPassword123!",
        token: "jwt.token.here",
        twoFactorSecret: "BASE32SECRET",
        cardNumber: "4111222233334444",
        cvv: "123",
        upiId: "user@okaxis",
        nested: {
            apiKey: "AKIAIOSFODNN7EXAMPLE",
            safeField: "safe value",
        },
    };

    const sanitized = sanitizeLogData(rawData);

    assert.equal(sanitized.email, "test@example.com");
    assert.equal(sanitized.password, "[REDACTED]");
    assert.equal(sanitized.token, "[REDACTED]");
    assert.equal(sanitized.twoFactorSecret, "[REDACTED]");
    assert.equal(sanitized.cardNumber, "[REDACTED]");
    assert.equal(sanitized.cvv, "[REDACTED]");
    assert.equal(sanitized.nested.apiKey, "[REDACTED]");
    assert.equal(sanitized.nested.safeField, "safe value");
});

test("Error Logs: Creation, severity tagging, search, and pagination", async () => {
    // Create sample error logs
    await ErrorLog.create({
        message: "Unique database failure test",
        statusCode: 500,
        severity: "fatal",
        route: "/test-error-endpoint",
        method: "POST",
        controller: "test.controller",
        request: {
            body: { action: "fail" },
        },
    });

    await ErrorLog.create({
        message: "Unique validation warn test",
        statusCode: 400,
        severity: "warn",
        route: "/test-error-endpoint",
        method: "GET",
        controller: "test.controller",
    });

    let resData = null;
    const req = {
        query: { search: "Unique database failure", severity: "fatal" },
    };
    const res = {
        status: () => ({
            json: (d) => {
                resData = d;
            },
        }),
    };

    await getErrors(req, res, (err) => {
        if (err) throw err;
    });

    assert.ok(resData.data.errors);
    assert.ok(resData.data.errors.length >= 1);
    assert.equal(resData.data.errors[0].severity, "fatal");
    assert.match(resData.data.errors[0].message, /Unique database failure/);
});

test("Error Logs: Details fetching and resolution", async () => {
    const errorEntry = await ErrorLog.create({
        message: "Test resolution target",
        statusCode: 500,
        severity: "error",
        route: "/test-error-endpoint",
        method: "POST",
    });

    const adminUser = await User.create({
        userId: "admin_res_" + Date.now(),
        email: `admin_res_${Date.now()}@test-logging.com`,
        password: "hashedpassword",
        role: "admin",
        profile: { firstName: "Admin", lastName: "Resolver" },
    });

    let resolvedData = null;
    const resolveReq = {
        params: { id: errorEntry._id.toString() },
        user: adminUser,
    };
    const resolveRes = {
        status: () => ({
            json: (d) => {
                resolvedData = d;
            },
        }),
    };

    await resolveError(resolveReq, resolveRes, (err) => {
        if (err) throw err;
    });

    assert.ok(resolvedData.data.error);
    assert.equal(resolvedData.data.error.isResolved, true);
    assert.equal(resolvedData.data.error.resolvedBy._id.toString(), adminUser._id.toString());
});

test("Audit Logs: List, filter by action/resource, and details", async () => {
    const actor = await User.create({
        userId: "actor_" + Date.now(),
        email: `actor_${Date.now()}@test-logging.com`,
        password: "hashedpassword",
        role: "admin",
        profile: { firstName: "Audit", lastName: "Actor" },
    });

    const auditEntry = await AuditLog.create({
        userId: actor._id,
        action: "ROLE_CHANGE",
        resource: "User",
        details: { targetRole: "admin" },
        ipAddress: "127.0.0.99",
        userAgent: "IntegrationTestRunner/1.0",
        statusCode: 200,
        success: true,
    });

    let resData = null;
    const req = {
        query: { action: "ROLE_CHANGE", resource: "User", search: "127.0.0.99" },
    };
    const res = {
        status: () => ({
            json: (d) => {
                resData = d;
            },
        }),
    };

    await getAuditLogs(req, res, (err) => {
        if (err) throw err;
    });

    assert.ok(resData.data.auditLogs);
    assert.ok(resData.data.auditLogs.length >= 1);
    assert.equal(resData.data.auditLogs[0].action, "ROLE_CHANGE");
    assert.equal(resData.data.auditLogs[0].resource, "User");

    // Test get single detail
    let detailData = null;
    const detailReq = { params: { id: auditEntry._id.toString() } };
    const detailRes = {
        status: () => ({
            json: (d) => {
                detailData = d;
            },
        }),
    };

    await getAuditLogById(detailReq, detailRes, (err) => {
        if (err) throw err;
    });
    assert.ok(detailData.data.auditLog);
    assert.equal(detailData.data.auditLog._id.toString(), auditEntry._id.toString());
});

test("Permissions Hierarchy: Head Admin has supreme unchangeable authority", async () => {
    const headAdmin = {
        _id: new mongoose.Types.ObjectId(),
        role: "headAdmin",
        permissions: { error_logs_view: false }, // Even if an override is somehow present, it must be ignored
    };

    const hasErrorView = await checkUserPermission(headAdmin, "error_logs_view");
    const hasAuditView = await checkUserPermission(headAdmin, "audit_logs_view");
    const hasPermManage = await checkUserPermission(headAdmin, "permissions_manage");

    assert.equal(hasErrorView, true, "Head Admin must have implicit error_logs_view");
    assert.equal(hasAuditView, true, "Head Admin must have implicit audit_logs_view");
    assert.equal(hasPermManage, true, "Head Admin must have implicit permissions_manage");

    const effective = await getEffectiveUserPermissions(headAdmin);
    assert.equal(effective.error_logs_view, true);
    assert.equal(effective.audit_logs_view, true);
    assert.equal(effective.permissions_manage, true);
});

test("Permissions Hierarchy: Admin respects granular per-account permissions", async () => {
    // 1. Scoped admin with only audit permission
    const auditOnlyAdmin = {
        _id: new mongoose.Types.ObjectId(),
        role: "admin",
        permissions: {
            audit_logs_view: true,
            error_logs_view: false,
        },
    };

    const canAudit = await checkUserPermission(auditOnlyAdmin, "audit_logs_view");
    const canError = await checkUserPermission(auditOnlyAdmin, "error_logs_view");

    assert.equal(canAudit, true, "Admin with audit permission granted can view audit logs");
    assert.equal(canError, false, "Admin with error permission false CANNOT view error logs");

    // 2. Admin account with revoked permissions_manage and error_logs_view
    const restrictedAdmin = {
        _id: new mongoose.Types.ObjectId(),
        role: "admin",
        permissions: {
            events_manage: true,
            permissions_manage: false,
            error_logs_view: false,
        },
    };

    assert.equal(await checkUserPermission(restrictedAdmin, "events_manage"), true);
    assert.equal(await checkUserPermission(restrictedAdmin, "permissions_manage"), false);
    assert.equal(await checkUserPermission(restrictedAdmin, "error_logs_view"), false);

    // 3. Direct middleware check produces 403 when forbidden
    let errResCode = null;
    let errResMsg = null;
    const forbiddenRes = {
        status: (code) => {
            errResCode = code;
            return {
                json: (payload) => {
                    errResMsg = payload.message;
                },
            };
        },
    };

    const errorMiddleware = requirePermission("error_logs_view");
    await errorMiddleware({ user: restrictedAdmin }, forbiddenRes, () => {
        assert.fail("Should not call next() when permission is missing");
    });

    assert.equal(errResCode, 403, "Forbidden request must return 403");
    assert.match(errResMsg, /missing required permission/);

    // 4. requireAnyPermission grants when any listed key is allowed
    const anyMiddleware = requireAnyPermission(["events_manage", "events_approve"]);
    let nextCalled = false;
    await anyMiddleware({ user: restrictedAdmin }, forbiddenRes, () => {
        nextCalled = true;
    });
    assert.equal(nextCalled, true, "requireAnyPermission should allow when one key matches");
});

test("Permissions Model: Shared User Role, Separate Organizer & Admin Accounts, and Manage-Others Enforcement", async () => {
    const ts = Date.now();
    const headAdminActor = await User.create({
        userId: `ha_perm_${ts}`,
        email: `ha_perm_${ts}@test-logging.com`,
        password: "hashedpassword",
        role: "headAdmin",
        profile: { firstName: "Head", lastName: "Admin" },
    });

    const adminOne = await User.create({
        userId: `admin1_perm_${ts}`,
        email: `admin1_perm_${ts}@test-logging.com`,
        password: "hashedpassword",
        role: "admin",
        permissions: { permissions_manage: true, users_view: true, events_manage: false },
        profile: { firstName: "Admin", lastName: "One" },
    });

    const adminTwo = await User.create({
        userId: `admin2_perm_${ts}`,
        email: `admin2_perm_${ts}@test-logging.com`,
        password: "hashedpassword",
        role: "admin",
        permissions: { permissions_manage: false, users_view: false, events_manage: true },
        profile: { firstName: "Admin", lastName: "Two" },
    });

    const orgOne = await User.create({
        userId: `org1_perm_${ts}`,
        email: `org1_perm_${ts}@test-logging.com`,
        password: "hashedpassword",
        role: "organizer",
        permissions: { events_create: true },
        profile: { firstName: "Org", lastName: "One" },
    });

    const orgTwo = await User.create({
        userId: `org2_perm_${ts}`,
        email: `org2_perm_${ts}@test-logging.com`,
        password: "hashedpassword",
        role: "organizer",
        permissions: { events_create: false },
        profile: { firstName: "Org", lastName: "Two" },
    });

    const userA = await User.create({
        userId: `usera_perm_${ts}`,
        email: `usera_perm_${ts}@test-logging.com`,
        password: "hashedpassword",
        role: "user",
        profile: { firstName: "User", lastName: "A" },
    });

    const userB = await User.create({
        userId: `userb_perm_${ts}`,
        email: `userb_perm_${ts}@test-logging.com`,
        password: "hashedpassword",
        role: "user",
        profile: { firstName: "User", lastName: "B" },
    });

    // 1. Separate permissions per organizer account
    assert.equal(await checkUserPermission(orgOne, "events_create"), true);
    assert.equal(await checkUserPermission(orgTwo, "events_create"), false);

    // 2. Separate permissions per admin account
    assert.equal(await checkUserPermission(adminOne, "users_view"), true);
    assert.equal(await checkUserPermission(adminTwo, "users_view"), false);

    // 3. Updating shared user role applies to ALL user accounts
    let roleResData = null;
    await updateRolePermissions(
        {
            body: {
                role: "user",
                permissions: { bookings_cancel: false, analytics_view: false },
            },
            user: adminOne,
            ip: "127.0.0.99",
            get: () => "NodeTestClient",
        },
        {
            status: () => ({
                json: (d) => {
                    roleResData = d;
                },
            }),
        },
        (err) => {
            if (err) throw err;
        }
    );

    assert.equal(roleResData.data.userRole.permissions.bookings_cancel, false);
    assert.equal(await checkUserPermission(userA, "bookings_cancel"), false);
    assert.equal(await checkUserPermission(userB, "bookings_cancel"), false);
    assert.equal(await checkUserPermission(userA, "analytics_view"), false);

    // 4. Cannot update headAdmin permissions or own permissions
    await assert.rejects(
        () =>
            updateAccountPermissions(
                {
                    params: { userId: headAdminActor._id.toString() },
                    body: { permissions: { events_manage: false } },
                    user: adminOne,
                },
                { status: () => ({ json: () => {} }) },
                (err) => {
                    if (err) throw err;
                }
            ),
        /Head Admin permissions are absolute/
    );

    await assert.rejects(
        () =>
            updateAccountPermissions(
                {
                    params: { userId: adminOne._id.toString() },
                    body: { permissions: { events_manage: true } },
                    user: adminOne,
                },
                { status: () => ({ json: () => {} }) },
                (err) => {
                    if (err) throw err;
                }
            ),
        /cannot modify your own permissions/
    );

    // 5. Admin One (with permissions_manage) CAN update Admin Two & Org Two, and AuditLog is created
    let accResData = null;
    await updateAccountPermissions(
        {
            params: { userId: adminTwo._id.toString() },
            body: { permissions: { error_logs_view: true, users_view: true } },
            user: adminOne,
            ip: "127.0.0.99",
            get: () => "NodeTestClient",
        },
        {
            status: () => ({
                json: (d) => {
                    accResData = d;
                },
            }),
        },
        (err) => {
            if (err) throw err;
        }
    );
    assert.equal(accResData.data.account.permissions.error_logs_view, true);
    assert.equal(accResData.data.account.permissions.users_view, true);

    const refreshedAdminTwo = await User.findById(adminTwo._id);
    assert.equal(await checkUserPermission(refreshedAdminTwo, "users_view"), true);

    const auditRecord = await AuditLog.findOne({
        userId: adminOne._id,
        action: "ADMIN_ACTION",
        resource: "Admin",
    }).sort({ createdAt: -1 });
    assert.ok(auditRecord, "Permission change must record an AuditLog entry");

    // 6. getPermissions returns userRole, organizers, and admins (excluding headAdmin)
    let permsPayload = null;
    await getPermissions(
        { user: headAdminActor },
        {
            status: () => ({
                json: (d) => {
                    permsPayload = d.data;
                },
            }),
        },
        (err) => {
            if (err) throw err;
        }
    );
    assert.ok(permsPayload.userRole, "userRole must be returned");
    assert.ok(Array.isArray(permsPayload.organizers), "organizers array must be returned");
    assert.ok(Array.isArray(permsPayload.admins), "admins array must be returned");
    assert.equal(
        permsPayload.admins.some((a) => a.role === "headAdmin"),
        false,
        "headAdmin must NOT appear in editable admins"
    );

    // Restore user RolePermission defaults cleanly so other tests aren't affected
    await RolePermission.deleteOne({ role: "user" });
});
