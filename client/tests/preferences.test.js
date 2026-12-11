import test from "node:test";
import assert from "node:assert/strict";
import {
    COMPREHENSIVE_LANGUAGES,
    COMPREHENSIVE_CURRENCIES,
    COMPREHENSIVE_TIMEZONES,
} from "../src/utils/preferenceDatasets.js";
import { formatMoney, convertCurrency, getCurrencySymbol } from "../src/utils/currency.js";
import { formatTime, formatEventSchedule, formatDateTimeInTimezone } from "../src/utils/timezone.js";
import { t, setAppLanguage } from "../src/utils/i18n.js";

test("Preferences Datasets: Languages, currencies, and timezones are comprehensive", () => {
    // 1. Languages should have 40+ supported languages with native labels
    assert.ok(COMPREHENSIVE_LANGUAGES.length >= 40, `Expected at least 40 languages, got ${COMPREHENSIVE_LANGUAGES.length}`);
    const english = COMPREHENSIVE_LANGUAGES.find((l) => l.value === "en");
    assert.ok(english);
    assert.equal(english.label, "English");

    const hindi = COMPREHENSIVE_LANGUAGES.find((l) => l.value === "hi");
    assert.ok(hindi);
    assert.equal(hindi.nativeName, "हिन्दी");

    // 2. Currencies should have 100+ standard ISO currencies
    assert.ok(COMPREHENSIVE_CURRENCIES.length >= 100, `Expected at least 100 currencies, got ${COMPREHENSIVE_CURRENCIES.length}`);
    const usd = COMPREHENSIVE_CURRENCIES.find((c) => c.value === "USD");
    assert.ok(usd);
    assert.equal(usd.symbol, "$");

    const inr = COMPREHENSIVE_CURRENCIES.find((c) => c.value === "INR");
    assert.ok(inr);
    assert.equal(inr.symbol, "₹");

    // 3. Timezones should have 300+ standard IANA timezones
    assert.ok(COMPREHENSIVE_TIMEZONES.length >= 300, `Expected at least 300 timezones, got ${COMPREHENSIVE_TIMEZONES.length}`);
    const kolkata = COMPREHENSIVE_TIMEZONES.find((t) => t.value === "Asia/Kolkata");
    assert.ok(kolkata);
    const newYork = COMPREHENSIVE_TIMEZONES.find((t) => t.value === "America/New_York");
    assert.ok(newYork);
});

test("Currency Utils: Formats amounts and converts correctly across currencies", () => {
    // Format INR
    const formattedInr = formatMoney({ amount: 1500, fromCurrency: "INR", toCurrency: "INR", locale: "en" });
    assert.ok(formattedInr.includes("1,500") || formattedInr.includes("1500"));

    // Convert using fallback rates (USD to INR)
    const converted = convertCurrency(100, "USD", "INR");
    assert.ok(converted > 1000, `Expected converted INR to be > 1000, got ${converted}`);

    // Currency symbol resolution
    assert.equal(getCurrencySymbol("USD"), "$");
    assert.equal(getCurrencySymbol("EUR"), "€");
});

test("Timezone Utils: Converts canonical UTC to viewer timezone and formats schedules", () => {
    // 2026-12-25 12:30:00 UTC corresponds to 18:00 IST (UTC+5:30) and 07:30 EST (UTC-5)
    const utcIso = "2026-12-25T12:30:00.000Z";

    const formattedIst = formatTime(utcIso, "Asia/Kolkata", "en");
    assert.ok(formattedIst.includes("6:00") || formattedIst.includes("18:00"), `Expected 6:00 PM, got ${formattedIst}`);

    const formattedEst = formatTime(utcIso, "America/New_York", "en");
    assert.ok(formattedEst.includes("7:30"), `Expected 7:30 AM, got ${formattedEst}`);

    // Event schedule formatting
    const mockEvent = {
        startsAt: "2026-12-25T12:30:00.000Z",
        timezone: "Asia/Kolkata",
    };
    const scheduleInIst = formatEventSchedule(mockEvent, "Asia/Kolkata", "en");
    assert.ok(scheduleInIst.dateStr);
    assert.ok(scheduleInIst.timeStr);
});

