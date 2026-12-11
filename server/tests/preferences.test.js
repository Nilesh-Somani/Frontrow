import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import User from "../src/models/User.js";
import connectDB from "../src/config/db.js";
import { validatePreferences } from "../src/utils/preferenceValidation.js";
import { getExchangeRates, convertAmount } from "../src/services/currency.service.js";
import { computeCanonicalEventTimestamps } from "../src/utils/eventLifecycle.js";

test.before(async () => {
    await connectDB();
});

test.after(async () => {
    await User.deleteMany({ email: /@test-preferences\.com$/ });
    await mongoose.connection.close();
});

test("Preferences: validatePreferences validates language, currency, and timezone strictly", () => {
    // Valid preferences
    const valid = validatePreferences({
        language: "en",
        currency: "USD",
        timezone: "America/New_York",
    });
    assert.equal(valid.isValid, true);
    assert.equal(valid.errors.length, 0);

    // Partial valid
    const partial = validatePreferences({ currency: "EUR" });
    assert.equal(partial.isValid, true);

    // Invalid language
    const invalidLang = validatePreferences({ language: "not_a_valid_language_code_12345" });
    assert.equal(invalidLang.isValid, false);
    assert.ok(invalidLang.errors.length > 0);

    // Invalid currency
    const invalidCurr = validatePreferences({ currency: "INVALID" });
    assert.equal(invalidCurr.isValid, false);
    assert.ok(invalidCurr.errors.length > 0);

    // Invalid timezone
    const invalidTz = validatePreferences({ timezone: "Mars/Olympus_Mons" });
    assert.equal(invalidTz.isValid, false);
    assert.ok(invalidTz.errors.length > 0);

    // Valid themes
    assert.equal(validatePreferences({ theme: "light" }).isValid, true);
    assert.equal(validatePreferences({ theme: "dark" }).isValid, true);
    assert.equal(validatePreferences({ theme: "system" }).isValid, true);

    // Invalid theme
    const invalidTheme = validatePreferences({ theme: "neon-pink" });
    assert.equal(invalidTheme.isValid, false);
    assert.ok(invalidTheme.errors.length > 0);
});

test("Preferences: Currency service provides live/fallback exchange rates and accurate conversion", async () => {
    const ratesData = await getExchangeRates();
    assert.ok(ratesData);
    assert.ok(ratesData.rates);
    assert.equal(ratesData.base, "USD");
    assert.ok(ratesData.rates.EUR > 0);
    assert.ok(ratesData.rates.INR > 0);

    // Identity conversion
    assert.equal(convertAmount(100, "USD", "USD"), 100);

    // Cross-currency conversion
    const inrAmount = convertAmount(10, "USD", "INR");
    assert.ok(inrAmount > 10);
});

test("Preferences: Event canonical timestamps preserve intended event timezone schedule", () => {
    // Organizer in Asia/Kolkata creating an event at 2026-12-25 18:00 with 3 hour duration
    const { startsAt, endsAt } = computeCanonicalEventTimestamps(
        "2026-12-25",
        "18:00",
        "Asia/Kolkata",
        3
    );

    assert.ok(startsAt instanceof Date);
    assert.ok(endsAt instanceof Date);

    // Asia/Kolkata is UTC+5:30.
    // 2026-12-25 18:00 IST is 2026-12-25 12:30:00.000Z
    assert.equal(startsAt.toISOString(), "2026-12-25T12:30:00.000Z");
    assert.equal(endsAt.toISOString(), "2026-12-25T15:30:00.000Z");
});

test("Preferences: Database persistence, default values, and settings update flow", async () => {
    // 1. Create a user without explicit preferences -> verifies schema defaults
    const user = await User.create({
        userId: "pref_test_" + Date.now(),
        email: `pref_${Date.now()}@test-preferences.com`,
        password: "hashedpassword123",
        role: "user",
        profile: { firstName: "Pref", lastName: "Tester" },
    });

    assert.equal(user.settings?.preferences?.language, "en");
    assert.equal(user.settings?.preferences?.currency, "INR");
    assert.equal(user.settings?.preferences?.timezone, "Asia/Kolkata");
    assert.equal(user.settings?.preferences?.theme, "system");

    // 2. Update preferences via settings update
    user.settings.preferences = {
        language: "hi",
        currency: "EUR",
        timezone: "Europe/Paris",
        theme: "dark",
    };
    user.markModified("settings.preferences");
    await user.save();

    // 3. Re-fetch from database to verify persistence
    const reloaded = await User.findById(user._id);
    assert.equal(reloaded.settings.preferences.language, "hi");
    assert.equal(reloaded.settings.preferences.currency, "EUR");
    assert.equal(reloaded.settings.preferences.timezone, "Europe/Paris");
    assert.equal(reloaded.settings.preferences.theme, "dark");
});
