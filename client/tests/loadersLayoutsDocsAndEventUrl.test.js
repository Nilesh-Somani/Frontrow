import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
    buildEventDetailUrl,
    extractEventIdFromSegment,
    slugifyEventTitle,
} from "../src/utils/routeUtils.js";
import { getRouteDefaultTitle } from "../src/utils/routeTitles.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const clientSrc = path.resolve(__dirname, "../src");

test("Event Detail URL canonicalization: combines slug and ObjectId unambiguously", () => {
    const idA = "65f1a2b3c4d5e6f7a8b9c0d1";
    const idB = "65f1a2b3c4d5e6f7a8b9c0d2";

    assert.equal(slugifyEventTitle("Global AI Builders Conference 2026!"), "global-ai-builders-conference-2026");

    // 1. Standard object with slug and _id
    const urlA = buildEventDetailUrl({ _id: idA, slug: "summer-music-fest", title: "Summer Music Fest" });
    const urlB = buildEventDetailUrl({ _id: idB, slug: "summer-music-fest", title: "Summer Music Fest" });
    assert.equal(urlA, `/events/summer-music-fest--${idA}`);
    assert.equal(urlB, `/events/summer-music-fest--${idB}`);
    assert.notEqual(urlA, urlB, "Same-titled events with distinct IDs must produce distinct URLs");

    // 2. Fallback slug derived from title when slug property is omitted
    assert.equal(
        buildEventDetailUrl({ _id: idA, title: "Dev Summit" }),
        `/events/dev-summit--${idA}`
    );

    // 3. Does not duplicate --id suffix when slug already ends with --id
    assert.equal(
        buildEventDetailUrl({ _id: idA, slug: `dev-summit--${idA}` }),
        `/events/dev-summit--${idA}`
    );

    // 4. Single identifier fallbacks
    assert.equal(buildEventDetailUrl(idA), `/events/${idA}`);
    assert.equal(buildEventDetailUrl(idA, "custom-slug"), `/events/custom-slug--${idA}`);
    assert.equal(buildEventDetailUrl({ slug: "only-slug" }), "/events/only-slug");
    assert.equal(buildEventDetailUrl(null), "/events");

    // 5. Extraction helper recovers raw 24-hex ObjectId from composite segment
    assert.equal(extractEventIdFromSegment(`summer-music-fest--${idA}`), idA);
    assert.equal(extractEventIdFromSegment(idA), idA);
    assert.equal(extractEventIdFromSegment("legacy-slug"), "legacy-slug");
});

test("Event links across cards, dashboards, bookings, and EventDetails share canonical builder", () => {
    const consumerFiles = [
        "components/events/EventGridCard.jsx",
        "components/events/EventListCard.jsx",
        "pages/OrganizerDashboard.jsx",
        "pages/UserDashboard.jsx",
        "pages/AdminEventManagement.jsx",
        "pages/MyBookings.jsx",
        "pages/EventDetails.jsx",
    ];

    for (const rel of consumerFiles) {
        const content = fs.readFileSync(path.join(clientSrc, rel), "utf-8");
        assert.ok(
            content.includes("buildEventDetailUrl"),
            `${rel} must use buildEventDetailUrl instead of ad-hoc /events/\${...}`
        );
    }

    const homeContent = fs.readFileSync(path.join(clientSrc, "pages/Home.jsx"), "utf-8");
    assert.ok(
        homeContent.includes("<EventGridCard"),
        "pages/Home.jsx must delegate event card rendering to unified EventGridCard"
    );
});

