import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
    formatMoney,
    formatNumber,
    formatCurrencyPreview,
    setActiveNumberFormat,
    DEFAULT_NUMBER_FORMAT,
} from "../src/utils/currency.js";
import {
    COMPREHENSIVE_NUMBER_FORMATS,
    DEFAULT_CURRENCY,
    detectGuestCurrency,
    detectGuestPreferences,
} from "../src/utils/preferenceDatasets.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const clientSrc = path.resolve(__dirname, "../src");

test("Currency & Number Formatting: defaults INR + 1,000.00 and honors user numberFormat selection", () => {
    assert.equal(DEFAULT_CURRENCY, "INR");
    assert.equal(DEFAULT_NUMBER_FORMAT, "1,000.00");
    assert.equal(detectGuestCurrency(), "INR");
    assert.equal(detectGuestPreferences().currency, "INR");
    assert.equal(detectGuestPreferences().numberFormat, "1,000.00");
    assert.ok(COMPREHENSIVE_NUMBER_FORMATS.length >= 4);

    // Even when locale/language is German ("de"), numberFormat default "1,000.00" prevents forced 1.000,00 formatting
    setActiveNumberFormat("1,000.00");
    const defaultEur = formatMoney({ amount: 1234.5, fromCurrency: "EUR", toCurrency: "EUR", locale: "de" });
    assert.ok(defaultEur.includes("1,234.50"), `Expected 1,234.50 in default format, got ${defaultEur}`);

    assert.equal(
        formatNumber(123456.78, "1,00,000.00", { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
        "1,23,456.78"
    );
    assert.equal(
        formatNumber(123456.78, "1.000,00", { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
        "123.456,78"
    );
    assert.equal(
        formatNumber(123456.78, "1 000,00", { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
        "123 456,78"
    );

    const previewInr = formatCurrencyPreview("INR", "en", "1,000.00");
    assert.ok(previewInr.includes("1,000.00"), `Expected 1,000.00 in preview, got ${previewInr}`);
});

test("User Settings UI Sections contain required enhancements", () => {
    const profileSection = fs.readFileSync(path.join(clientSrc, "sections/UserSettings/ProfileSection.jsx"), "utf8");
    assert.ok(profileSection.includes("Avatar Version History"), "ProfileSection should display avatar version history");
    assert.ok(profileSection.includes("Date of Birth"), "ProfileSection should include Date of Birth field");

    const profilePage = fs.readFileSync(path.join(clientSrc, "pages/Profile.jsx"), "utf8");
    assert.ok(profilePage.includes("Avatar Version History"), "Profile page should display avatar version history");
    assert.ok(profilePage.includes("Date of Birth"), "Profile page should include Date of Birth field");

    const accountSection = fs.readFileSync(path.join(clientSrc, "sections/UserSettings/AccountSection.jsx"), "utf8");
    assert.ok(accountSection.includes("Date Format"), "AccountSection should include Date Format selector");
    assert.ok(accountSection.includes("Number Format"), "AccountSection should include Number Format selector");

    const notificationSection = fs.readFileSync(path.join(clientSrc, "sections/UserSettings/NotificationSection.jsx"), "utf8");
    assert.ok(notificationSection.includes("Browser / Web Push Notifications"), "NotificationSection should include Web Push toggle");
    assert.ok(notificationSection.includes("requestPermission"), "NotificationSection should request Notification permission");

    const billingSection = fs.readFileSync(path.join(clientSrc, "sections/UserSettings/BillingSection.jsx"), "utf8");
    const userSlice = fs.readFileSync(path.join(clientSrc, "store/user/userSlice.js"), "utf8");
    const buildUserForm = fs.readFileSync(path.join(clientSrc, "utils/buildUserForm.js"), "utf8");

    assert.ok(billingSection.includes("Billing Information"), "BillingSection should retain Billing Information form");
    assert.ok(billingSection.includes("Saved Addresses"), "BillingSection should retain Saved Addresses section");
    assert.ok(billingSection.includes("validatePostalCodeClient"), "BillingSection should verify ZIP/postal codes");
    assert.ok(!billingSection.includes("Saved Payment Methods"), "BillingSection must remove Saved Payment Methods UI");
    assert.ok(!billingSection.includes("Reveal Card / Account"), "BillingSection must remove reveal card modal");
    assert.ok(!billingSection.includes("isValidLuhnClient"), "BillingSection must remove Luhn card validator");
    assert.ok(!userSlice.includes("fetchPaymentMethods"), "userSlice must remove saved paymentMethods thunks");
    assert.ok(userSlice.includes("updateBilling") && userSlice.includes("fetchSavedAddresses"), "userSlice must retain billing and saved addresses thunks");
    assert.ok(!buildUserForm.includes("paymentMethods"), "buildUserForm must not map paymentMethods");
});
