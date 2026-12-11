import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { getOrganizerLockStatus } from "../src/utils/organizerLock.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const clientSrc = path.resolve(__dirname, "../src");

test("Organizer Lock Status calculates 10-day grace countdown and guest-only expiry lock", () => {
    const now = new Date("2026-12-10T12:00:00Z").getTime();

    const activeGrace = getOrganizerLockStatus(
        {
            role: "organizer",
            organizerProfile: {
                isCompleted: false,
                status: "pending",
                incompleteDeadlineAt: new Date(now + 4 * 24 * 60 * 60 * 1000).toISOString(),
            },
        },
        now
    );
    assert.equal(activeGrace.applicable, true);
    assert.equal(activeGrace.isLocked, false);
    assert.equal(activeGrace.daysRemaining, 4);

    const expired = getOrganizerLockStatus(
        {
            role: "organizer",
            organizerProfile: {
                isCompleted: true,
                status: "pending",
                incompleteDeadlineAt: new Date(now - 60 * 1000).toISOString(),
            },
        },
        now
    );
    assert.equal(expired.isLocked, true);
    assert.equal(expired.daysRemaining, 0);

    const approvedCompleted = getOrganizerLockStatus(
        {
            role: "organizer",
            organizerProfile: {
                isCompleted: true,
                status: "approved",
                incompleteDeadlineAt: new Date(now - 60 * 1000).toISOString(),
            },
        },
        now
    );
    assert.equal(approvedCompleted.isLocked, false);
});

test("Organizer UI components implement charts, activity feed, inline edit/delete, waitlist, attendees CSV/messaging, and multi-venue settings", () => {
    const dashboard = fs.readFileSync(path.join(clientSrc, "pages/OrganizerDashboard.jsx"), "utf8");
    assert.ok(dashboard.includes("Event Revenue Breakdown"), "OrganizerDashboard must display revenue chart");
    assert.ok(dashboard.includes("Events &amp; Attendance Mix"), "OrganizerDashboard must display attendance mix donut chart");
    assert.ok(dashboard.includes("Recent Activity"), "OrganizerDashboard must include Recent Activity feed");
    assert.ok(dashboard.includes("openEditEventModal"), "OrganizerDashboard must include inline Edit action");
    assert.ok(dashboard.includes("setEventToDelete"), "OrganizerDashboard must include inline Delete action");
    assert.ok(dashboard.includes("getOrganizerLockStatus"), "OrganizerDashboard must render 10-day countdown / lock state");

    const attendees = fs.readFileSync(path.join(clientSrc, "pages/OrganizerAttendees.jsx"), "utf8");
    assert.ok(attendees.includes("Message Attendees"), "OrganizerAttendees must include Send Message action");
    assert.ok(attendees.includes("Export CSV"), "OrganizerAttendees must export CSV");
    assert.ok(attendees.includes("text/csv;charset=utf-8;"), "OrganizerAttendees must generate CSV blob instead of JSON");
    assert.ok(attendees.includes("resetFilters"), "OrganizerAttendees must wire resetFilters for Clear all button");

    const orgSection = fs.readFileSync(path.join(clientSrc, "sections/UserSettings/OrganizationSection.jsx"), "utf8");
    assert.ok(!orgSection.includes("Application Status"), "OrganizationSection must not render Application Status");
    assert.ok(orgSection.includes("OrganizerVenuesManager"), "OrganizationSection must support managing multiple venues");

    const details = fs.readFileSync(path.join(clientSrc, "pages/EventDetails.jsx"), "utf8");
    assert.ok(details.includes("Join Waitlist"), "EventDetails must support joining waitlist when tickets sell out");
    assert.ok(details.includes("Leave Waitlist"), "EventDetails must support leaving waitlist");
});
