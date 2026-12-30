import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
    buildEventUrl,
    parseEventUrl,
    buildSectionUrl,
    parseSectionFromPath,
    buildBookingUrl,
    parseBookingUrl,
    buildUserProfileUrl,
    buildErrorLogsUrl,
    parseErrorLogsUrl,
    buildAuditLogsUrl,
    parseAuditLogsUrl,
    buildAuthUrl,
    parseAuthUrl,
    buildOAuthCallbackUrl,
    parseOAuthCallbackUrl,
    resolveAuthErrorMessage,
    encodeSegment,
    decodeSegment,
} from "../src/utils/routeUtils.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

test("routeUtils: encodeSegment and decodeSegment handles special chars and spaces", () => {
    const raw = "Rock & Roll / Metal";
    const encoded = encodeSegment(raw);
    assert.ok(!encoded.includes("&") && !encoded.includes("/") && !encoded.includes(" "));
    assert.equal(decodeSegment(encoded), raw);
});

test("routeUtils: buildEventUrl generates clean semantic paths without ?, #, or =", () => {
    // 1. Default (no filters)
    assert.equal(buildEventUrl(), "/events");
    assert.equal(buildEventUrl({}), "/events");

    // 2. Single filters
    const searchUrl = buildEventUrl({ search: "jazz concert" });
    assert.equal(searchUrl, "/events/search/jazz%20concert");
    assert.ok(!searchUrl.includes("?") && !searchUrl.includes("#") && !searchUrl.includes("="));

    const catUrl = buildEventUrl({ category: "music" });
    assert.equal(catUrl, "/events/category/music");
    assert.ok(!catUrl.includes("?") && !catUrl.includes("#") && !catUrl.includes("="));

    // 3. Combined filters
    const complexUrl = buildEventUrl({
        search: "rock",
        category: "music",
        tag: "live",
        location: "New York",
        dateFrom: "2026-10-01",
        dateTo: "2026-10-31",
        sortBy: "popular",
        page: 3,
        view: "list",
    });

    assert.equal(
        complexUrl,
        "/events/search/rock/category/music/tag/live/location/New%20York/date/from/2026-10-01/to/2026-10-31/sortBy/popular/page/3/view/list"
    );
    assert.ok(!complexUrl.includes("?") && !complexUrl.includes("#") && !complexUrl.includes("="));
});

test("routeUtils: parseEventUrl parses semantic paths correctly", () => {
    const parsed = parseEventUrl(
        "/events/search/rock/category/music/tag/live/location/San%20Francisco/date/from/2026-11-01/to/2026-11-05/sortBy/rating/page/4/view/list"
    );

    assert.equal(parsed.search, "rock");
    assert.equal(parsed.category, "music");
    assert.equal(parsed.tag, "live");
    assert.equal(parsed.location, "San Francisco");
    assert.equal(parsed.dateFrom, "2026-11-01");
    assert.equal(parsed.dateTo, "2026-11-05");
    assert.equal(parsed.sortBy, "rating");
    assert.equal(parsed.page, 4);
    assert.equal(parsed.view, "list");
});

test("routeUtils: parseEventUrl provides backward compatibility for legacy query & hash", () => {
    const legacyParsed = parseEventUrl(
        "/events",
        "?search=acoustic&category=folk&sortBy=price&page=2",
        "#upcoming"
    );

    assert.equal(legacyParsed.search, "acoustic");
    assert.equal(legacyParsed.category, "folk");
    assert.equal(legacyParsed.sortBy, "price");
    assert.equal(legacyParsed.page, 2);
    assert.equal(legacyParsed.section, "upcoming");
});

test("routeUtils: buildSectionUrl and parseSectionFromPath", () => {
    const sectionUrl = buildSectionUrl("/settings", "security");
    assert.equal(sectionUrl, "/settings/section/security");
    assert.ok(!sectionUrl.includes("?") && !sectionUrl.includes("#") && !sectionUrl.includes("="));

    assert.equal(parseSectionFromPath(sectionUrl), "security");
    assert.equal(parseSectionFromPath("/settings"), null);
    assert.equal(parseSectionFromPath("/about-project/section/faq"), "faq");
    assert.equal(parseSectionFromPath("/about-project"), null);
});

