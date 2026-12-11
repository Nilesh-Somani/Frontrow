import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const clientSrc = path.resolve(__dirname, "../src");

test("Desktop QR Scanner & Staff Access Management UI verification", () => {
    const verifier = fs.readFileSync(path.join(clientSrc, "pages/TicketVerifier.jsx"), "utf-8");
    assert.ok(verifier.includes("jsqr"), "TicketVerifier must bundle jsQR for desktop browser QR decoding");
    assert.ok(verifier.includes("decodeQrFromCanvas"), "TicketVerifier must decode camera frames & images via canvas");
    assert.ok(verifier.includes("Manage Gate Scanners"), "TicketVerifier must include Gate Scanner Staff Access modal");
    assert.ok(verifier.includes("/scanners"), "TicketVerifier must manage staff scanner passes via /scanners");

    const appJsx = fs.readFileSync(path.join(clientSrc, "App.jsx"), "utf-8");
    assert.ok(appJsx.includes("ticket_verify"), "App.jsx /verify-ticket route must permit scanner accounts");
});

test("Original Currency, Fixed/Live Rate Mode, and Payout Preferences across Event Creation & Details", () => {
    const ticketsTab = fs.readFileSync(path.join(clientSrc, "components/events/TicketsTab.jsx"), "utf-8");
    const createEvent = fs.readFileSync(path.join(clientSrc, "pages/CreateEvent.jsx"), "utf-8");
    const reviewTab = fs.readFileSync(path.join(clientSrc, "components/events/ReviewTab.jsx"), "utf-8");
    const eventDetails = fs.readFileSync(path.join(clientSrc, "pages/EventDetails.jsx"), "utf-8");

    assert.ok(ticketsTab.includes("currencyRateMode"));
    assert.ok(ticketsTab.includes("Fix Rate at Creation") && ticketsTab.includes("Live Exchange Rates"));
    assert.ok(ticketsTab.includes("payoutSchedule") && ticketsTab.includes("during_event"));
    assert.ok(createEvent.includes("originalCurrency") && createEvent.includes("payoutConfig"));
    assert.ok(reviewTab.includes("currencyRateMode") && reviewTab.includes("payoutConfig"));
    assert.ok(eventDetails.includes("originalCurrency") && eventDetails.includes("lockedRates"));
    assert.ok(eventDetails.includes("/translations/translate"), "EventDetails must support live translation");
});

test("UserDashboard: Saved Events, Active Tickets, Recent Activity, Charts, and Dynamic Currency", () => {
    const dash = fs.readFileSync(path.join(clientSrc, "pages/UserDashboard.jsx"), "utf-8");
    assert.ok(dash.includes("Saved Events"));
    assert.ok(dash.includes("Active Tickets"));
    assert.ok(dash.includes("Recent Activity"));
    assert.ok(dash.includes("6-Month Activity"));
    assert.ok(dash.includes("formatMoney"));
    assert.ok(!dash.includes("${stats.totalSpent"), "UserDashboard must not hardcode $ symbol");
});

test("MyBookings: Date Range, Event Mode, and Category Filters", () => {
    const myBookings = fs.readFileSync(path.join(clientSrc, "pages/MyBookings.jsx"), "utf-8");
    assert.ok(myBookings.includes("Event From Date") && myBookings.includes("Event To Date"));
    assert.ok(myBookings.includes("Event Mode") && myBookings.includes("Category"));
    assert.ok(myBookings.includes("Clear all"));
});

test("OrganizerApplication: Pre-fill, Partial Draft Saving, File Previews/Removal, and Payout Details", () => {
    const orgApp = fs.readFileSync(path.join(clientSrc, "pages/OrganizerApplication.jsx"), "utf-8");
    assert.ok(orgApp.includes("authUser?.profile?.firstName") && orgApp.includes("authUser?.email"));
    assert.ok(orgApp.includes("getOrganizerAppDraft") && orgApp.includes("/users/organizer-application/draft"));
    assert.ok(orgApp.includes("payoutMethod") && orgApp.includes("payoutSchedule"));
    assert.ok(orgApp.includes("/payments/organizer-registration/verify"));

    const fileUpload = fs.readFileSync(path.join(clientSrc, "ui/FileUpload.jsx"), "utf-8");
    assert.ok(fileUpload.includes("handleRemoveFileAt") && fileUpload.includes("URL.createObjectURL"));
});
