import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
    getEventLocationDisplay,
    getEventOrganizerName,
    getEventRatingMeta,
    isEventPast,
} from "../src/utils/eventDisplay.js";
import { buildNotificationsStreamUrl } from "../src/utils/notificationUrl.js";
import { buildEventUrl } from "../src/utils/routeUtils.js";
import { isConfiguredSocialUrl } from "../src/utils/footerNavigation.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const clientRoot = path.resolve(__dirname, "..");
const clientSrc = path.join(clientRoot, "src");

test("Global Shell: index.html defines Frontrow title and inline SVG favicon to avoid /favicon.ico 404", () => {
    const html = fs.readFileSync(path.join(clientRoot, "index.html"), "utf-8");
    const iconFile = fs.readFileSync(path.join(clientSrc, "components/Icon.jsx"), "utf-8");
    assert.ok(
        /<link\s+rel=["']icon["'][^>]*type=["']image\/svg\+xml["'][^>]*data:image\/svg\+xml/i.test(html),
        "index.html must include an inline SVG favicon"
    );
    assert.ok(
        html.includes("<title>Frontrow — Your pass to the rooms where culture happens.</title>"),
        "index.html must use the Frontrow title"
    );
    assert.ok(
        iconFile.includes("export const BrandIcon") && iconFile.includes('viewBox="0 0 24 24"'),
        "Icon.jsx must define custom SVG BrandIcon"
    );
});

test("Notifications Stream URL: normalizes VITE_API_URL with or without /api using single-use ticket", () => {
    assert.equal(
        buildNotificationsStreamUrl("http://localhost:5000", "abc ticket"),
        "http://localhost:5000/api/notifications/stream?ticket=abc%20ticket"
    );
    assert.equal(
        buildNotificationsStreamUrl("http://localhost:5000/", "tkt"),
        "http://localhost:5000/api/notifications/stream?ticket=tkt"
    );
    assert.equal(
        buildNotificationsStreamUrl("http://localhost:5000/api", "tkt"),
        "http://localhost:5000/api/notifications/stream?ticket=tkt"
    );
    assert.equal(
        buildNotificationsStreamUrl("https://api.frontrow.example.com/api/", "tkt"),
        "https://api.frontrow.example.com/api/notifications/stream?ticket=tkt"
    );
    const hookContent = fs.readFileSync(path.join(clientSrc, "hooks/useNotifications.js"), "utf-8");
    assert.ok(hookContent.includes("/notifications/stream-ticket"), "useNotifications must request a single-use SSE stream ticket");
    assert.ok(!buildNotificationsStreamUrl("http://localhost:5000", "tkt").includes("token="), "SSE stream URL must never embed ?token=");
});

test("Guest Preferences: MainLayout does not auto-open blocking modal on first visit", () => {
    const mainLayout = fs.readFileSync(path.join(clientSrc, "layouts/MainLayout.jsx"), "utf-8");
    const prefSlice = fs.readFileSync(path.join(clientSrc, "store/preferences/preferenceSlice.js"), "utf-8");
    const guestModal = fs.readFileSync(path.join(clientSrc, "components/GuestPreferenceModal.jsx"), "utf-8");

    assert.ok(!mainLayout.includes('openModal("detected")'), "MainLayout must not auto-open GuestPreferenceModal");
    assert.ok(prefSlice.includes("setStoredGuestPreferences"), "preferenceSlice must silently persist detected guest preferences");
    assert.ok(guestModal.includes("closeOnOverlayClick={true}") && guestModal.includes("showCloseButton={true}"));
});

test("Navbar & Footer: responsive mobile Dropdown grid, desktop row layout, and Frontrow branding", () => {
    const navbar = fs.readFileSync(path.join(clientSrc, "components/Navbar.jsx"), "utf-8");
    const footer = fs.readFileSync(path.join(clientSrc, "components/Footer.jsx"), "utf-8");

    assert.ok(navbar.includes("px-3 sm:px-6"), "Navbar must use responsive mobile horizontal padding");
    assert.ok(navbar.includes("whitespace-nowrap"), "Navbar items must prevent text wrapping");
    const dropdownSection = navbar.slice(navbar.indexOf("ref={dropdownLinksRef}"), navbar.indexOf("Sign Out"));
    assert.ok(
        !dropdownSection.includes("dashboardMeta[role]") || dropdownSection.includes("md:hidden"),
        "Navbar profile dropdown must not duplicate desktop Dashboard link on desktop"
    );
    assert.ok(footer.includes("md:hidden") && footer.includes("<Dropdown"), "Footer must render mobile Dropdown grid");
    assert.ok(footer.includes("hidden md:flex") && footer.includes("FooterLinkRow"), "Footer must render desktop row-based link groups");
    assert.ok(footer.includes("Frontrow") && footer.includes("support@frontrow.events"), "Footer must use Frontrow branding and support email");
    assert.ok(footer.includes("isConfiguredSocialUrl"), "Footer must filter out empty/generic social URLs");

    assert.equal(isConfiguredSocialUrl(""), false);
    assert.equal(isConfiguredSocialUrl("https://facebook.com"), false);
    assert.equal(isConfiguredSocialUrl("https://twitter.com/"), false);
    assert.equal(isConfiguredSocialUrl("https://instagram.com"), false);
    assert.equal(isConfiguredSocialUrl("https://linkedin.com"), false);
    assert.equal(isConfiguredSocialUrl("https://linkedin.com/company/frontrow"), true);
});

test("Event Display Helpers: location modes, organizer fallback, rating meta, and past event detection", () => {
    assert.equal(
        getEventLocationDisplay({
            location: { mode: "physical", physical: { venueSnapshot: { name: "Grand Hall", city: "Mumbai" } } },
        }),
        "Grand Hall, Mumbai"
    );
    assert.equal(
        getEventLocationDisplay({ location: { mode: "physical", physical: { venueSnapshot: {} } } }),
        "Venue TBA"
    );
    assert.equal(
        getEventLocationDisplay({ location: { mode: "online", online: { platform: "Zoom" } } }),
        "Online • Zoom"
    );
    assert.equal(
        getEventLocationDisplay({ location: { mode: "online", online: {} } }),
        "Online Event"
    );
    assert.equal(
        getEventLocationDisplay({
            location: {
                mode: "hybrid",
                physical: { venueSnapshot: { city: "Bengaluru" } },
                online: { platform: "Google Meet" },
            },
        }),
        "Bengaluru + Online (Google Meet)"
    );

    assert.equal(
        getEventOrganizerName({ organizer: null, organizerSnapshot: { name: "Acme Events" } }),
        "Acme Events"
    );
    assert.equal(
        getEventOrganizerName({ organizer: { profile: { firstName: "Jane", lastName: "Doe" } } }),
        "Jane Doe"
    );

    const ratingMeta = getEventRatingMeta({
        rating: 4.75,
        reviews: [
            { rating: 5, isTakenDown: false },
            { rating: 4.5, isTakenDown: false },
            { rating: 1, isTakenDown: true },
        ],
    });
    assert.equal(ratingMeta.formattedRating, "4.8");
    assert.equal(ratingMeta.reviewCount, 2);
    assert.equal(ratingMeta.hasReviews, true);

    const noReviewsMeta = getEventRatingMeta({ rating: 0, reviews: [] });
    assert.equal(noReviewsMeta.formattedRating, "New");
    assert.equal(noReviewsMeta.hasReviews, false);

    const now = new Date("2026-12-10T12:00:00.000Z");
    assert.equal(isEventPast({ endsAt: "2026-12-09T18:00:00.000Z" }, now), true);
    assert.equal(isEventPast({ endsAt: "2026-12-11T18:00:00.000Z" }, now), false);
});

test("Landing & Discovery UI: unified EventGridCard, upcoming default, and inline Sort control", () => {
    const home = fs.readFileSync(path.join(clientSrc, "pages/Home.jsx"), "utf-8");
    const eventsPage = fs.readFileSync(path.join(clientSrc, "pages/Events.jsx"), "utf-8");
    const gridCard = fs.readFileSync(path.join(clientSrc, "components/events/EventGridCard.jsx"), "utf-8");

    assert.ok(home.includes("View All Upcoming Events"), "Home upcoming CTA must read View All Upcoming Events");
    assert.ok(home.includes('to="/events/section/all"'), "Home featured CTA must link to all events section");
    assert.ok(eventsPage.includes("INLINE_SORT_OPTIONS"), "Events page must surface inline Sort dropdown");
    assert.ok(eventsPage.includes("value={`${draftSortBy}:${draftOrder}`}"), "Events page Sort dropdown must bind staged draftSortBy/draftOrder");
    assert.ok(!eventsPage.includes("Sort by:"), "Events page must not duplicate Sort by pill buttons inside collapsible filters");
    assert.ok(eventsPage.includes("localSearch.trim() !== search"), "Events page hasPendingFilterChanges must track staged search edits");
    assert.ok(
        eventsPage.indexOf("Apply Filters") < eventsPage.indexOf('id="events-collapsible-filters"'),
        "Events page Apply Filters button must be placed in the main action bar outside the collapsible drawer"
    );
    assert.ok(eventsPage.includes("getTodayISO()"), "Events page must default to upcoming events via today's date");
    assert.ok(eventsPage.includes('key !== "section" && value === "all"'), "Events page must preserve section=all when switching to All Events");
    assert.equal(buildEventUrl({ section: "all" }), "/events/section/all");
    assert.ok(!gridCard.includes("event.tags.map"), "EventGridCard must not render cluttered #hashtags row");
    assert.ok(!gridCard.includes("event.locationName"), "EventGridCard must not reference undefined event.locationName");
    assert.ok(!gridCard.includes("text-yellow-400"), "EventGridCard must not use low-contrast text-yellow-400");
    assert.ok(gridCard.includes('=== 1 ? "booking" : "bookings"'), "EventGridCard must pluralize booking/bookings");
});

test("Bookmarks & Page Fixes: userSlice registered, optimistic bookmark sync, SearchInput and UserDashboard clean", () => {
    const storeIndex = fs.readFileSync(path.join(clientSrc, "store/index.js"), "utf-8");
    const userSlice = fs.readFileSync(path.join(clientSrc, "store/user/userSlice.js"), "utf-8");
    const authSlice = fs.readFileSync(path.join(clientSrc, "store/auth/authSlice.js"), "utf-8");
    const home = fs.readFileSync(path.join(clientSrc, "pages/Home.jsx"), "utf-8");
    const mainLayout = fs.readFileSync(path.join(clientSrc, "layouts/MainLayout.jsx"), "utf-8");
    const userDash = fs.readFileSync(path.join(clientSrc, "pages/UserDashboard.jsx"), "utf-8");
    const searchInput = fs.readFileSync(path.join(clientSrc, "ui/SearchInput.jsx"), "utf-8");
    const adminPerms = fs.readFileSync(path.join(clientSrc, "pages/AdminPermissionManagement.jsx"), "utf-8");

    assert.ok(storeIndex.includes("user: userReducer"), "store/index.js must register userReducer");
    assert.ok(userSlice.includes("toggleSavedEvent.pending") && userSlice.includes("bookmarkToast"), "userSlice must perform optimistic updates and emit bookmarkToast");
    assert.ok(authSlice.includes("user/toggleSavedEvent/pending") && authSlice.includes("user/fetchSavedEvents/fulfilled"), "authSlice must sync user.savedEvents");
    assert.ok(home.includes("fetchSavedEvents"), "Home.jsx must hydrate saved events for authenticated users");
    assert.ok(mainLayout.includes("bookmarkToast") && mainLayout.includes("<Toast"), "MainLayout must display bookmark feedback Toast");
    assert.ok(userDash.includes("state.user || {}") && !userDash.includes("NotificationPopup"), "UserDashboard must guard state.user and omit duplicate NotificationPopup");
    assert.ok(searchInput.includes("onClear") && searchInput.includes("variant"), "SearchInput must destructure onClear and variant");
    assert.ok(!adminPerms.includes("e.target.value"), "AdminPermissionManagement must pass string handlers to SearchInput");
});