test("routeUtils: buildBookingUrl and parseBookingUrl semantic routing without ?, #, or =", () => {
    // 1. All (default)
    assert.equal(buildBookingUrl(), "/mybookings");
    assert.equal(buildBookingUrl({ status: "all" }), "/mybookings");
    assert.equal(buildBookingUrl({ status: "" }), "/mybookings");

    // 2. Confirmed & Cancelled
    const confUrl = buildBookingUrl({ status: "confirmed" });
    assert.equal(confUrl, "/mybookings/status/confirmed");
    assert.ok(!confUrl.includes("?") && !confUrl.includes("#") && !confUrl.includes("="));

    const cancUrl = buildBookingUrl({ status: "cancelled" });
    assert.equal(cancUrl, "/mybookings/status/cancelled");
    assert.ok(!cancUrl.includes("?") && !cancUrl.includes("#") && !cancUrl.includes("="));

    // 3. Parsing
    assert.equal(parseBookingUrl("/mybookings").status, "all");
    assert.equal(parseBookingUrl("/mybookings/status/confirmed").status, "confirmed");
    assert.equal(parseBookingUrl("/my-bookings/status/cancelled").status, "cancelled");

    // 4. Legacy backward compatibility
    assert.equal(parseBookingUrl("/mybookings", "?status=confirmed").status, "confirmed");
});

test("routeUtils: buildUserProfileUrl generates clean semantic public profile URLs without ?, #, or =", () => {
    assert.equal(buildUserProfileUrl("user_12345"), "/profile/user_12345");
    assert.equal(buildUserProfileUrl(""), "/profile");
    assert.equal(buildUserProfileUrl(null), "/profile");
    assert.equal(buildUserProfileUrl(undefined), "/profile");

    const url = buildUserProfileUrl("organizer-alpha");
    assert.equal(url, "/profile/organizer-alpha");
    assert.ok(!url.includes("?") && !url.includes("#") && !url.includes("="));
});

test("routeUtils: buildErrorLogsUrl and parseErrorLogsUrl semantic routing without ?, #, or =", () => {
    // 1. Defaults
    assert.equal(buildErrorLogsUrl(), "/admin/error-logs");
    assert.equal(buildErrorLogsUrl({ status: "all", severity: "all" }), "/admin/error-logs");

    // 2. Filtered URL
    const errUrl = buildErrorLogsUrl({
        status: "unresolved",
        severity: "error",
        search: "connection failed",
        dateFrom: "2026-10-01",
        dateTo: "2026-10-31",
        sortBy: "oldest",
        page: 2,
    });
    assert.equal(
        errUrl,
        "/admin/error-logs/status/unresolved/severity/error/search/connection%20failed/dateFrom/2026-10-01/dateTo/2026-10-31/sortBy/oldest/page/2"
    );
    assert.ok(!errUrl.includes("?") && !errUrl.includes("#") && !errUrl.includes("="));

    // 3. Detail URL
    const detailUrl = buildErrorLogsUrl({ detailId: "err_998877" });
    assert.equal(detailUrl, "/admin/error-logs/detail/err_998877");
    assert.ok(!detailUrl.includes("?") && !detailUrl.includes("#") && !detailUrl.includes("="));

    // 4. Parsing
    const parsed = parseErrorLogsUrl(errUrl);
    assert.equal(parsed.status, "unresolved");
    assert.equal(parsed.severity, "error");
    assert.equal(parsed.search, "connection failed");
    assert.equal(parsed.dateFrom, "2026-10-01");
    assert.equal(parsed.dateTo, "2026-10-31");
    assert.equal(parsed.sortBy, "oldest");
    assert.equal(parsed.page, 2);

    const parsedDetail = parseErrorLogsUrl("/admin/error-logs/detail/err_998877");
    assert.equal(parsedDetail.detailId, "err_998877");
});