test("Router Architecture: uses createBrowserRouter + RouterProvider with loaders and dedicated shells", () => {
    const mainContent = fs.readFileSync(path.join(clientSrc, "main.jsx"), "utf-8");
    const appContent = fs.readFileSync(path.join(clientSrc, "App.jsx"), "utf-8");
    const loadersContent = fs.readFileSync(path.join(clientSrc, "utils/routeLoaders.js"), "utf-8");

    assert.ok(!mainContent.includes("<BrowserRouter"), "main.jsx must not wrap App in BrowserRouter");
    assert.ok(appContent.includes("createBrowserRouter"), "App.jsx must use createBrowserRouter");
    assert.ok(appContent.includes("createRoutesFromElements"), "App.jsx must use createRoutesFromElements");
    assert.ok(appContent.includes("<RouterProvider"), "App.jsx must render RouterProvider");
    assert.ok(appContent.includes("loader={homeLoader}"), "Home route must configure route-level loader");
    assert.ok(appContent.includes("loader={eventDetailLoader}"), "EventDetails route must configure route-level loader");
    assert.ok(appContent.includes("loader={eventsLoader}"), "Events route must configure route-level loader");
    assert.ok(appContent.includes("loader={categoriesLoader}"), "Categories route must configure route-level loader");

    assert.ok(loadersContent.includes("extractEventIdFromSegment"), "routeLoaders.js must support canonical slug--id");

    // Verify dedicated AuthLayout and ErrorLayout shells outside MainLayout
    assert.ok(fs.existsSync(path.join(clientSrc, "layouts/AuthLayout.jsx")));
    assert.ok(fs.existsSync(path.join(clientSrc, "layouts/ErrorLayout.jsx")));
    assert.ok(appContent.includes("<AuthLayout />"), "App.jsx must mount AuthLayout");
    assert.ok(appContent.includes("<ErrorLayout />"), "App.jsx must mount ErrorLayout");
    assert.ok(appContent.includes("<RouteErrorBoundary />"), "App.jsx must configure RouteErrorBoundary errorElement");

    const authSection = appContent.slice(appContent.indexOf("<AuthLayout />"));
    assert.ok(authSection.includes('path="/auth"'), "/auth must live inside AuthLayout");
    assert.ok(authSection.includes('path="/auth/:mode"'), "/auth/:mode must live inside AuthLayout");
    assert.ok(appContent.slice(appContent.indexOf("<ErrorLayout />")).includes('path="*"'), "* route must live inside ErrorLayout");
});

test("Loaders UI: Button, SaveButton, and OverlayLoader are exported and wired into navigation & forms", () => {
    const uiIndex = fs.readFileSync(path.join(clientSrc, "ui/index.js"), "utf-8");
    const overlayContent = fs.readFileSync(path.join(clientSrc, "ui/OverlayLoader.jsx"), "utf-8");
    const buttonContent = fs.readFileSync(path.join(clientSrc, "ui/Button.jsx"), "utf-8");
    const saveButtonContent = fs.readFileSync(path.join(clientSrc, "ui/SaveButton.jsx"), "utf-8");
    const appContent = fs.readFileSync(path.join(clientSrc, "App.jsx"), "utf-8");
    const authContent = fs.readFileSync(path.join(clientSrc, "pages/Auth.jsx"), "utf-8");
    const bookingContent = fs.readFileSync(path.join(clientSrc, "pages/Booking.jsx"), "utf-8");

    assert.ok(uiIndex.includes("Button"), "ui/index.js must export Button");
    assert.ok(uiIndex.includes("OverlayLoader"), "ui/index.js must export OverlayLoader");
    assert.ok(overlayContent.includes('data-testid="global-overlay-loader"'), "OverlayLoader must define global blocking container");
    assert.ok(buttonContent.includes("loadingText") && buttonContent.includes("aria-busy"), "Button must expose loading spinner & busy state");
    assert.ok(saveButtonContent.includes("Button"), "SaveButton must delegate to shared Button");
    assert.ok(appContent.includes("<OverlayLoader") && appContent.includes("useNavigation"), "App.jsx RootShell must trigger OverlayLoader on route loading");
    assert.ok(authContent.includes("<Button"), "Auth.jsx must use Button loading control");
    assert.ok(bookingContent.includes("<Button"), "Booking.jsx must use Button loading control");
});

test("Footer & Router: resourceLinks and /docs/* routes are cleanly removed", () => {
    const footerContent = fs.readFileSync(path.join(clientSrc, "components/Footer.jsx"), "utf-8");
    const appContent = fs.readFileSync(path.join(clientSrc, "App.jsx"), "utf-8");

    assert.ok(!footerContent.includes("resourceLinks"), "Footer must not define resourceLinks");
    assert.ok(!footerContent.includes("/docs/api") && !footerContent.includes("/docs/user") && !footerContent.includes("/docs/admin"));
    assert.ok(!appContent.includes('path="/docs"'));
    assert.ok(!fs.existsSync(path.join(clientSrc, "pages/DocsPage.jsx")), "DocsPage.jsx should be removed");
    assert.equal(getRouteDefaultTitle("/docs/api"), "Page Not Found");
    assert.equal(getRouteDefaultTitle("/events/global-ai-builders-conference-2026--65f1a2b3c4d5e6f7a8b9c0d1"), "Event Details");
});

