import test from "node:test";
import assert from "node:assert/strict";
import {
    QUICK_LINKS_CONFIG,
    isLinkVisible,
    hasPermission,
} from "../src/utils/footerNavigation.js";

const getVisibleLinks = (user, role) => {
    return QUICK_LINKS_CONFIG.filter((link) => isLinkVisible(link, user, role)).map((l) => l.label);
};

test("Footer: Guest visitors see only public navigation and guest auth links", () => {
    const guestLinks = getVisibleLinks(null, "guest");

    assert.deepEqual(guestLinks, [
        "Browse Events",
        "Categories",
        "Sign In",
        "Sign Up",
    ]);

    assert.ok(!guestLinks.includes("My Bookings"));
    assert.ok(!guestLinks.includes("User Profile"));
    assert.ok(!guestLinks.includes("Account Settings"));
    assert.ok(!guestLinks.includes("Become an Organizer"));
    assert.ok(!guestLinks.includes("Admin Dashboard"));
    assert.ok(!guestLinks.includes("Organizer Dashboard"));
});

test("Footer: Authenticated standard User respects shared user role permissions", () => {
    const user = { _id: "user-123", role: "user" };
    const userLinks = getVisibleLinks(user, "user");

    assert.deepEqual(userLinks, [
        "Analytics",
        "Browse Events",
        "Categories",
        "My Bookings",
        "User Profile",
        "Account Settings",
        "Become an Organizer",
    ]);

    assert.ok(!userLinks.includes("Sign In"));
    assert.ok(!userLinks.includes("Sign Up"));
    assert.ok(!userLinks.includes("Create Event"));
    assert.ok(!userLinks.includes("Admin Dashboard"));
    assert.ok(!userLinks.includes("Organizer Dashboard"));
    assert.ok(!userLinks.includes("User Management"));

    // When shared user permissions revoke bookings_view and analytics_view
    const restrictedUser = {
        _id: "user-456",
        role: "user",
        permissions: {
            bookings_view: false,
            analytics_view: false,
            settings_manage: true,
            organizers_apply: false,
        },
    };
    const restrictedLinks = getVisibleLinks(restrictedUser, "user");
    assert.ok(!restrictedLinks.includes("My Bookings"));
    assert.ok(!restrictedLinks.includes("Analytics"));
    assert.ok(!restrictedLinks.includes("Become an Organizer"));
    assert.ok(restrictedLinks.includes("Account Settings"));
});

test("Footer: Organizer sees organizer tools based on per-account permissions", () => {
    const organizer = { _id: "org-123", role: "organizer" };
    const orgLinks = getVisibleLinks(organizer, "organizer");

    assert.deepEqual(orgLinks, [
        "Organizer Dashboard",
        "Create Event",
        "Attendee Management",
        "Analytics",
        "Browse Events",
        "Categories",
        "My Bookings",
        "User Profile",
        "Account Settings",
    ]);

    assert.ok(!orgLinks.includes("Become an Organizer"));
    assert.ok(!orgLinks.includes("Sign In"));
    assert.ok(!orgLinks.includes("Admin Dashboard"));
    assert.ok(!orgLinks.includes("User Management"));

    // Organizer with events_create revoked and permissions_manage granted
    const customOrg = {
        _id: "org-999",
        role: "organizer",
        permissions: {
            events_create: false,
            bookings_status: true,
            permissions_manage: true,
            analytics_view: false,
        },
    };
    const customOrgLinks = getVisibleLinks(customOrg, "organizer");
    assert.ok(!customOrgLinks.includes("Create Event"));
    assert.ok(!customOrgLinks.includes("Analytics"));
    assert.ok(customOrgLinks.includes("Attendee Management"));
    assert.ok(customOrgLinks.includes("Permission Management"));
});

test("Footer: Admin link visibility strictly responds to assigned granular permissions", () => {
    const adminNoPerms = { _id: "adm-1", role: "admin", permissions: {} };
    const baseLinks = getVisibleLinks(adminNoPerms, "admin");

    assert.deepEqual(baseLinks, [
        "Admin Dashboard",
        "Browse Events",
        "Categories",
        "User Profile",
        "Account Settings",
    ]);

    assert.ok(!baseLinks.includes("User Management"));
    assert.ok(!baseLinks.includes("Event Management"));
    assert.ok(!baseLinks.includes("Organizer Applications"));
    assert.ok(!baseLinks.includes("Attendee Oversight"));
    assert.ok(!baseLinks.includes("Permission Management"));
    assert.ok(!baseLinks.includes("Error Logs"));
    assert.ok(!baseLinks.includes("Audit Logs"));
    assert.ok(!baseLinks.includes("Analytics"));

    // Admin with specific per-account permissions (no permissions_manage or error_logs_view)
    const partialAdmin = {
        _id: "admin-2",
        role: "admin",
        permissions: {
            users_view: true,
            events_manage: true,
            permissions_manage: false,
            error_logs_view: false,
            audit_logs_view: true,
        },
    };
    const partialAdminLinks = getVisibleLinks(partialAdmin, "admin");
    assert.ok(partialAdminLinks.includes("User Management"));
    assert.ok(partialAdminLinks.includes("Event Management"));
    assert.ok(partialAdminLinks.includes("Audit Logs"));
    assert.ok(!partialAdminLinks.includes("Permission Management"));
    assert.ok(!partialAdminLinks.includes("Error Logs"));
});

test("Footer: Head Admin always sees full management destinations unconditionally", () => {
    const headAdmin = {
        _id: "head-1",
        role: "headAdmin",
        permissions: { permissions_manage: false }, // Ignored for headAdmin
    };
    const headLinks = getVisibleLinks(headAdmin, "headAdmin");

    assert.deepEqual(headLinks, [
        "Admin Dashboard",
        "Create Event",
        "Attendee Management",
        "User Management",
        "Event Management",
        "Organizer Applications",
        "Attendee Oversight",
        "Permission Management",
        "Error Logs",
        "Audit Logs",
        "Analytics",
        "Browse Events",
        "Categories",
        "My Bookings",
        "User Profile",
        "Account Settings",
    ]);
});

test("Footer: hasPermission helper handles headAdmin and per-account / role permissions", () => {
    assert.equal(hasPermission(null, "any"), false);
    assert.equal(hasPermission({ role: "headAdmin" }, "any_permission"), true);
    assert.equal(hasPermission({ role: "headAdmin", permissions: { any: false } }, "any"), true);

    const adminPartial = {
        role: "admin",
        permissions: { users_manage: true, error_logs_view: false },
    };
    assert.equal(hasPermission(adminPartial, "users_manage"), true);
    assert.equal(hasPermission(adminPartial, "error_logs_view"), false);
    assert.equal(hasPermission(adminPartial, ["users_view", "users_manage"]), true);
    assert.equal(hasPermission(adminPartial, ["error_logs_view", "error_logs_details"]), false);
});
