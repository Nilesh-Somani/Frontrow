/**
 * Centralized Username / User ID Validation & Canonical Policy (Client Mirror)
 *
 * Rules:
 * - Allowed characters: lowercase alphanumeric [a-z0-9], single hyphens [-], single underscores [_]
 * - Length: 3 to 30 characters (inclusive)
 * - Must start and end with an alphanumeric character
 * - No consecutive separators (e.g. "--", "__", "-_", "_-")
 * - Case-insensitive canonical normalization (trim + lowercase)
 * - Non-ASCII / Unicode homoglyph injection rejected for route safety
 * - Strictly prohibits reserved usernames (application routes, system roles, sensitive endpoints)
 */

export const MIN_USERNAME_LENGTH = 3;
export const MAX_USERNAME_LENGTH = 30;

// Exact ASCII alphanumeric, hyphens, and underscores only
export const ALLOWED_CHARS_REGEX = /^[a-z0-9_-]+$/;

// Must start and end with alphanumeric character
export const BOUNDARY_REGEX = /^[a-z0-9].*[a-z0-9]$/;

// Consecutive separators
export const CONSECUTIVE_SEPARATORS_REGEX = /[-_]{2,}/;

/**
 * Reserved usernames tailored specifically to Frontrow routes, system roles, and API endpoints
 */
export const RESERVED_USERNAMES = new Set([
    // Application Frontend Routes
    "about",
    "about-project",
    "admin",
    "administrator",
    "analytics",
    "app",
    "applications",
    "architecture",
    "attendee",
    "attendees",
    "audit-log",
    "audit-logs",
    "auth",
    "billing",
    "booking",
    "bookings",
    "categories",
    "category",
    "checkout",
    "confirm",
    "contact",
    "create",
    "create-event",
    "dashboard",
    "dashboards",
    "detail",
    "details",
    "error",
    "error-log",
    "error-logs",
    "errors",
    "event",
    "events",
    "features",
    "feedback",
    "help",
    "home",
    "index",
    "legal",
    "login",
    "logout",
    "moderation",
    "mybookings",
    "my-bookings",
    "not-found",
    "notifications",
    "order",
    "orders",
    "organization",
    "organizer",
    "organizer-application",
    "organizers",
    "password",
    "payment",
    "payments",
    "permission",
    "permissions",
    "preferences",
    "privacy",
    "profile",
    "profiles",
    "public",
    "refund",
    "register",
    "reviews",
    "root",
    "search",
    "security",
    "session",
    "sessions",
    "setting",
    "settings",
    "signin",
    "signout",
    "signup",
    "status",
    "subscribe",
    "support",
    "system",
    "terms",
    "ticket",
    "tickets",
    "user",
    "users",
    "venue",
    "venues",

    // Backend API & Service Endpoints
    "api",
    "assets",
    "currency",
    "cron",
    "download",
    "event-draft",
    "health",
    "media",
    "metrics",
    "oauth",
    "ping",
    "razorpay",
    "socket",
    "ssl",
    "static",
    "status",
    "telemetry",
    "upload",
    "uploads",
    "webhook",
    "webhooks",
    "ws",

    // System, Role & Security Identifiers
    "anonymous",
    "bot",
    "crawler",
    "demo",
    "frontrow",
    "false",
    "guest",
    "headadmin",
    "master",
    "me",
    "moderator",
    "null",
    "official",
    "owner",
    "private",
    "self",
    "staff",
    "subadmin",
    "superuser",
    "team",
    "test",
    "true",
    "undefined",
    "void",
]);

/**
 * Normalizes username to canonical form: trimmed and lowercased
 * @param {string} raw - Raw username input
 * @returns {string} Normalized username
 */
export const normalizeUsername = (raw) => {
    if (typeof raw !== "string") return "";
    return raw.trim().toLowerCase();
};

/**
 * Validates a username against Frontrow canonical policy
 * @param {string} raw - Raw username input
 * @returns {{ isValid: boolean, error?: string, normalized: string, isReserved?: boolean }}
 */
export const validateUsername = (raw) => {
    if (!raw || typeof raw !== "string") {
        return {
            isValid: false,
            error: "Username is required",
            normalized: "",
        };
    }

    const trimmed = raw.trim();

    // Check for non-ASCII characters or illegal spaces
    if (!/^[\x20-\x7E]+$/.test(trimmed)) {
        return {
            isValid: false,
            error: "Username can only contain standard Latin letters, numbers, hyphens, and underscores",
            normalized: trimmed.toLowerCase(),
        };
    }

    const normalized = trimmed.toLowerCase();

    // Length check
    if (normalized.length < MIN_USERNAME_LENGTH) {
        return {
            isValid: false,
            error: `Username must be at least ${MIN_USERNAME_LENGTH} characters`,
            normalized,
        };
    }

    if (normalized.length > MAX_USERNAME_LENGTH) {
        return {
            isValid: false,
            error: `Username cannot exceed ${MAX_USERNAME_LENGTH} characters`,
            normalized,
        };
    }

    // Character set check
    if (!ALLOWED_CHARS_REGEX.test(normalized)) {
        return {
            isValid: false,
            error: "Username can only contain lowercase letters, numbers, hyphens, and underscores",
            normalized,
        };
    }

    // Boundary check (first and last character must be alphanumeric)
    if (!BOUNDARY_REGEX.test(normalized)) {
        return {
            isValid: false,
            error: "Username must start and end with a letter or number",
            normalized,
        };
    }

    // Consecutive separator check
    if (CONSECUTIVE_SEPARATORS_REGEX.test(normalized)) {
        return {
            isValid: false,
            error: "Username cannot contain consecutive hyphens or underscores",
            normalized,
        };
    }

    // Reserved identifier check
    if (RESERVED_USERNAMES.has(normalized)) {
        return {
            isValid: false,
            error: "This username is reserved by the system",
            normalized,
            isReserved: true,
        };
    }

    return {
        isValid: true,
        error: null,
        normalized,
    };
};
