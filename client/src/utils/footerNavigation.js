import { hasPermission } from "./permissions.js";

export { hasPermission };

/**
 * Canonical Footer Navigation Configuration with Role & Permission Declarations
 */
export const QUICK_LINKS_CONFIG = [
    // Organizer & Admin primary entries
    {
        label: "Admin Dashboard",
        value: "/dashboard",
        allowedRoles: ["admin", "headAdmin"],
    },
    {
        label: "Organizer Dashboard",
        value: "/dashboard",
        allowedRoles: ["organizer"],
    },
    {
        label: "Create Event",
        value: "/create-event",
        allowedRoles: ["user", "organizer", "admin", "headAdmin"],
        requiredPermission: "events_create",
    },
    {
        label: "Attendee Management",
        value: "/attendees",
        allowedRoles: ["organizer", "admin", "headAdmin"],
        requiredPermission: ["bookings_status", "bookings_manage"],
    },
    // Admin / Granular Management entries (permission-checked for all non-headAdmin accounts)
    {
        label: "User Management",
        value: "/admin/users",
        allowedRoles: ["user", "organizer", "admin", "headAdmin"],
        requiredPermission: ["users_manage", "users_view"],
    },
    {
        label: "Event Management",
        value: "/admin/events",
        allowedRoles: ["user", "organizer", "admin", "headAdmin"],
        requiredPermission: ["events_manage", "events_approve"],
    },
    {
        label: "Organizer Applications",
        value: "/admin/applications",
        allowedRoles: ["user", "organizer", "admin", "headAdmin"],
        requiredPermission: ["organizers_manage", "organizers_approve"],
    },
    {
        label: "Attendee Oversight",
        value: "/admin/attendees",
        allowedRoles: ["user", "organizer", "admin", "headAdmin"],
        requiredPermission: "bookings_manage",
    },
    {
        label: "Permission Management",
        value: "/admin/permissions",
        allowedRoles: ["user", "organizer", "admin", "headAdmin"],
        requiredPermission: "permissions_manage",
    },
    {
        label: "Error Logs",
        value: "/admin/error-logs",
        allowedRoles: ["user", "organizer", "admin", "headAdmin"],
        requiredPermission: "error_logs_view",
    },
    {
        label: "Audit Logs",
        value: "/admin/audit-logs",
        allowedRoles: ["user", "organizer", "admin", "headAdmin"],
        requiredPermission: "audit_logs_view",
    },
    // Analytics (permission-aware across all authenticated roles)
    {
        label: "Analytics",
        value: "/analytics",
        allowedRoles: ["user", "organizer", "admin", "headAdmin"],
        requiredPermission: "analytics_view",
    },
    // Public / General entries
    {
        label: "Browse Events",
        value: "/events",
    },
    {
        label: "Categories",
        value: "/categories",
    },
    // User-specific entries
    {
        label: "My Bookings",
        value: "/mybookings",
        allowedRoles: ["user", "organizer", "admin", "headAdmin"],
        requiredPermission: "bookings_view",
    },
    {
        label: "User Profile",
        value: "/profile",
        allowedRoles: ["user", "organizer", "admin", "headAdmin"],
    },
    {
        label: "Account Settings",
        value: "/settings",
        allowedRoles: ["user", "organizer", "admin", "headAdmin"],
    },
    {
        label: "Become an Organizer",
        value: "/organizer-application",
        allowedRoles: ["user", "organizer"],
        requiredPermission: "organizers_apply",
    },
    // Guest-only entries
    {
        label: "Sign In",
        value: "/auth",
        allowedRoles: ["guest"],
    },
    {
        label: "Sign Up",
        value: "/auth/signup",
        allowedRoles: ["guest"],
    },
];

/**
 * Evaluates link visibility based on authenticated role and permissions.
 */
export const isLinkVisible = (link, user, role) => {
    const activeRole = role || "guest";

    // 1. Role authorization check
    if (link.allowedRoles) {
        const isHeadAdmin = activeRole === "headAdmin";
        const hasDirectRole = link.allowedRoles.includes(activeRole);
        const matchesHeadAdmin = isHeadAdmin && link.allowedRoles.includes("admin");

        if (!hasDirectRole && !matchesHeadAdmin) {
            return false;
        }
    }

    // 2. Permission check for any non-guest link requiring a permission
    if (link.requiredPermission && !hasPermission(user, link.requiredPermission)) {
        return false;
    }

    return true;
};

const GENERIC_SOCIAL_ROOTS = new Set([
    "facebook.com",
    "www.facebook.com",
    "twitter.com",
    "www.twitter.com",
    "x.com",
    "www.x.com",
    "instagram.com",
    "www.instagram.com",
    "linkedin.com",
    "www.linkedin.com",
]);

/**
 * Returns true only when a configured social URL is non-empty and points to a real profile/page
 * rather than a generic placeholder root domain.
 */
export const isConfiguredSocialUrl = (href) => {
    if (typeof href !== "string") return false;
    const trimmed = href.trim();
    if (!trimmed) return false;
    try {
        const parsed = new URL(trimmed);
        if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return false;
        const host = parsed.hostname.toLowerCase();
        const pathname = parsed.pathname.replace(/\/+$/, "");
        if (GENERIC_SOCIAL_ROOTS.has(host) && !pathname && !parsed.search) {
            return false;
        }
        return true;
    } catch {
        return false;
    }
};