test("routeUtils: buildAuditLogsUrl and parseAuditLogsUrl semantic routing without ?, #, or =", () => {
    // 1. Defaults
    assert.equal(buildAuditLogsUrl(), "/admin/audit-logs");

    // 2. Filtered URL
    const auditUrl = buildAuditLogsUrl({
        action: "ROLE_CHANGE",
        resource: "User",
        status: "success",
        search: "192.168.1.1",
        page: 3,
    });
    assert.equal(
        auditUrl,
        "/admin/audit-logs/action/ROLE_CHANGE/resource/User/status/success/search/192.168.1.1/page/3"
    );
    assert.ok(!auditUrl.includes("?") && !auditUrl.includes("#") && !auditUrl.includes("="));

    // 3. Detail URL
    const detailUrl = buildAuditLogsUrl({ detailId: "audit_1234" });
    assert.equal(detailUrl, "/admin/audit-logs/detail/audit_1234");
    assert.ok(!detailUrl.includes("?") && !detailUrl.includes("#") && !detailUrl.includes("="));

    // 4. Parsing
    const parsed = parseAuditLogsUrl(auditUrl);
    assert.equal(parsed.action, "ROLE_CHANGE");
    assert.equal(parsed.resource, "User");
    assert.equal(parsed.status, "success");
    assert.equal(parsed.search, "192.168.1.1");
    assert.equal(parsed.page, 3);

    const parsedDetail = parseAuditLogsUrl("/admin/audit-logs/detail/audit_1234");
    assert.equal(parsedDetail.detailId, "audit_1234");

    // 5. Marked & Limit support for ErrorLogs and AuditLogs URLs
    const markedErrUrl = buildErrorLogsUrl({ marked: "true", limit: 30, page: 2 });
    assert.equal(markedErrUrl, "/admin/error-logs/marked/true/limit/30/page/2");
    const parsedMarkedErr = parseErrorLogsUrl(markedErrUrl);
    assert.equal(parsedMarkedErr.marked, "true");
    assert.equal(parsedMarkedErr.limit, 30);
    assert.equal(parsedMarkedErr.page, 2);

    const markedAuditUrl = buildAuditLogsUrl({ marked: "false", limit: 50 });
    assert.equal(markedAuditUrl, "/admin/audit-logs/marked/false/limit/50");
    const parsedMarkedAudit = parseAuditLogsUrl(markedAuditUrl);
    assert.equal(parsedMarkedAudit.marked, "false");
    assert.equal(parsedMarkedAudit.limit, 50);

    // Unbounded limit like 100+ normalizes back to default 20
    assert.equal(parseErrorLogsUrl("/admin/error-logs/limit/250").limit, 20);
    assert.equal(parseAuditLogsUrl("/admin/audit-logs/limit/500").limit, 20);
    assert.equal(parseErrorLogsUrl("/admin/error-logs").marked, "all");
    assert.equal(parseAuditLogsUrl("/admin/audit-logs").marked, "all");
});

test("routeUtils: order toggle on default sortBy always pairs with sortBy/date and dateTo-only filters parse cleanly", () => {
    // Toggling order to desc while sortBy is default ("date" or unset) must emit /events/sortBy/date/order/desc
    assert.equal(buildEventUrl({ order: "desc" }), "/events/sortBy/date/order/desc");
    assert.equal(buildEventUrl({ sortBy: "date", order: "desc" }), "/events/sortBy/date/order/desc");
    assert.equal(buildEventUrl({ sortBy: "date", order: "asc" }), "/events");
    assert.equal(buildEventUrl({ sortBy: "price", order: "desc" }), "/events/sortBy/price/order/desc");

    // Parsing /events/sortBy/date/order/desc and direct /events/order/desc
    const parsedDefaultOrder = parseEventUrl("/events/sortBy/date/order/desc");
    assert.equal(parsedDefaultOrder.sortBy, "date");
    assert.equal(parsedDefaultOrder.order, "desc");

    const parsedDirectOrder = parseEventUrl("/events/order/desc");
    assert.equal(parsedDirectOrder.sortBy, "date");
    assert.equal(parsedDirectOrder.order, "desc");

    // DateTo-only filter round-trip
    const dateToOnlyUrl = buildEventUrl({ dateTo: "2026-12-31" });
    assert.equal(dateToOnlyUrl, "/events/date/to/2026-12-31");
    const parsedDateToOnly = parseEventUrl(dateToOnlyUrl);
    assert.equal(parsedDateToOnly.dateTo, "2026-12-31");
    assert.equal(parsedDateToOnly.dateFrom, undefined);
});

