import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import app from "../src/app.js";
import User from "../src/models/User.js";
import connectDB from "../src/config/db.js";
import generateToken from "../src/utils/generateToken.js";

const JWT_SECRET = process.env.JWT_SECRET || "test_jwt_secret_key_12345";
process.env.JWT_SECRET = JWT_SECRET;

let server;
let baseUrl;
let authToken;
let testUser;

test.before(async () => {
    await connectDB();
    await User.deleteMany({ email: /@test-settings-pref\.com$/ });

    const passwordHash = await bcrypt.hash("Password0!", 10);
    testUser = await User.create({
        userId: `pref_tester_${Date.now()}`,
        email: `user_${Date.now()}@test-settings-pref.com`,
        password: passwordHash,
        role: "user",
        profile: { firstName: "Settings", lastName: "Tester" },
        security: { passwordHistory: [] },
    });

    authToken = generateToken(testUser, "sess_settings_1");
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
    await User.deleteMany({ email: /@test-settings-pref\.com$/ });
    await mongoose.connection.close();
});

async function apiJson(method, path, body = undefined, token = authToken) {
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

test("Preferences defaults INR + 1,000.00 and supports all valid number formats & web push settings", async () => {
    const me = await apiJson("GET", "/api/users/me");
    assert.equal(me.status, 200);
    const prefs = me.data.data.settings.preferences;
    assert.equal(prefs.currency, "INR");
    assert.equal(prefs.numberFormat, "1,000.00");

    const updated = await apiJson("PUT", "/api/users/settings", {
        preferences: {
            language: "en",
            currency: "INR",
            numberFormat: "1,00,000.00",
            dateFormat: "DD/MM/YYYY",
        },
        notifications: {
            overall: true,
            push: {
                bookingConfirmation: true,
                eventUpdates: true,
                reminders: false,
                permission: "granted",
            },
        },
    });
    assert.equal(updated.status, 200);
    assert.equal(updated.data.data.settings.preferences.numberFormat, "1,00,000.00");
    assert.equal(updated.data.data.settings.preferences.dateFormat, "DD/MM/YYYY");
    assert.equal(updated.data.data.settings.notifications.push.bookingConfirmation, true);
    assert.equal(updated.data.data.settings.notifications.push.permission, "granted");

    const invalid = await apiJson("PUT", "/api/users/settings", {
        preferences: { numberFormat: "INVALID_FMT" },
    });
    assert.equal(invalid.status, 400);
});

test("Profile supports Date of Birth, avatar version history, reuse, removal, and duplicate hash deduplication", async () => {
    const futureRes = await apiJson("PUT", "/api/users/profile", {
        firstName: "Settings",
        lastName: "Tester",
        dateOfBirth: "2099-01-01",
    });
    assert.equal(futureRes.status, 400);

    const dobRes = await apiJson("PUT", "/api/users/profile", {
        firstName: "Settings",
        lastName: "Tester",
        dateOfBirth: "1998-06-15",
        avatar: "/uploads/avatar-one.png",
        avatarMeta: { publicId: "avatar-one.png", hash: "hash-avatar-1" },
    });
    assert.equal(dobRes.status, 200);
    assert.ok(String(dobRes.data.data.profile.dateOfBirth).startsWith("1998-06-15"));
    assert.equal(dobRes.data.data.profile.avatarHistory.length, 1);

    // Add second avatar
    const secondRes = await apiJson("PUT", "/api/users/profile", {
        firstName: "Settings",
        lastName: "Tester",
        avatar: "/uploads/avatar-two.png",
        avatarMeta: { publicId: "avatar-two.png", hash: "hash-avatar-2" },
    });
    assert.equal(secondRes.status, 200);
    assert.equal(secondRes.data.data.profile.avatarHistory.length, 2);

    // Submitting duplicate hash should promote existing version instead of creating 3rd entry
    const dupRes = await apiJson("PUT", "/api/users/profile", {
        firstName: "Settings",
        lastName: "Tester",
        avatar: "/uploads/avatar-one.png",
        avatarMeta: { publicId: "avatar-one.png", hash: "hash-avatar-1" },
    });
    assert.equal(dupRes.status, 200);
    assert.equal(dupRes.data.data.profile.avatarHistory.length, 2);

    // Upload endpoint duplicate SHA-256 detection for avatars folder
    const tinyPng = Buffer.from(
        "89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082",
        "hex"
    );
    const form1 = new FormData();
    form1.append("image", new Blob([tinyPng], { type: "image/png" }), "tiny.png");
    const up1 = await fetch(`${baseUrl}/api/upload/image?folder=avatars`, {
        method: "POST",
        headers: { Authorization: `Bearer ${authToken}` },
        body: form1,
    });
    const up1Json = await up1.json();
    assert.equal(up1.status, 201);
    assert.ok(up1Json.data.hash);

    // Save uploaded avatar with its hash
    const saveUp = await apiJson("PUT", "/api/users/profile", {
        firstName: "Settings",
        lastName: "Tester",
        avatar: up1Json.data.url,
        avatarMeta: { publicId: up1Json.data.publicId, hash: up1Json.data.hash },
    });
    assert.equal(saveUp.status, 200);

    // Re-upload identical buffer to avatars folder -> server returns duplicate: true with reused URL
    const form2 = new FormData();
    form2.append("image", new Blob([tinyPng], { type: "image/png" }), "tiny-copy.png");
    const up2 = await fetch(`${baseUrl}/api/upload/image?folder=avatars`, {
        method: "POST",
        headers: { Authorization: `Bearer ${authToken}` },
        body: form2,
    });
    const up2Json = await up2.json();
    assert.equal(up2.status, 200);
    assert.equal(up2Json.data.duplicate, true);
    assert.equal(up2Json.data.url, up1Json.data.url);

    // Restore older version and then delete a version
    const history = saveUp.data.data.profile.avatarHistory;
    const olderVersion = history.find((v) => v.hash === "hash-avatar-2");
    const restoreRes = await apiJson("PUT", `/api/users/profile/avatar/${olderVersion._id}`);
    assert.equal(restoreRes.status, 200);
    assert.equal(restoreRes.data.data.profile.avatar, "/uploads/avatar-two.png");

    const delRes = await apiJson("DELETE", `/api/users/profile/avatar/${olderVersion._id}`);
    assert.equal(delRes.status, 200);
    assert.equal(delRes.data.data.profile.avatar, "");
});

test("Billing supports postal/ZIP verification and saved payment-methods/reveal endpoints are removed", async () => {
    const badZip = await apiJson("PUT", "/api/users/billing", {
        country: "India",
        zip: "123",
    });
    assert.equal(badZip.status, 400);

    const goodZip = await apiJson("PUT", "/api/users/billing", {
        address: "10 MG Road",
        city: "Mumbai",
        state: "MH",
        country: "India",
        zip: "400001",
        taxId: "27AABCU9603R1ZM",
    });
    assert.equal(goodZip.status, 200);
    assert.equal(goodZip.data.data.billing.taxId, "27AABCU9603R1ZM");

    const badAddrZip = await apiJson("POST", "/api/users/addresses", {
        label: "Office",
        street: "12 Park St",
        city: "Mumbai",
        state: "MH",
        country: "India",
        zipCode: "BAD",
    });
    assert.equal(badAddrZip.status, 400);

    const removedGetMethods = await apiJson("GET", "/api/users/billing/payment-methods");
    assert.equal(removedGetMethods.status, 404);

    const removedAddMethod = await apiJson("POST", "/api/users/billing/payment-methods", {
        provider: "card",
    });
    assert.equal(removedAddMethod.status, 404);

    const removedReveal = await apiJson("POST", "/api/users/billing/reveal", {
        password: "Password0!",
    });
    assert.equal(removedReveal.status, 404);
});

test("updatePassword blocks reusing any of the last 3 previous passwords", async () => {
    // 3 successful transitions: Password0! -> Password1! -> Password2! -> Password3!
    const r1 = await apiJson("PUT", "/api/users/password", {
        currentPassword: "Password0!",
        newPassword: "Password1!",
    });
    assert.equal(r1.status, 200);

    const r2 = await apiJson("PUT", "/api/users/password", {
        currentPassword: "Password1!",
        newPassword: "Password2!",
    });
    assert.equal(r2.status, 200);

    const r3 = await apiJson("PUT", "/api/users/password", {
        currentPassword: "Password2!",
        newPassword: "Password3!",
    });
    assert.equal(r3.status, 200);

    // Reusing any of the last 3 previous passwords (Password0!, Password1!, Password2!) must be rejected
    const reuseOldest = await apiJson("PUT", "/api/users/password", {
        currentPassword: "Password3!",
        newPassword: "Password0!",
    });
    assert.equal(reuseOldest.status, 400);
    assert.match(reuseOldest.data.message, /last 3 passwords/i);

    const reuseRecent = await apiJson("PUT", "/api/users/password", {
        currentPassword: "Password3!",
        newPassword: "Password2!",
    });
    assert.equal(reuseRecent.status, 400);
    assert.match(reuseRecent.data.message, /last 3 passwords/i);
});
