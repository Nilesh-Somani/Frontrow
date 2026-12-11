/**
 * Canonical Frontend Granular Permission Catalog & Helpers
 * Mirrors server/src/config/permissions.js
 */

export const PERMISSION_DOMAINS = [
    {
        id: "events",
        domain: "Events",
        description: "Event viewing, creation, editing, deletion, platform oversight, and approval",
        keys: [
            { key: "events_view", label: "View Events" },
            { key: "events_manage", label: "Manage All Events" },
            { key: "events_create", label: "Create Events & Drafts" },
            { key: "events_edit", label: "Edit Events & Venues" },
            { key: "events_delete", label: "Delete Events" },
            { key: "events_approve", label: "Approve / Reject Events" },
        ],
    },
    {
        id: "categories",
        domain: "Categories",
        description: "Event category creation, updates, deletion, and scope review",
        keys: [
            { key: "categories_manage", label: "Review & Manage Categories" },
            { key: "categories_create", label: "Create Categories" },
            { key: "categories_edit", label: "Edit Categories" },
            { key: "categories_delete", label: "Delete Categories" },
        ],
    },
    {
        id: "bookings",
        domain: "Bookings",
        description: "Ticket checkout, personal bookings, attendee oversight, and cancellations",
        keys: [
            { key: "bookings_view", label: "View My Bookings & Tickets" },
            { key: "bookings_create", label: "Book Tickets & Checkout" },
            { key: "bookings_cancel", label: "Cancel Bookings" },
            { key: "bookings_status", label: "View Organizer Attendees" },
            { key: "bookings_manage", label: "Manage All Platform Bookings" },
        ],
    },
    {
        id: "users",
        domain: "Users",
        description: "Platform user directory, role updates, and account suspension",
        keys: [
            { key: "users_view", label: "View User Directory" },
            { key: "users_manage", label: "Manage User Roles" },
            { key: "users_edit", label: "Edit User Accounts" },
            { key: "users_delete", label: "Suspend / Restore Users" },
        ],
    },
    {
        id: "organizers",
        domain: "Organizers",
        description: "Organizer applications, onboarding, and verification",
        keys: [
            { key: "organizers_apply", label: "Apply to Become Organizer" },
            { key: "organizers_manage", label: "View Organizer Applications" },
            { key: "organizers_approve", label: "Approve / Reject Organizers" },
        ],
    },
    {
        id: "notifications",
        domain: "Notifications",
        description: "In-app notifications viewing and management",
        keys: [
            { key: "notifications_view", label: "View Notifications" },
            { key: "notifications_manage", label: "Manage & Clear Notifications" },
        ],
    },
    {
        id: "settings",
        domain: "Settings",
        description: "Manage other users' account settings (self settings require only authentication)",
        keys: [
            { key: "settings_manage", label: "Manage User Settings (Others)" },
        ],
    },
    {
        id: "analytics",
        domain: "Analytics",
        description: "Analytics dashboard and snapshot metrics access",
        keys: [
            { key: "analytics_view", label: "View Analytics Dashboard" },
        ],
    },
    {
        id: "permissions",
        domain: "Permissions",
        description: "Manage permissions of other accounts and the shared user role",
        keys: [
            { key: "permissions_manage", label: "Manage Permissions of Others" },
        ],
    },
    {
        id: "logging",
        domain: "Logging & Monitoring",
        description: "System error diagnostics and immutable audit trails",
        keys: [
            { key: "error_logs_view", label: "View Error Logs" },
            { key: "error_logs_details", label: "View Error Log Details" },
            { key: "error_logs_manage", label: "Resolve Error Logs" },
            { key: "audit_logs_view", label: "View Audit Logs" },
            { key: "audit_logs_details", label: "View Audit Log Details" },
        ],
    },
];

export const ALL_PERMISSION_KEYS = PERMISSION_DOMAINS.flatMap((d) =>
    d.keys.map((k) => k.key)
);

export const buildBaseFalse = () => {
    const map = {};
    for (const key of ALL_PERMISSION_KEYS) {
        map[key] = false;
    }
    return map;
};

export const PENDING_ORGANIZER_PERMISSIONS = {
    ...buildBaseFalse(),
    events_view: true,
    events_create: true,
    bookings_view: true,
    bookings_create: true,
    bookings_cancel: true,
    organizers_apply: true,
    notifications_view: true,
    notifications_manage: true,
};

export const DEFAULT_ROLE_PERMISSIONS = {
    user: {
        ...buildBaseFalse(),
        events_view: true,
        categories_create: true,
        bookings_view: true,
        bookings_create: true,
        bookings_cancel: true,
        organizers_apply: true,
        notifications_view: true,
        notifications_manage: true,
        analytics_view: true,
    },
    organizer: {
        ...buildBaseFalse(),
        events_view: true,
        events_create: true,
        events_edit: true,
        events_delete: true,
        categories_create: true,
        bookings_view: true,
        bookings_create: true,
        bookings_cancel: true,
        bookings_status: true,
        notifications_view: true,
        notifications_manage: true,
        analytics_view: true,
    },
    admin: {
        ...buildBaseFalse(),
        events_view: true,
        events_manage: true,
        events_approve: true,
        categories_manage: true,
        categories_create: true,
        categories_edit: true,
        categories_delete: true,
        bookings_view: true,
        bookings_cancel: true,
        bookings_manage: true,
        users_view: true,
        users_manage: true,
        users_edit: true,
        users_delete: true,
        organizers_manage: true,
        organizers_approve: true,
        notifications_view: true,
        notifications_manage: true,
        settings_manage: true,
        analytics_view: true,
        permissions_manage: true,
        error_logs_view: true,
        error_logs_details: true,
        error_logs_manage: true,
        audit_logs_view: true,
        audit_logs_details: true,
    },
};

/**
 * Checks whether a user has the required permission(s).
 * - headAdmin always has all permissions
 * - all other roles resolve via user.permissions (with role default fallback when permissions object is not attached)
 */
export const hasPermission = (user, requiredPermission) => {
    if (!user) return false;
    if (user.role === "headAdmin") return true;
    if (!requiredPermission) return true;

    const permMap =
        user.permissions && typeof user.permissions === "object"
            ? user.permissions
            : DEFAULT_ROLE_PERMISSIONS[user.role] || {};

    if (Array.isArray(requiredPermission)) {
        return requiredPermission.some((perm) => Boolean(permMap[perm]));
    }
    return Boolean(permMap[requiredPermission]);
};