test("Error Logs 3-State Status: ErrorLogs page and slice support pending, in_progress, and resolved", () => {
    const errorSliceContent = fs.readFileSync(path.join(clientSrc, "store/error/errorSlice.js"), "utf-8");
    const errorLogsContent = fs.readFileSync(path.join(clientSrc, "pages/ErrorLogs.jsx"), "utf-8");

    assert.ok(errorSliceContent.includes("updateErrorStatus"), "errorSlice must export updateErrorStatus");
    assert.ok(errorSliceContent.includes("/status"), "errorSlice must call /errors/:id/status");

    assert.ok(errorLogsContent.includes('"in_progress"'), "ErrorLogs.jsx must support in_progress state");
    assert.ok(errorLogsContent.includes('"pending"'), "ErrorLogs.jsx must support pending state");
    assert.ok(errorLogsContent.includes('"resolved"'), "ErrorLogs.jsx must support resolved state");
    assert.ok(errorLogsContent.includes("<Select"), "ErrorLogs.jsx must use custom Select for 3-state transitions");
});

test("Logs Retention, Mark/Preserve, Cleanup Modal, and 30-Day Activity Feed", () => {
    const errorSlice = fs.readFileSync(path.join(clientSrc, "store/error/errorSlice.js"), "utf-8");
    const auditSlice = fs.readFileSync(path.join(clientSrc, "store/admin/auditLogsSlice.js"), "utf-8");
    const errorLogs = fs.readFileSync(path.join(clientSrc, "pages/ErrorLogs.jsx"), "utf-8");
    const auditLogs = fs.readFileSync(path.join(clientSrc, "pages/AuditLogs.jsx"), "utf-8");
    const userDash = fs.readFileSync(path.join(clientSrc, "pages/UserDashboard.jsx"), "utf-8");
    const orgDash = fs.readFileSync(path.join(clientSrc, "pages/OrganizerDashboard.jsx"), "utf-8");

    assert.ok(errorSlice.includes("toggleErrorMark") && errorSlice.includes("/mark"));
    assert.ok(errorSlice.includes("/admin/logs/cleanup-preview") && errorSlice.includes("/admin/logs/cleanup"));
    assert.ok(errorSlice.includes("[10, 20, 30, 50]"));

    assert.ok(auditSlice.includes("toggleAuditLogMark") && auditSlice.includes("/admin/audit-logs/${id}/mark"));
    assert.ok(auditSlice.includes("/admin/logs/cleanup-preview") && auditSlice.includes("/admin/logs/cleanup"));
    assert.ok(auditSlice.includes("[10, 20, 30, 50]"));

    for (const [name, src] of [["ErrorLogs.jsx", errorLogs], ["AuditLogs.jsx", auditLogs]]) {
        assert.ok(src.includes("Marked (Preserved)"), `${name} must include Marked (Preserved) filter`);
        assert.ok(src.includes("Clean Old Logs"), `${name} must include Clean Old Logs action`);
        assert.ok(src.includes('maxWidth="max-w-md"'), `${name} cleanup modal must use maxWidth="max-w-md"`);
        assert.ok(src.includes("[10, 20, 30, 50]"), `${name} must enforce [10, 20, 30, 50] page limit options`);
        assert.ok(src.includes("<Toast"), `${name} must display Toast feedback`);
    }
    assert.ok(auditLogs.includes("audit_logs_manage") && auditLogs.includes("headAdmin"));

    assert.ok(userDash.includes("last 30 days") && userDash.includes("slice(0, 30)"));
    assert.ok(orgDash.includes("last 30 days") && orgDash.includes("slice(0, 30)"));
});

test("Shared Management Patterns: useDataFilters, BulkActionBar, and Pagination across Admin & Organizer pages", () => {
    const hookPath = path.join(clientSrc, "hooks/useDataFilters.js");
    const bulkBarPath = path.join(clientSrc, "components/BulkActionBar.jsx");
    const paginationPath = path.join(clientSrc, "components/Pagination.jsx");

    assert.ok(fs.existsSync(hookPath), "useDataFilters hook must exist");
    assert.ok(fs.existsSync(bulkBarPath), "BulkActionBar component must exist");
    assert.ok(fs.existsSync(paginationPath), "Pagination component must exist");

    const managedPages = [
        "pages/AdminUserManagement.jsx",
        "pages/AdminEventManagement.jsx",
        "pages/OrganizerAttendees.jsx",
    ];
    for (const rel of managedPages) {
        const content = fs.readFileSync(path.join(clientSrc, rel), "utf-8");
        assert.ok(content.includes("useDataFilters"), `${rel} must adopt useDataFilters`);
        assert.ok(content.includes("BulkActionBar"), `${rel} must adopt BulkActionBar`);
        assert.ok(content.includes("Pagination"), `${rel} must adopt Pagination`);
    }
});

