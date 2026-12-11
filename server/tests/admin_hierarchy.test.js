import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import User from "../src/models/User.js";
import AuditLog from "../src/models/AuditLog.js";
import connectDB from "../src/config/db.js";
import { initHeadAdmin } from "../src/config/initHeadAdmin.js";
import { ROLE_RANKS } from "../src/controllers/admin.controller.js";

test.before(async () => {
    await connectDB();
});

test.after(async () => {
    await User.deleteMany({ email: /@test-hierarchy\.com$/ });
    await AuditLog.deleteMany({ path: "/test-audit-hierarchy" });
    await mongoose.connection.close();
});

test("Admin Hierarchy: Role ranks order and hierarchy definitions", () => {
    assert.ok(ROLE_RANKS.headAdmin > ROLE_RANKS.admin);
    assert.ok(ROLE_RANKS.admin > ROLE_RANKS.organizer);
    assert.ok(ROLE_RANKS.organizer > ROLE_RANKS.user);
});

test("Admin Hierarchy: Idempotent Head Admin initialization", async () => {
    process.env.HEAD_ADMIN_EMAIL = "headadmin_test@test-hierarchy.com";
    process.env.HEAD_ADMIN_PASSWORD = "HeadAdminSecret123!";
    process.env.HEAD_ADMIN_USER_ID = "headadmin_test_auto";

    await initHeadAdmin();

    const headAdmin = await User.findOne({ email: "headadmin_test@test-hierarchy.com" });
    assert.ok(headAdmin, "Head Admin should be created");
    assert.equal(headAdmin.role, "headAdmin");

    // Second call must be idempotent
    await initHeadAdmin();
    const count = await User.countDocuments({ email: "headadmin_test@test-hierarchy.com" });
    assert.equal(count, 1, "Head Admin should not be duplicated");

    // Attempting to create a second headAdmin must fail
    await assert.rejects(
        () =>
            User.create({
                userId: "second_headadmin_" + Date.now(),
                email: `second_headadmin_${Date.now()}@test-hierarchy.com`,
                password: "hashedpassword",
                role: "headAdmin",
                profile: { firstName: "Second", lastName: "HeadAdmin" },
            }),
        /Only one headAdmin account is allowed/
    );

    // Calling initHeadAdmin with different env must still keep only ONE headAdmin
    process.env.HEAD_ADMIN_EMAIL = "another_headadmin@test-hierarchy.com";
    process.env.HEAD_ADMIN_USER_ID = "another_headadmin_auto";
    await initHeadAdmin();
    const totalHeadAdmins = await User.countDocuments({ role: "headAdmin" });
    assert.equal(totalHeadAdmins, 1, "Only one headAdmin account may exist in the database");
});

test("Audit Log: Validation supports UNKNOWN action and Unknown resource", async () => {
    const dummyUser = await User.create({
        userId: "audit_test_user_" + Date.now(),
        email: `audit_${Date.now()}@test-hierarchy.com`,
        password: "hashedpassword",
        role: "user",
        profile: { firstName: "Audit", lastName: "Tester" },
    });

    const log = await AuditLog.create({
        userId: dummyUser._id,
        action: "UNKNOWN",
        resource: "Unknown",
        method: "OPTIONS",
        path: "/test-audit-hierarchy",
        statusCode: 200,
        ipAddress: "127.0.0.1",
        userAgent: "NodeTest",
    });

    assert.ok(log._id, "AuditLog should be saved with UNKNOWN action and Unknown resource");
    assert.equal(log.action, "UNKNOWN");
    assert.equal(log.resource, "Unknown");
});
