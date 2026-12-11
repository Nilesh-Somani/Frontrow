import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import User from "../src/models/User.js";
import connectDB from "../src/config/db.js";
import {
    validateUsername,
    normalizeUsername,
    RESERVED_USERNAMES,
} from "../src/utils/usernameValidation.js";
import {
    checkRateLimit,
    prototypePollutionGuard,
    resourceBoundGuard,
    abusiveScanningDetector,
} from "../src/middleware/securityGateway.middleware.js";
import { checkAvailability, register } from "../src/controllers/auth.controller.js";

test.before(async () => {
    await connectDB();
});

test.after(async () => {
    await User.deleteMany({ email: /@test-sec-gateway\.com$/ });
    await mongoose.connection.close();
});

/* ---------------- 1. CANONICAL USERNAME VALIDATION ---------------- */
test("Username: Canonical validation length & character rules", () => {
    // Empty & non-string
    assert.equal(validateUsername("").isValid, false);
    assert.equal(validateUsername(null).isValid, false);
    assert.equal(validateUsername(undefined).isValid, false);

    // Too short (< 3)
    assert.equal(validateUsername("ab").isValid, false);
    assert.match(validateUsername("ab").error, /at least 3 characters/);

    // Too long (> 30)
    const longUsername = "a".repeat(31);
    assert.equal(validateUsername(longUsername).isValid, false);
    assert.match(validateUsername(longUsername).error, /cannot exceed 30 characters/);

    // Boundary separators
    assert.equal(validateUsername("-alice").isValid, false);
    assert.equal(validateUsername("alice-").isValid, false);
    assert.equal(validateUsername("_bob").isValid, false);
    assert.equal(validateUsername("bob_").isValid, false);

    // Consecutive separators
    assert.equal(validateUsername("john--doe").isValid, false);
    assert.equal(validateUsername("john__doe").isValid, false);
    assert.equal(validateUsername("john-_doe").isValid, false);
    assert.equal(validateUsername("john_-doe").isValid, false);

    // Prohibited characters & spaces
    assert.equal(validateUsername("john doe").isValid, false);
    assert.equal(validateUsername("john@doe").isValid, false);
    assert.equal(validateUsername("john.doe").isValid, false);
    assert.equal(validateUsername("john!doe").isValid, false);

    // Non-ASCII / homoglyph injection
    assert.equal(validateUsername("аdmin").isValid, false); // Cyrillic 'а'

    // Valid usernames
    assert.equal(validateUsername("alice").isValid, true);
    assert.equal(validateUsername("bob_123").isValid, true);
    assert.equal(validateUsername("carol-event-99").isValid, true);
    assert.equal(validateUsername("dev").isValid, true); // exactly 3 chars
    assert.equal(validateUsername("a".repeat(30)).isValid, true); // exactly 30 chars
});

test("Username: Case-insensitive normalization & reserved words", () => {
    // Normalization
    assert.equal(normalizeUsername("  John_Doe  "), "john_doe");
    const res = validateUsername("  User_123  ");
    assert.equal(res.isValid, true);
    assert.equal(res.normalized, "user_123");

    // Reserved routes & system identifiers
    assert.equal(validateUsername("admin").isValid, false);
    assert.equal(validateUsername("ADMIN").isValid, false);
    assert.equal(validateUsername("headadmin").isValid, false);
    assert.equal(validateUsername("api").isValid, false);
    assert.equal(validateUsername("auth").isValid, false);
    assert.equal(validateUsername("settings").isValid, false);
    assert.equal(validateUsername("profile").isValid, false);
    assert.equal(validateUsername("events").isValid, false);
    assert.equal(validateUsername("booking").isValid, false);
    assert.equal(validateUsername("null").isValid, false);
    assert.equal(validateUsername("undefined").isValid, false);
    assert.equal(validateUsername("support").isValid, false);

    // Reserved check flag
    assert.equal(validateUsername("admin").isReserved, true);
});

/* ---------------- 2. DATABASE UNIQUENESS & RACE SAFETY ---------------- */
test("Database: Normalized username uniqueness and race-condition safety", async () => {
    const uniqueSuffix = Date.now();
    const testUsername = `testuser_${uniqueSuffix}`;
    const testEmail = `test_${uniqueSuffix}@test-sec-gateway.com`;

    // 1. Initial registration
    const user1 = await User.create({
        userId: testUsername.toUpperCase(), // stored normalized
        email: testEmail.toUpperCase(),
        password: "hashed_dummy_password",
        role: "user",
        profile: { firstName: "Test", lastName: "One" },
    });

    assert.equal(user1.userId, testUsername.toLowerCase());
    assert.equal(user1.email, testEmail.toLowerCase());

    // 2. Duplicate registration attempt with different case
    let duplicateRejected = false;
    try {
        await User.create({
            userId: testUsername.toLowerCase(),
            email: `another_${uniqueSuffix}@test-sec-gateway.com`,
            password: "hashed_dummy_password",
            role: "user",
            profile: { firstName: "Test", lastName: "Two" },
        });
    } catch (err) {
        duplicateRejected = true;
        assert.equal(err.code, 11000, "Should trigger MongoDB duplicate key error 11000");
    }

    assert.equal(duplicateRejected, true, "Case-insensitive duplicate username must be rejected by DB");
});

