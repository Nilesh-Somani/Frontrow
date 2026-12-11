import test from "node:test";
import assert from "node:assert/strict";
import {
    validateUsername,
    normalizeUsername,
    RESERVED_USERNAMES,
    MIN_USERNAME_LENGTH,
    MAX_USERNAME_LENGTH,
} from "../src/utils/usernameValidation.js";

test("Client Username: Validation length & boundary rules", () => {
    // Empty & non-string
    assert.equal(validateUsername("").isValid, false);
    assert.equal(validateUsername(null).isValid, false);
    assert.equal(validateUsername(undefined).isValid, false);

    // Minimum length (< 3)
    assert.equal(validateUsername("a").isValid, false);
    assert.equal(validateUsername("ab").isValid, false);
    assert.match(validateUsername("ab").error, /at least 3 characters/);

    // Maximum length (> 30)
    const tooLong = "u".repeat(31);
    assert.equal(validateUsername(tooLong).isValid, false);
    assert.match(validateUsername(tooLong).error, /cannot exceed 30 characters/);

    // Boundary separators
    assert.equal(validateUsername("-john").isValid, false);
    assert.equal(validateUsername("john-").isValid, false);
    assert.equal(validateUsername("_john").isValid, false);
    assert.equal(validateUsername("john_").isValid, false);

    // Consecutive separators
    assert.equal(validateUsername("john--doe").isValid, false);
    assert.equal(validateUsername("john__doe").isValid, false);
    assert.equal(validateUsername("john-_doe").isValid, false);
    assert.equal(validateUsername("john_-doe").isValid, false);

    // Prohibited characters & spaces
    assert.equal(validateUsername("john doe").isValid, false);
    assert.equal(validateUsername("john@doe").isValid, false);
    assert.equal(validateUsername("john.doe").isValid, false);
    assert.equal(validateUsername("john$doe").isValid, false);

    // Unicode homoglyphs / non-ASCII
    assert.equal(validateUsername("аdmin").isValid, false);

    // Valid usernames
    assert.equal(validateUsername("dev").isValid, true);
    assert.equal(validateUsername("alice_99").isValid, true);
    assert.equal(validateUsername("bob-organizer").isValid, true);
    assert.equal(validateUsername("u".repeat(30)).isValid, true);
});

test("Client Username: Canonical normalization & reserved words", () => {
    // Normalization
    assert.equal(normalizeUsername("  Alex_99  "), "alex_99");
    const res = validateUsername("  Super_User  ");
    assert.equal(res.isValid, true);
    assert.equal(res.normalized, "super_user");

    // Reserved application routes & roles
    const testReserved = [
        "admin",
        "api",
        "auth",
        "events",
        "booking",
        "mybookings",
        "settings",
        "profile",
        "headadmin",
        "null",
        "undefined",
        "support",
        "about",
    ];

    for (const word of testReserved) {
        const val = validateUsername(word);
        assert.equal(val.isValid, false, `Reserved username "${word}" must be rejected`);
        assert.equal(val.isReserved, true);
        assert.match(val.error, /reserved/i);
    }
});
