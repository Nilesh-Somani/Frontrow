import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import User from "../src/models/User.js";
import connectDB from "../src/config/db.js";
import generateToken from "../src/utils/generateToken.js";

const JWT_SECRET = process.env.JWT_SECRET || "test_jwt_secret_key_12345";
process.env.JWT_SECRET = JWT_SECRET;

test.before(async () => {
    await connectDB();
});

test.after(async () => {
    await User.deleteMany({ email: /@test-billing-sessions\.com$/ });
    await mongoose.connection.close();
});

test("Billing: Settings persistence & address update", async () => {
    const user = await User.create({
        userId: "billing_test_" + Date.now(),
        email: `billing_${Date.now()}@test-billing-sessions.com`,
        password: "hashedpassword123",
        role: "user",
        profile: { firstName: "Billing", lastName: "Tester" },
        settings: {
            billing: {
                address: "100 Market St",
                city: "San Francisco",
                state: "CA",
                zip: "94105",
                country: "United States",
                taxId: "US123456789",
            },
        },
    });

    assert.equal(user.settings.billing.address, "100 Market St");
    assert.equal(user.settings.billing.city, "San Francisco");
    assert.equal(user.settings.billing.taxId, "US123456789");

    // Update billing details
    user.settings.billing.address = "200 Mission St";
    user.settings.billing.city = "San Jose";
    user.markModified("settings.billing");
    await user.save();

    const fetched = await User.findById(user._id);
    assert.equal(fetched.settings.billing.address, "200 Mission St");
    assert.equal(fetched.settings.billing.city, "San Jose");
});

test("User Schema: legacy paymentMethods removed cleanly from settings", async () => {
    const user = await User.create({
        userId: "pm_test_" + Date.now(),
        email: `pm_${Date.now()}@test-billing-sessions.com`,
        password: "hashedpassword123",
        role: "user",
        profile: { firstName: "Payment", lastName: "Tester" },
    });

    const fetched = await User.findById(user._id).lean();
    assert.equal(fetched.settings?.paymentMethods, undefined);
    assert.equal(fetched.oauth?.instagramId, undefined);
});

test("Active Sessions: Stable identity deduplication and expiration", async () => {
    const user = await User.create({
        userId: "sess_test_" + Date.now(),
        email: `sess_${Date.now()}@test-billing-sessions.com`,
        password: "hashedpassword123",
        role: "user",
        profile: { firstName: "Session", lastName: "Tester" },
        sessions: [],
    });

    const stableSessionId = "browser_sess_uuid_abc_123";
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    // Initial session created
    user.sessions.unshift({
        sessionId: stableSessionId,
        tokenHash: "hash1",
        ip: "192.168.1.1",
        userAgent: "Mozilla/5.0 Chrome/130",
        browser: "Google Chrome",
        os: "Windows",
        device: "Desktop",
        lastActive: new Date(Date.now() - 60000),
        expiresAt,
        isRevoked: false,
    });
    await user.save();

    assert.equal(user.sessions.length, 1);

    // Re-login from same browser session ID: must UPDATE existing session, NOT add duplicate
    const existingIndex = user.sessions.findIndex(
        (s) => !s.isRevoked && s.sessionId === stableSessionId
    );
    assert.notEqual(existingIndex, -1, "Existing session should be found");

    const newActiveDate = new Date();
    user.sessions[existingIndex].tokenHash = "hash2";
    user.sessions[existingIndex].lastActive = newActiveDate;
    user.sessions[existingIndex].expiresAt = expiresAt;
    user.markModified("sessions");
    await user.save();

    const fetched = await User.findById(user._id);
    assert.equal(fetched.sessions.length, 1, "Session count must remain 1 (no duplicate)");
    assert.equal(fetched.sessions[0].tokenHash, "hash2");
    assert.ok(fetched.sessions[0].expiresAt, "Session must have an expiration date");
});

test("Active Sessions: Revocation invalidates session and prevents requests", async () => {
    const user = await User.create({
        userId: "rev_test_" + Date.now(),
        email: `rev_${Date.now()}@test-billing-sessions.com`,
        password: "hashedpassword123",
        role: "user",
        profile: { firstName: "Revoke", lastName: "Tester" },
        sessions: [
            {
                sessionId: "session_to_keep",
                tokenHash: "keep_hash",
                browser: "Chrome",
                os: "Windows",
                device: "Desktop",
                isRevoked: false,
            },
            {
                sessionId: "session_to_revoke",
                tokenHash: "revoke_hash",
                browser: "Firefox",
                os: "macOS",
                device: "Desktop",
                isRevoked: false,
            },
        ],
    });

    assert.equal(user.sessions.length, 2);

    // Revoke the second session
    user.sessions = user.sessions.filter((s) => s.sessionId !== "session_to_revoke");
    user.markModified("sessions");
    await user.save();

    const fetched = await User.findById(user._id);
    assert.equal(fetched.sessions.length, 1);
    assert.equal(fetched.sessions[0].sessionId, "session_to_keep");

    // A token encoded with revoked sessionId will not find the session in user.sessions
    const token = generateToken(user, "session_to_revoke");
    assert.ok(token);

    const revokedSessionFound = fetched.sessions.find((s) => s.sessionId === "session_to_revoke");
    assert.equal(revokedSessionFound, undefined, "Revoked session must not be present in active sessions");
});
