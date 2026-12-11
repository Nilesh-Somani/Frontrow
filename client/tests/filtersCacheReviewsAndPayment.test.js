import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
    CATEGORY_CACHE_TTL_MS,
    computeCategoriesDigest,
    readCategoryCache,
    writeCategoryCache,
    invalidateCategoryCache,
} from "../src/utils/categoryCache.js";
import { getCustomCategoryIconUrl } from "../src/utils/mediaUrl.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const clientSrc = path.resolve(__dirname, "../src");

test("Category Cache & Diff Check: stores 1-minute TTL cache in sessionStorage and detects unchanged payloads", () => {
    const storeMap = new Map();
    globalThis.window = {
        sessionStorage: {
            get length() {
                return storeMap.size;
            },
            key(idx) {
                return Array.from(storeMap.keys())[idx] ?? null;
            },
            getItem(k) {
                return storeMap.has(k) ? storeMap.get(k) : null;
            },
            setItem(k, v) {
                storeMap.set(k, String(v));
            },
            removeItem(k) {
                storeMap.delete(k);
            },
        },
        location: { protocol: "http:" },
    };

    try {
        assert.equal(CATEGORY_CACHE_TTL_MS, 60000);
        const sample = [
            { _id: "c1", name: "Robotics", slug: "robotics", icon: "/uploads/robotics.png", eventCount: 4 },
            { _id: "c2", name: "Music", slug: "music", icon: "", eventCount: 12 },
        ];

        const d1 = writeCategoryCache("eh_categories_cache_public_guest", sample);
        const cached = readCategoryCache("eh_categories_cache_public_guest");
        assert.ok(cached);
        assert.equal(cached.categories.length, 2);
        assert.equal(d1, computeCategoriesDigest(sample));

        const updatedSample = [
            { _id: "c1", name: "Robotics", slug: "robotics", icon: "/uploads/robotics.png", eventCount: 5 },
            { _id: "c2", name: "Music", slug: "music", icon: "", eventCount: 12 },
        ];
        assert.notEqual(d1, computeCategoriesDigest(updatedSample));

        invalidateCategoryCache();
        assert.equal(readCategoryCache("eh_categories_cache_public_guest"), null);
    } finally {
        delete globalThis.window;
    }
});

test("Custom Category Icon URL Resolver: handles uploaded image URLs vs fallback react-icons", () => {
    assert.equal(
        getCustomCategoryIconUrl({ name: "Robotics", icon: "https://cdn.example.com/bot.png" }),
        "https://cdn.example.com/bot.png"
    );
    assert.equal(
        getCustomCategoryIconUrl({ name: "Custom", icon: "/uploads/cat-icon.png" }),
        "http://localhost:5000/uploads/cat-icon.png"
    );
    assert.equal(getCustomCategoryIconUrl({ name: "Music", icon: "" }), null);
    assert.equal(getCustomCategoryIconUrl({ name: "Music", icon: "music-note" }), null);
});

test("UI Architecture Verification: Admin Website Settings, Gateway Checkout, Events Apply Filters, Reviews & Private Invites, and Custom Category Icons", () => {
    const bookingPage = fs.readFileSync(path.join(clientSrc, "pages/Booking.jsx"), "utf-8");
    const adminWebsiteSettings = fs.readFileSync(
        path.join(clientSrc, "pages/AdminWebsiteSettings.jsx"),
        "utf-8"
    );
    const userSettingsPage = fs.readFileSync(path.join(clientSrc, "pages/UserSettings.jsx"), "utf-8");
    const usePaymentHook = fs.readFileSync(path.join(clientSrc, "hooks/usePayment.js"), "utf-8");
    const eventsPage = fs.readFileSync(path.join(clientSrc, "pages/Events.jsx"), "utf-8");
    const eventDetailsPage = fs.readFileSync(path.join(clientSrc, "pages/EventDetails.jsx"), "utf-8");
    const categorySelector = fs.readFileSync(path.join(clientSrc, "components/events/CategorySelector.jsx"), "utf-8");
    const categoriesPage = fs.readFileSync(path.join(clientSrc, "pages/Categories.jsx"), "utf-8");
    const homePage = fs.readFileSync(path.join(clientSrc, "pages/Home.jsx"), "utf-8");

    // 1. Booking Payment Flow & Admin Website Settings (/admin/settings)
    assert.ok(bookingPage.includes("fetchPaymentConfig"));
    assert.ok(!bookingPage.includes("Test Mode") && !bookingPage.includes("Live Mode"));
    assert.ok(!bookingPage.includes("paymentMode") && !usePaymentHook.includes("paymentMode"));
    assert.ok(bookingPage.includes("enabledPaymentMethods") && bookingPage.includes("paymentPlatform"));
    assert.ok(bookingPage.includes("stripe_session_id"));
    assert.ok(!userSettingsPage.includes("WebsiteSettingsSection"), "UserSettings must not mount WebsiteSettingsSection");
    assert.ok(
        adminWebsiteSettings.includes("Test Mode") &&
            adminWebsiteSettings.includes("Live Mode") &&
            adminWebsiteSettings.includes("/admin/settings")
    );
    assert.ok(!bookingPage.includes("dispatch(verifyPayment({ razorpay_order_id: pendingPayment.orderId }))"));
    assert.ok(usePaymentHook.includes("order.razorpayKeyId") && usePaymentHook.includes("rzp.on(\"payment.failed\""));
    assert.ok(usePaymentHook.includes("checkoutUrl") && usePaymentHook.includes("enabledPaymentMethods") && usePaymentHook.includes("show_default_blocks"));
    assert.ok(eventDetailsPage.includes("isEventOwner") && bookingPage.includes("isOwnEvent"));

    // 2. Events Apply Filters UX
    assert.ok(eventsPage.includes("Apply Filters"));
    assert.ok(eventsPage.includes("draftTag") && eventsPage.includes("draftDateFrom") && eventsPage.includes("draftDateTo"));
    assert.ok(eventsPage.includes("applyStagedFilters"));

    // 3. Event Details: Reviews, Images, Admin Takedown, Recurring Editions, Email Private Invites
    assert.ok(eventDetailsPage.includes("/reviews/eligibility"));
    assert.ok(eventDetailsPage.includes("submitEventReview"));
    assert.ok(eventDetailsPage.includes("moderateEventReview") && eventDetailsPage.includes("Take Down Review"));
    assert.ok(eventDetailsPage.includes("inviteEventGuests") && eventDetailsPage.includes("Invite Guests via Email"));
    assert.ok(eventDetailsPage.includes("createEventEdition") && eventDetailsPage.includes("Create Next Edition"));
    assert.ok(eventDetailsPage.includes("Event Series Editions"));

    // 4. Category Icons Upload & Rendering
    assert.ok(categorySelector.includes("uploadImage") && categorySelector.includes("getCustomCategoryIconUrl"));
    assert.ok(categoriesPage.includes("getCustomCategoryIconUrl"));
    assert.ok(homePage.includes("getCustomCategoryIconUrl"));
});