/* ---------------- 3. USERNAME AVAILABILITY CONTROLLER ---------------- */
test("Availability API: Fast lightweight check with validation", async () => {
    let responseData = null;
    let responseStatus = null;

    const mockRes = {
        status: (code) => {
            responseStatus = code;
            return {
                json: (payload) => {
                    responseData = payload;
                    return payload;
                },
            };
        },
    };

    // 1. Invalid username (too short)
    await checkAvailability({ query: { field: "userId", value: "ab" } }, mockRes, () => {});
    assert.equal(responseData.data.valid, false);
    assert.equal(responseData.data.available, false);
    assert.match(responseData.data.reason, /at least 3 characters/);

    // 2. Reserved username
    await checkAvailability({ query: { field: "userId", value: "admin" } }, mockRes, () => {});
    assert.equal(responseData.data.valid, false);
    assert.equal(responseData.data.available, false);
    assert.match(responseData.data.reason, /reserved/);

    // 3. Brand new available username
    const brandNewUser = `avail_${Date.now()}`;
    await checkAvailability({ query: { field: "userId", value: brandNewUser } }, mockRes, () => {});
    assert.equal(responseData.data.valid, true);
    assert.equal(responseData.data.available, true);
    assert.equal(responseData.data.normalized, brandNewUser);

    // 4. Existing username
    const knownTakenUser = await User.create({
        userId: `known_taken_${Date.now()}`,
        email: `known_taken_${Date.now()}@test-sec-gateway.com`,
        password: "hashed_dummy_password",
        role: "user",
        profile: { firstName: "Known", lastName: "Taken" },
    });
    await checkAvailability({ query: { field: "userId", value: knownTakenUser.userId } }, mockRes, () => {});
    assert.equal(responseData.data.valid, true);
    assert.equal(responseData.data.available, false);
    assert.match(responseData.data.reason, /already taken/);
});

/* ---------------- 4. DISTRIBUTED RATE LIMITING & TEMPORARY BLOCKING ---------------- */
test("Security Gateway: Rate limiting and temporary blocking with Retry-After", async () => {
    const testKey = `test_rl_${Date.now()}`;
    const windowSeconds = 2;
    const maxLimit = 3;
    const blockSeconds = 2;

    // Hits 1 to 3: should succeed
    const r1 = await checkRateLimit({ key: testKey, windowSeconds, maxLimit, blockSeconds });
    assert.equal(r1.isBlocked, false);
    assert.equal(r1.remaining, 2);

    const r2 = await checkRateLimit({ key: testKey, windowSeconds, maxLimit, blockSeconds });
    assert.equal(r2.isBlocked, false);
    assert.equal(r2.remaining, 1);

    const r3 = await checkRateLimit({ key: testKey, windowSeconds, maxLimit, blockSeconds });
    assert.equal(r3.isBlocked, false);
    assert.equal(r3.remaining, 0);

    // Hit 4: exceeds limit, triggers temporary block
    const r4 = await checkRateLimit({ key: testKey, windowSeconds, maxLimit, blockSeconds });
    assert.equal(r4.isBlocked, true);
    assert.ok(r4.retryAfter > 0, "Should include retryAfter seconds");

    // Hit 5 while blocked: stays blocked
    const r5 = await checkRateLimit({ key: testKey, windowSeconds, maxLimit, blockSeconds });
    assert.equal(r5.isBlocked, true);
    assert.ok(r5.retryAfter > 0);
});

/* ---------------- 5. RESOURCE BOUND & PROTOTYPE POLLUTION GUARDS ---------------- */
test("Security Gateway: Prototype pollution and resource bounds guards", () => {
    // 1. Prototype pollution rejected
    let pollutionError = null;
    const maliciousReq = {
        body: JSON.parse('{"regularKey": "value", "__proto__": {"admin": true}}'),
        query: {},
        params: {},
    };
    prototypePollutionGuard(maliciousReq, {}, (err) => {
        pollutionError = err;
    });
    assert.ok(pollutionError, "Should reject prototype pollution in body");
    assert.equal(pollutionError.statusCode, 400);

    // 2. Safe body allowed
    let safePassed = false;
    const safeReq = {
        body: { username: "good_user", details: { age: 25 } },
        query: {},
        params: {},
    };
    prototypePollutionGuard(safeReq, {}, () => {
        safePassed = true;
    });
    assert.equal(safePassed, true);

    // 3. Resource bound: clamp pagination
    const paginationReq = {
        query: { page: "-5", limit: "9999" },
    };
    resourceBoundGuard(paginationReq, {}, () => {});
    assert.equal(paginationReq.query.page, "1");
    assert.equal(paginationReq.query.limit, "100", "Limit should be clamped to 100 max");
});

test("Security Gateway: Abusive scanning detector vs normal validation", async () => {
    let probeError = null;
    const probeReq = {
        originalUrl: "/events?path=../../etc/passwd",
        ip: "192.168.1.50",
    };
    await abusiveScanningDetector(probeReq, {}, (err) => {
        probeError = err;
    });
    assert.ok(probeError, "Abusive path traversal probe must be flagged");

    let normalPassed = false;
    const normalReq = {
        originalUrl: "/api/events?category=music&page=1",
        ip: "192.168.1.50",
    };
    await abusiveScanningDetector(normalReq, {}, () => {
        normalPassed = true;
    });
    assert.equal(normalPassed, true, "Normal requests must pass uninterrupted");
});