test("Events Page Filter UX: single Clear all resetter, hidden-by-default second filter row, and sessionStorage persistence", () => {
    const eventsPagePath = path.resolve(__dirname, "../src/pages/Events.jsx");
    const content = fs.readFileSync(eventsPagePath, "utf-8");

    // 1. Only one filter toolbar resetter ("Clear all"), no duplicate "Reset" or "Reset Filters" button
    const clearMatches = content.match(/>\s*Clear all\s*</g) || [];
    assert.equal(clearMatches.length, 1, "Events.jsx must have exactly one 'Clear all' filter reset button");
    assert.ok(!/>\s*Reset\s*</.test(content), "Events.jsx must not have a duplicate 'Reset' button");
    assert.ok(!content.includes("Reset Filters"), "Events.jsx must not have a duplicate 'Reset Filters' button");

    // Global invariant: no page should have both 'Clear all' and a separate 'Reset' filter button
    const pagesDir = path.resolve(__dirname, "../src/pages");
    for (const file of fs.readdirSync(pagesDir)) {
        if (!file.endsWith(".jsx")) continue;
        const pageContent = fs.readFileSync(path.join(pagesDir, file), "utf-8");
        const hasClearAll = />\s*Clear all\s*</i.test(pageContent);
        const hasResetBtn = />\s*Reset(?:\s+Filters)?\s*</i.test(pageContent);
        assert.ok(
            !(hasClearAll && hasResetBtn),
            `${file} must not contain duplicate filter reset buttons ('Clear all' and 'Reset')`
        );
    }

    // 2. Second filter row hidden by default (false) and preserved in sessionStorage
    assert.ok(content.includes("sessionStorage"), "Events.jsx must persist filter panel toggle state in sessionStorage");
    assert.ok(
        content.includes("return false;") && !content.includes("useState(true)"),
        "Events.jsx second filter row must default to hidden (false)"
    );
    assert.ok(content.includes("aria-expanded={isFiltersOpen}"), "Events.jsx filter toggle button must expose aria-expanded");
});

test("routeUtils: buildBookingUrl and parseBookingUrl support dateFrom, dateTo, eventMode, and category", () => {
    const url = buildBookingUrl({
        status: "confirmed",
        eventMode: "hybrid",
        category: "technology",
        dateFrom: "2026-05-01",
        dateTo: "2026-05-31",
        sortBy: "amount",
    });
    assert.equal(
        url,
        "/mybookings/status/confirmed/mode/hybrid/category/technology/date/from/2026-05-01/to/2026-05-31/sortBy/amount"
    );
    assert.ok(!url.includes("?") && !url.includes("#") && !url.includes("="));

    const parsed = parseBookingUrl(url);
    assert.equal(parsed.status, "confirmed");
    assert.equal(parsed.eventMode, "hybrid");
    assert.equal(parsed.category, "technology");
    assert.equal(parsed.dateFrom, "2026-05-01");
    assert.equal(parsed.dateTo, "2026-05-31");
    assert.equal(parsed.sortBy, "amount");
});

test("routeUtils: buildAuthUrl, parseAuthUrl, and OAuth callback paths eliminate ?, =, and +", () => {
    const errUrl = buildAuthUrl({ mode: "signin", errorType: "google_not_configured" });
    assert.equal(errUrl, "/auth/signin/error/google_not_configured");
    assert.ok(!errUrl.includes("?") && !errUrl.includes("=") && !errUrl.includes("+"));

    const parsedErr = parseAuthUrl(errUrl);
    assert.equal(parsedErr.mode, "signin");
    assert.equal(parsedErr.errorType, "google_not_configured");
    assert.ok(parsedErr.errorMessage.includes("GOOGLE_CLIENT_ID"));

    const customErr = resolveAuthErrorMessage("oauth_failed");
    assert.ok(customErr.length > 0);

    const cbUrl = buildOAuthCallbackUrl({ provider: "google", code: "abc.def.ghi" });
    assert.equal(cbUrl, "/auth/oauth/callback/provider/google/code/abc.def.ghi");
    assert.ok(!cbUrl.includes("?") && !cbUrl.includes("=") && !cbUrl.includes("+"));

    const parsedCb = parseOAuthCallbackUrl(cbUrl);
    assert.equal(parsedCb.provider, "google");
    assert.equal(parsedCb.code, "abc.def.ghi");

    // Clean semantic recoveryToken path + legacy query fallback
    const recoveryUrl = buildAuthUrl({ mode: "signin", recoveryToken: "tok.123.xyz" });
    assert.equal(recoveryUrl, "/auth/signin/recovery/tok.123.xyz");
    assert.ok(!recoveryUrl.includes("?") && !recoveryUrl.includes("="));

    const parsedRecovery = parseAuthUrl(recoveryUrl);
    assert.equal(parsedRecovery.mode, "signin");
    assert.equal(parsedRecovery.recoveryToken, "tok.123.xyz");
    assert.equal(parsedRecovery.hadLegacyQuery, false);

    const parsedLegacyRecovery = parseAuthUrl("/auth/signin", "?recoveryToken=legacy.tok");
    assert.equal(parsedLegacyRecovery.recoveryToken, "legacy.tok");
    assert.equal(parsedLegacyRecovery.hadLegacyQuery, true);
});





