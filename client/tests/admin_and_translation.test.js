import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const clientSrc = path.resolve(__dirname, "../src");

test("Translation API: locales/index.js hydrates all non-English languages dynamically via Translation API with fallback", () => {
    const localesIdx = fs.readFileSync(path.join(clientSrc, "locales/index.js"), "utf8");
    assert.ok(localesIdx.includes("/translations/bundle"), "Must call /translations/bundle Translation API");
    assert.ok(localesIdx.includes("subscribeTranslations"), "Must expose translation subscription updates");
    assert.ok(localesIdx.includes("fallbackBundles"), "Must retain offline fallback bundles cleanly");
});

test("Admin Event Management supports Category filter, Organizer filter, Clear all, and AdminCategoriesModal", () => {
    const page = fs.readFileSync(path.join(clientSrc, "pages/AdminEventManagement.jsx"), "utf8");
    assert.ok(page.includes("organizerFilterOptions"), "AdminEventManagement must build Organizer filter options");
    assert.ok(page.includes("categoryFilterOptions"), "AdminEventManagement must build Category filter options");
    assert.ok(page.includes("secondaryFilterValue"), "AdminEventManagement must pass secondary Organizer filter to FilterBar");
    assert.ok(page.includes("handleResetAllFilters"), "AdminEventManagement must wire Clear all filter reset");
    assert.ok(page.includes("AdminCategoriesModal"), "AdminEventManagement must render AdminCategoriesModal");

    const modal = fs.readFileSync(path.join(clientSrc, "components/admin/AdminCategoriesModal.jsx"), "utf8");
    assert.ok(modal.includes("Proposed by Organizers"), "AdminCategoriesModal must display organizer category proposals");
    assert.ok(modal.includes("All &amp; Past Categories"), "AdminCategoriesModal must manage past/all categories");
    assert.ok(modal.includes("Approve Globally"), "AdminCategoriesModal must support approving proposed categories globally");
    assert.ok(modal.includes("Archive Category"), "AdminCategoriesModal must support archiving categories");
});

test("Admin Dashboard renders Active Organizers, Total Revenue, Charts, Recent Admin Actions, and System Alerts", () => {
    const dash = fs.readFileSync(path.join(clientSrc, "pages/AdminDashboard.jsx"), "utf8");
    assert.ok(dash.includes("Active Organizers"), "AdminDashboard must show Active Organizers card");
    assert.ok(dash.includes("Total Revenue"), "AdminDashboard must show Total Revenue card");
    assert.ok(dash.includes("Platform Revenue by Top Events"), "AdminDashboard must render Revenue chart");
    assert.ok(dash.includes("Event Moderation &amp; User Roles"), "AdminDashboard must render Moderation/User Roles chart");
    assert.ok(dash.includes("Recent Admin Actions"), "AdminDashboard must render Recent Admin Actions card");
    assert.ok(dash.includes("System Alerts"), "AdminDashboard must render System Alerts card");
    assert.ok(dash.includes("/admin/dashboard-overview"), "AdminDashboard must fetch authoritative overview metrics");
    assert.ok(!dash.includes("Control Center"), "AdminDashboard must remove the redundant 9-tile Control Center card");
    assert.ok(!dash.includes("NotificationPopup"), "AdminDashboard must remove duplicate Notification Bell");
    assert.ok(dash.includes("<AdminShell"), "AdminDashboard must wrap content in persistent AdminShell");
});

test("Admin Panel Refactor: persistent AdminSidebar, compact Event moderation table + preview modal, and User data table", () => {
    const sidebar = fs.readFileSync(path.join(clientSrc, "components/admin/AdminSidebar.jsx"), "utf8");
    const shell = fs.readFileSync(path.join(clientSrc, "layouts/AdminShell.jsx"), "utf8");
    const dataLayout = fs.readFileSync(path.join(clientSrc, "layouts/DataManagementLayout.jsx"), "utf8");
    const eventMgmt = fs.readFileSync(path.join(clientSrc, "pages/AdminEventManagement.jsx"), "utf8");
    const userMgmt = fs.readFileSync(path.join(clientSrc, "pages/AdminUserManagement.jsx"), "utf8");

    const expectedRoutes = [
        "/dashboard",
        "/admin/events",
        "/admin/users",
        "/admin/applications",
        "/admin/attendees",
        "/analytics",
        "/admin/permissions",
        "/admin/error-logs",
        "/admin/audit-logs",
        "/admin/settings",
    ];
    for (const route of expectedRoutes) {
        assert.ok(sidebar.includes(`"${route}"`), `AdminSidebar must include ${route}`);
    }
    assert.ok(sidebar.includes("hasPermission"), "AdminSidebar must filter links by permission");
    assert.ok(sidebar.includes("lg:sticky"), "AdminSidebar must support sticky desktop sidebar");
    assert.ok(sidebar.includes("overflow-x-auto"), "AdminSidebar must support horizontal scrollable mobile bar");
    assert.ok(shell.includes("<AdminSidebar"), "AdminShell must render AdminSidebar");
    assert.ok(dataLayout.includes("adminShell"), "DataManagementLayout must support adminShell integration");

    assert.ok(eventMgmt.includes("<table"), "AdminEventManagement must render a compact moderation table");
    assert.ok(eventMgmt.includes("getEventLocationInfo") && eventMgmt.includes("getTicketPriceRange"), "AdminEventManagement must show location mode and ticket price range");
    assert.ok(eventMgmt.includes("previewEvent") && eventMgmt.includes("Preview"), "AdminEventManagement must include Quick Preview Modal");

    assert.ok(userMgmt.includes("<AdminShell"), "AdminUserManagement must wrap content in AdminShell");
    assert.ok(userMgmt.includes("<table") && userMgmt.includes("overflow-x-auto"), "AdminUserManagement must render a dense scannable data table");
    assert.ok(userMgmt.includes("Activate") && userMgmt.includes("Suspend"), "AdminUserManagement must expose Suspend/Activate actions");
});
