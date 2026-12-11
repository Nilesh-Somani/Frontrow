const EVENT_FILTER_PREFIXES = new Set([
    "search",
    "category",
    "tag",
    "location",
    "date",
    "sortBy",
    "sort",
    "order",
    "page",
    "view",
    "section",
    "myEvents",
    "allEvents",
    "filter",
]);

/**
 * Centralized Route Title Registry.
 * Maps application paths to canonical human-readable page titles.
 */
export function getRouteDefaultTitle(pathname) {
    if (!pathname || pathname === "/" || pathname.startsWith("/section/")) {
        return "Frontrow - Online Event Booking";
    }

    const cleanPath = pathname.replace(/\/+$/, "") || "/";

    if (cleanPath.startsWith("/events/detail/") || /^\/events\/(?:.+--)?[a-f0-9]{24}$/i.test(cleanPath)) {
        return "Event Details";
    }
    if (cleanPath.startsWith("/events/")) {
        const subSegments = cleanPath.slice("/events/".length).split("/").filter(Boolean);
        const firstSegment = subSegments[0] || "";
        if (subSegments.length === 1 && !EVENT_FILTER_PREFIXES.has(firstSegment)) {
            return "Event Details";
        }
        return "Events";
    }
    if (cleanPath === "/events") {
        return "Events";
    }
    if (cleanPath === "/categories" || cleanPath.startsWith("/categories/")) {
        return "Categories";
    }
    if (cleanPath.startsWith("/booking/")) {
        return "Book Tickets";
    }
    if (cleanPath.startsWith("/mybookings") || cleanPath.startsWith("/my-bookings")) {
        return "My Bookings";
    }
    if (cleanPath === "/profile" || cleanPath.startsWith("/profile/section/")) {
        return "Profile";
    }
    if (cleanPath.startsWith("/profile/") || cleanPath.startsWith("/users/profile/")) {
        return "User Profile";
    }
    if (cleanPath === "/settings" || cleanPath.startsWith("/settings/")) {
        return "Settings";
    }
    if (cleanPath === "/auth" || cleanPath.startsWith("/auth/")) {
        if (cleanPath.includes("/oauth/")) return "Completing Sign In";
        if (cleanPath.includes("signup")) return "Sign Up";
        if (cleanPath.includes("2fa")) return "Two-Factor Verification";
        return "Sign In";
    }
    if (cleanPath === "/organizer-application" || cleanPath.startsWith("/organizer-application/")) {
        return "Become an Organizer";
    }
    if (cleanPath === "/create-event" || cleanPath.startsWith("/create-event/")) {
        return "Create Event";
    }
    if (cleanPath === "/attendees" || cleanPath.startsWith("/attendees/")) {
        return "Attendee Management";
    }
    if (cleanPath === "/verify-ticket" || cleanPath.startsWith("/verify-ticket/")) {
        return "Ticket Verifier";
    }
    if (cleanPath === "/admin/users" || cleanPath.startsWith("/admin/users/")) {
        return "User Management";
    }
    if (cleanPath === "/admin/permissions" || cleanPath.startsWith("/admin/permissions/")) {
        return "Permission Management";
    }
    if (cleanPath === "/admin/events" || cleanPath.startsWith("/admin/events/")) {
        return "Event Management";
    }
    if (cleanPath === "/admin/applications" || cleanPath.startsWith("/admin/applications/")) {
        return "Organizer Applications";
    }
    if (cleanPath === "/admin/attendees" || cleanPath.startsWith("/admin/attendees/")) {
        return "Attendee Oversight";
    }
    if (cleanPath.startsWith("/admin/error-logs")) {
        return "Error Logs";
    }
    if (cleanPath.startsWith("/admin/audit-logs")) {
        return "Audit Logs";
    }
    if (
        cleanPath === "/admin/settings" ||
        cleanPath.startsWith("/admin/settings/") ||
        cleanPath === "/admin/website-settings" ||
        cleanPath.startsWith("/admin/website-settings/")
    ) {
        return "Website Settings";
    }
    if (cleanPath === "/dashboard" || cleanPath.startsWith("/dashboard/")) {
        return "Dashboard";
    }
    if (cleanPath === "/analytics" || cleanPath.startsWith("/analytics/")) {
        return "Analytics";
    }
    if (cleanPath === "/privacy" || cleanPath.startsWith("/privacy/")) {
        return "Privacy Policy";
    }
    if (cleanPath === "/terms" || cleanPath.startsWith("/terms/")) {
        return "Terms of Service";
    }
    if (cleanPath === "/refund" || cleanPath.startsWith("/refund/")) {
        return "Refund Policy";
    }
    if (cleanPath === "/about-project" || cleanPath.startsWith("/about-project/")) {
        return "About Project";
    }
    if (cleanPath === "/features" || cleanPath.startsWith("/features/")) {
        return "Features";
    }
    if (cleanPath === "/architecture" || cleanPath.startsWith("/architecture/")) {
        return "System Architecture";
    }

    return "Page Not Found";
}

export default getRouteDefaultTitle;