test("i18n: Resolves localized translation keys with fallbacks", () => {
    setAppLanguage("en");
    assert.equal(t("button.save"), "Save");
    assert.equal(t("button.cancel"), "Cancel");
    assert.equal(t("nav.events"), "Browse Events");

    // Verify nav.signOut translation resolves to actual text, not raw key
    assert.equal(t("nav.signOut"), "Sign Out");
    assert.equal(t("nav.logout"), "Logout");

    setAppLanguage("es");
    assert.equal(t("nav.signOut"), "Cerrar Sesión");

    setAppLanguage("fr");
    assert.equal(t("nav.signOut"), "Déconnexion");

    setAppLanguage("de");
    assert.equal(t("nav.signOut"), "Abmelden");

    setAppLanguage("hi");
    assert.equal(t("nav.signOut"), "साइन आउट");

    // Reset back to English
    setAppLanguage("en");

    // Missing key with positional fallback
    assert.equal(t("non.existent.key", "My Fallback"), "My Fallback");

    // Missing key with options object { defaultValue }
    assert.equal(t("non.existent.key", { defaultValue: "My Default" }), "My Default");

    // Missing key with JavaScript || fallback operator
    assert.equal(t("non.existent.key") || "My Fallback", "My Fallback");

    // Missing key with no fallback must NEVER return raw key string
    assert.equal(t("non.existent.key"), "");

    // events.free: returns genuine localized translations across all supported languages
    assert.equal(t("events.free", "en"), "Free");
    assert.equal(t("events.free", "hi"), "मुफ्त");
    assert.equal(t("events.free", "es"), "Gratis");
    assert.equal(t("events.free", "fr"), "Gratuit");
    assert.equal(t("events.free", "de"), "Kostenlos");
    assert.equal(t("events.free") || "Free", "Free");
    assert.equal(t("events.free", { defaultValue: "Free" }), "Free");

    // Fallback to English when key is missing in selected language
    assert.equal(t("nav.organizerDashboard", "ja"), "Organizer Dashboard");

    // Common aliases
    assert.equal(t("common.save"), "Save");
    assert.equal(t("bookings.cancel"), "Cancel Booking");
    assert.equal(t("profile.edit"), "Edit Profile");
});

test("Preferences: Live Preview dynamically formats language, currency, and timezone", () => {
    // 1. Language live preview: translation in target locale
    const hiTitle = t("guest.popupTitle", "hi");
    assert.ok(hiTitle);
    assert.notEqual(hiTitle, "guest.popupTitle");

    const esTitle = t("guest.popupTitle", "es");
    assert.ok(esTitle);
    assert.notEqual(esTitle, "guest.popupTitle");

    // 2. Currency live preview: format money in target currency and locale
    const formattedJpy = formatMoney({ amount: 1500, fromCurrency: "JPY", toCurrency: "JPY", locale: "ja" });
    assert.ok(formattedJpy.includes("1,500") || formattedJpy.includes("1500") || formattedJpy.includes("￥"));

    const formattedEur = formatMoney({ amount: 99.5, fromCurrency: "EUR", toCurrency: "EUR", locale: "de" });
    assert.ok(formattedEur.includes("99,50") || formattedEur.includes("99.50") || formattedEur.includes("€"));

    // 3. Timezone live preview: format time in target timezone and locale
    const now = new Date("2026-10-15T10:00:00.000Z");
    const formattedTz = formatDateTimeInTimezone(now, "America/New_York", { hour: "numeric", minute: "2-digit" }, "en-US");
    assert.ok(formattedTz.includes("6:00"));
});