test("Home Dynamic Stats: replaces hardcoded stat metrics with live platformStats store data", () => {
    const homeContent = fs.readFileSync(path.join(clientSrc, "pages/Home.jsx"), "utf-8");
    const sliceContent = fs.readFileSync(path.join(clientSrc, "store/events/eventsSlice.js"), "utf-8");

    assert.ok(!homeContent.includes('"10K+"'), "Home.jsx must not hardcode 10K+");
    assert.ok(!homeContent.includes('"500K+"'), "Home.jsx must not hardcode 500K+");
    assert.ok(!homeContent.includes('"1K+"'), "Home.jsx must not hardcode 1K+");
    assert.ok(!homeContent.includes('"50+"'), "Home.jsx must not hardcode 50+");
    assert.ok(homeContent.includes("platformStats?.eventsHosted"), "Home.jsx must read eventsHosted from DB stats");
    assert.ok(homeContent.includes("platformStats?.happyAttendees"), "Home.jsx must read happyAttendees from DB stats");
    assert.ok(homeContent.includes("platformStats?.eventOrganizers"), "Home.jsx must read eventOrganizers from DB stats");
    assert.ok(homeContent.includes("platformStats?.citiesCovered"), "Home.jsx must read citiesCovered from DB stats");
    assert.ok(sliceContent.includes("fetchPlatformStats") && sliceContent.includes("/events/stats"));
});

test("OAuth Social Auth & Streamlined Admin Roles: Google wired, Instagram & subAdmin removed", () => {
    const authContent = fs.readFileSync(path.join(clientSrc, "pages/Auth.jsx"), "utf-8");
    const appContent = fs.readFileSync(path.join(clientSrc, "App.jsx"), "utf-8");
    const permContent = fs.readFileSync(path.join(clientSrc, "utils/permissions.js"), "utf-8");
    const oauthCbPath = path.join(clientSrc, "pages/OAuthCallback.jsx");

    assert.ok(fs.existsSync(oauthCbPath), "OAuthCallback.jsx must exist");
    assert.ok(appContent.includes('path="/auth/oauth/callback"'), "App.jsx must mount OAuthCallback route");
    assert.ok(authContent.includes('handleOAuthStart("google")'), "Auth.jsx must support Google OAuth");
    assert.ok(!authContent.includes("instagram") && !authContent.includes("Instagram"), "Auth.jsx must not offer Instagram OAuth");
    assert.ok(!permContent.includes("subAdmin"), "subAdmin role must be cleanly removed from permissions registry");
    assert.ok(!appContent.includes("subAdmin"), "subAdmin role must be cleanly removed from App.jsx route guards");
});

test("Booking Checkout Enhancements: saved addresses, gateway/payment method config, Stripe return, and auto-download PDF", () => {
    const bookingContent = fs.readFileSync(path.join(clientSrc, "pages/Booking.jsx"), "utf-8");
    const billingContent = fs.readFileSync(
        path.join(clientSrc, "sections/UserSettings/BillingSection.jsx"),
        "utf-8"
    );
    const userSliceContent = fs.readFileSync(path.join(clientSrc, "store/user/userSlice.js"), "utf-8");
    const usePaymentContent = fs.readFileSync(path.join(clientSrc, "hooks/usePayment.js"), "utf-8");
    const paymentSliceContent = fs.readFileSync(
        path.join(clientSrc, "store/payment/paymentSlice.js"),
        "utf-8"
    );

    assert.ok(billingContent.includes("Saved Addresses") && billingContent.includes("ADDRESS_LABEL_OPTIONS"));
    assert.ok(!billingContent.includes("Saved Payment Methods") && !billingContent.includes("fetchPaymentMethods"));
    assert.ok(userSliceContent.includes("fetchSavedAddresses") && userSliceContent.includes("addSavedAddress"));
    assert.ok(!userSliceContent.includes("fetchPaymentMethods") && !userSliceContent.includes("addPaymentMethod"));
    assert.ok(bookingContent.includes("Choose Saved Address") && bookingContent.includes("saveNewAddress"));
    assert.ok(!bookingContent.includes("savedPaymentMethods") && !bookingContent.includes("selectedPaymentMethodId"));
    assert.ok(bookingContent.includes("gatewayConfig") && bookingContent.includes("enabledPaymentMethods") && bookingContent.includes("paymentPlatform"));
    assert.ok(bookingContent.includes("stripe_session_id"));
    assert.ok(bookingContent.includes("autoDownloadedBookingIdRef") && bookingContent.includes("downloadTicket(bookingId)"));
    assert.ok(usePaymentContent.includes("order.isFree || order.free"));
    assert.ok(usePaymentContent.includes("checkoutUrl") && usePaymentContent.includes("show_default_blocks"));
    assert.ok(paymentSliceContent.includes("action.payload?.isFree || action.payload?.free"));
});
