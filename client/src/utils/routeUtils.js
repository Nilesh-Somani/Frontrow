/**
 * Central route builder and parser for clean, semantic path-based URLs.
 * Eliminates ?, #, and = from first-party application routing.
 */

/**
 * Safely encodes a path segment value.
 */
export function encodeSegment(val) {
    if (val === undefined || val === null) return "";
    return encodeURIComponent(String(val).trim());
}

/**
 * Safely decodes a path segment value.
 */
export function decodeSegment(val) {
    if (!val) return "";
    try {
        return decodeURIComponent(val);
    } catch {
        return val;
    }
}

/**
 * Parses semantic path-based event filters from a URL pathname.
 * Also parses legacy query string / hash if present for backward compatibility.
 * Example path: /events/search/rock/category/music/tag/live/sortBy/popular/page/2
 */
export function parseEventUrl(pathname = "", searchStr = "", hashStr = "") {
    const filters = {};

    // 1. Parse path segments
    let path = pathname.replace(/^\/events\/?/, "");
    path = path.replace(/^filter\/?/, "");

    if (path) {
        const segments = path.split("/").filter(Boolean);
        for (let i = 0; i < segments.length; i++) {
            const key = segments[i];

            if (key === "search" && i + 1 < segments.length) {
                filters.search = decodeSegment(segments[++i]);
            } else if (key === "category" && i + 1 < segments.length) {
                filters.category = decodeSegment(segments[++i]);
            } else if (key === "tag" && i + 1 < segments.length) {
                filters.tag = decodeSegment(segments[++i]);
            } else if (key === "location" && i + 1 < segments.length) {
                filters.location = decodeSegment(segments[++i]);
            } else if ((key === "sort" || key === "sortBy") && i + 1 < segments.length) {
                filters.sortBy = decodeSegment(segments[++i]);
            } else if (key === "order" && i + 1 < segments.length) {
                filters.order = decodeSegment(segments[++i]);
            } else if (key === "page" && i + 1 < segments.length) {
                const p = parseInt(segments[++i], 10);
                if (!isNaN(p) && p > 1) filters.page = p;
            } else if (key === "view" && i + 1 < segments.length) {
                filters.view = decodeSegment(segments[++i]);
            } else if (key === "section" && i + 1 < segments.length) {
                filters.section = decodeSegment(segments[++i]);
            } else if (key === "myEvents") {
                if (i + 1 < segments.length && (segments[i + 1] === "true" || segments[i + 1] === "1")) {
                    filters.myEvents = true;
                    i++;
                } else {
                    filters.myEvents = true;
                }
            } else if (key === "allEvents") {
                if (i + 1 < segments.length && (segments[i + 1] === "true" || segments[i + 1] === "1")) {
                    filters.allEvents = true;
                    i++;
                } else {
                    filters.allEvents = true;
                }
            } else if (key === "date") {
                // Supports: /date/from/:dateFrom/to/:dateTo, /date/to/:dateTo, /date/:dateFrom/to/:dateTo, or /date/:dateFrom
                if (i + 1 < segments.length && segments[i + 1] === "from") {
                    i += 2;
                    if (i < segments.length) filters.dateFrom = decodeSegment(segments[i]);
                    if (i + 1 < segments.length && segments[i + 1] === "to") {
                        i += 2;
                        if (i < segments.length) filters.dateTo = decodeSegment(segments[i]);
                    }
                } else if (i + 1 < segments.length && segments[i + 1] === "to") {
                    i += 2;
                    if (i < segments.length) filters.dateTo = decodeSegment(segments[i]);
                } else if (i + 1 < segments.length) {
                    filters.dateFrom = decodeSegment(segments[++i]);
                    if (i + 1 < segments.length && segments[i + 1] === "to") {
                        i += 2;
                        if (i < segments.length) filters.dateTo = decodeSegment(segments[i]);
                    }
                }
            }
        }
    }

    // 2. Backward compatibility: if query string exists (?search=...&category=...)
    if (searchStr && searchStr.length > 1) {
        try {
            const sp = new URLSearchParams(searchStr);
            if (sp.get("search") && !filters.search) filters.search = sp.get("search");
            if (sp.get("category") && !filters.category) filters.category = sp.get("category");
            if (sp.get("tag") && !filters.tag) filters.tag = sp.get("tag");
            if (sp.get("location") && !filters.location) filters.location = sp.get("location");
            if (sp.get("dateFrom") && !filters.dateFrom) filters.dateFrom = sp.get("dateFrom");
            if (sp.get("dateTo") && !filters.dateTo) filters.dateTo = sp.get("dateTo");
            if (sp.get("sortBy") && !filters.sortBy) filters.sortBy = sp.get("sortBy");
            if (sp.get("order") && !filters.order) filters.order = sp.get("order");
            if (sp.get("page") && !filters.page) filters.page = Number(sp.get("page")) || 1;
            if (sp.get("myEvents") === "true") filters.myEvents = true;
            if (sp.get("allEvents") === "true") filters.allEvents = true;
        } catch {
            // ignore malformed query strings
        }
    }

    // 3. Ensure non-default order always has an explicit sortBy (defaults to "date")
    if (filters.order && filters.order !== "asc" && !filters.sortBy) {
        filters.sortBy = "date";
    }

    // 4. Backward compatibility: if hash exists (#upcoming)
    if (hashStr && hashStr.length > 1 && !filters.section) {
        filters.section = hashStr.replace(/^#/, "");
    }

    return filters;
}

/**
 * Builds a clean semantic path URL for Events.
 * Example output: /events/search/rock/category/music/tag/live/sortBy/popular/page/2
 */
export function buildEventUrl(filters = {}, basePath = "/events") {
    const parts = [];

    if (filters.search && filters.search.trim()) {
        parts.push("search", encodeSegment(filters.search));
    }

    if (filters.category && filters.category !== "all" && filters.category !== "All") {
        parts.push("category", encodeSegment(filters.category));
    }

    if (filters.tag && filters.tag !== "all" && filters.tag !== "All") {
        parts.push("tag", encodeSegment(filters.tag));
    }

    if (filters.location && filters.location.trim()) {
        parts.push("location", encodeSegment(filters.location));
    }

    if (filters.dateFrom && filters.dateTo) {
        parts.push("date", "from", encodeSegment(filters.dateFrom), "to", encodeSegment(filters.dateTo));
    } else if (filters.dateFrom) {
        parts.push("date", "from", encodeSegment(filters.dateFrom));
    } else if (filters.dateTo) {
        parts.push("date", "to", encodeSegment(filters.dateTo));
    }

    const hasNonDefaultOrder = Boolean(filters.order && filters.order !== "asc");
    const effectiveSortBy =
        filters.sortBy && filters.sortBy !== "default"
            ? filters.sortBy
            : hasNonDefaultOrder
            ? "date"
            : null;

    if (effectiveSortBy && (effectiveSortBy !== "date" || hasNonDefaultOrder)) {
        parts.push("sortBy", encodeSegment(effectiveSortBy));
    }

    if (hasNonDefaultOrder) {
        parts.push("order", encodeSegment(filters.order));
    }

    if (filters.page && Number(filters.page) > 1) {
        parts.push("page", String(filters.page));
    }

    if (filters.view && filters.view !== "grid") {
        parts.push("view", encodeSegment(filters.view));
    }

    if (filters.myEvents === true) {
        parts.push("myEvents", "true");
    }

    if (filters.allEvents === true) {
        parts.push("allEvents", "true");
    }

    if (filters.section && filters.section !== "upcoming") {
        parts.push("section", encodeSegment(filters.section));
    }

    if (parts.length === 0) {
        return basePath;
    }

    return `${basePath}/${parts.join("/")}`;
}

/**
 * Converts an arbitrary event title or string into a URL-safe kebab-case slug.
 *
 * @param {string} value
 * @returns {string}
 */
export function slugifyEventTitle(value = "") {
    return String(value)
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "");
}

/**
 * Builds a canonical event detail URL combining the human-readable slug and database ID
 * (`/events/<slug>--<id>`) so duplicate event titles never collide while keeping URLs readable.
 * Falls back to `/events/<id>` or `/events/<slug>` if only one identifier is available.
 *
 * @param {object|string} eventOrId - Event object ({ _id, id, slug, title }) or raw event ID string.
 * @param {string} [slugOverride] - Optional explicit slug when passing raw ID as first argument.
 * @returns {string}
 */
export function buildEventDetailUrl(eventOrId, slugOverride = "") {
    if (!eventOrId) {
        return slugOverride ? `/events/${encodeSegment(slugOverride)}` : "/events";
    }

    const isObj = typeof eventOrId === "object" && eventOrId !== null;
    const rawId = isObj ? (eventOrId._id || eventOrId.id || "") : String(eventOrId);
    const id = String(rawId).trim();

    let rawSlug = isObj
        ? (slugOverride || eventOrId.slug || slugifyEventTitle(eventOrId.title || ""))
        : (slugOverride || "");
    rawSlug = String(rawSlug).trim();

    if (id && rawSlug.endsWith(`--${id}`)) {
        rawSlug = rawSlug.slice(0, -(id.length + 2));
    }

    if (id && rawSlug && rawSlug !== id) {
        return `/events/${encodeSegment(`${rawSlug}--${id}`)}`;
    }
    if (id) {
        return `/events/${encodeSegment(id)}`;
    }
    if (rawSlug) {
        return `/events/${encodeSegment(rawSlug)}`;
    }
    return "/events";
}

/**
 * Extracts the 24-hex ObjectId from a composite `<slug>--<id>` or raw event route segment.
 *
 * @param {string} [segment]
 * @returns {string}
 */
export function extractEventIdFromSegment(segment = "") {
    const decoded = decodeSegment(String(segment || "").trim());
    const match = decoded.match(/^.+--([a-f0-9]{24})$/i);
    return match ? match[1] : decoded;
}

/**
 * Helper to build a section URL.
 * Example: buildSectionUrl('/settings', 'security') -> '/settings/section/security'
 * Example: buildSectionUrl('/settings', '') -> '/settings'
 */
export function buildSectionUrl(basePath, sectionName) {
    if (!sectionName) return basePath;
    const cleanBase = basePath.replace(/\/+$/, "");
    return `${cleanBase}/section/${encodeSegment(sectionName)}`;
}

/**
 * Helper to extract section name from any path.
 * Matches: .../section/:sectionName
 */
export function parseSectionFromPath(pathname = "") {
    const match = pathname.match(/\/section\/([^/?#]+)/);
    return match ? decodeSegment(match[1]) : null;
}

/**
 * Builds a clean semantic path URL for My Bookings.
 * Example: buildBookingUrl({ status: 'confirmed' }) -> '/mybookings/status/confirmed'
 * Example: buildBookingUrl({ status: 'all' }) -> '/mybookings'
 * Example: buildBookingUrl({}) -> '/mybookings'
 */
export function buildBookingUrl(filters = {}, basePath = "/mybookings") {
    const parts = [];

    if (filters.status && filters.status !== "all" && filters.status !== "All") {
        parts.push("status", encodeSegment(filters.status.toLowerCase()));
    }

    if (filters.search && filters.search.trim()) {
        parts.push("search", encodeSegment(filters.search));
    }

    if (filters.eventMode && filters.eventMode !== "all") {
        parts.push("mode", encodeSegment(filters.eventMode.toLowerCase()));
    }

    if (filters.category && filters.category !== "all") {
        parts.push("category", encodeSegment(filters.category));
    }

    if (filters.dateFrom && filters.dateTo) {
        parts.push("date", "from", encodeSegment(filters.dateFrom), "to", encodeSegment(filters.dateTo));
    } else if (filters.dateFrom) {
        parts.push("date", "from", encodeSegment(filters.dateFrom));
    } else if (filters.dateTo) {
        parts.push("date", "to", encodeSegment(filters.dateTo));
    }

    if (filters.sortBy && filters.sortBy !== "newest") {
        parts.push("sortBy", encodeSegment(filters.sortBy));
    }

    if (filters.page && Number(filters.page) > 1) {
        parts.push("page", String(filters.page));
    }

    if (parts.length === 0) {
        return basePath;
    }

    return `${basePath}/${parts.join("/")}`;
}

/**
 * Parses semantic path-based booking filters from a URL pathname.
 * Also parses legacy query strings for backward compatibility.
 */
export function parseBookingUrl(pathname = "", searchStr = "") {
    const filters = {
        status: "all",
        sortBy: "newest",
        search: "",
        eventMode: "all",
        category: "all",
        dateFrom: "",
        dateTo: "",
    };

    const cleanPath = pathname.replace(/^\/(?:my-bookings|mybookings)\/?/, "");
    if (cleanPath) {
        const segments = cleanPath.split("/").filter(Boolean);
        for (let i = 0; i < segments.length; i++) {
            const key = segments[i];
            if (key === "status" && i + 1 < segments.length) {
                filters.status = decodeSegment(segments[++i]).toLowerCase();
            } else if (key === "search" && i + 1 < segments.length) {
                filters.search = decodeSegment(segments[++i]);
            } else if (key === "mode" && i + 1 < segments.length) {
                filters.eventMode = decodeSegment(segments[++i]).toLowerCase();
            } else if (key === "category" && i + 1 < segments.length) {
                filters.category = decodeSegment(segments[++i]);
            } else if (key === "date") {
                if (i + 1 < segments.length && segments[i + 1] === "from") {
                    i += 2;
                    if (i < segments.length) filters.dateFrom = decodeSegment(segments[i]);
                    if (i + 1 < segments.length && segments[i + 1] === "to") {
                        i += 2;
                        if (i < segments.length) filters.dateTo = decodeSegment(segments[i]);
                    }
                } else if (i + 1 < segments.length && segments[i + 1] === "to") {
                    i += 2;
                    if (i < segments.length) filters.dateTo = decodeSegment(segments[i]);
                } else if (i + 1 < segments.length) {
                    filters.dateFrom = decodeSegment(segments[++i]);
                    if (i + 1 < segments.length && segments[i + 1] === "to") {
                        i += 2;
                        if (i < segments.length) filters.dateTo = decodeSegment(segments[i]);
                    }
                }
            } else if ((key === "sort" || key === "sortBy") && i + 1 < segments.length) {
                filters.sortBy = decodeSegment(segments[++i]);
            } else if (key === "page" && i + 1 < segments.length) {
                const p = parseInt(segments[++i], 10);
                if (!isNaN(p) && p > 1) filters.page = p;
            }
        }
    }

    // Backward compatibility for legacy query string
    if (searchStr && searchStr.length > 1) {
        try {
            const sp = new URLSearchParams(searchStr);
            if (sp.get("status")) filters.status = sp.get("status").toLowerCase();
            if (sp.get("search")) filters.search = sp.get("search");
            if (sp.get("mode")) filters.eventMode = sp.get("mode").toLowerCase();
            if (sp.get("category")) filters.category = sp.get("category");
            if (sp.get("dateFrom")) filters.dateFrom = sp.get("dateFrom");
            if (sp.get("dateTo")) filters.dateTo = sp.get("dateTo");
            if (sp.get("sortBy")) filters.sortBy = sp.get("sortBy");
            if (sp.get("page")) filters.page = Number(sp.get("page")) || 1;
        } catch {
            // ignore malformed query strings
        }
    }

    return filters;
}

/**
 * Builds a clean semantic path URL for public user profiles.
 * Example: buildUserProfileUrl('user_123') -> '/profile/user_123'
 * Example: buildUserProfileUrl() -> '/profile'
 */
export function buildUserProfileUrl(identifier) {
    if (!identifier) return "/profile";
    const id = typeof identifier === "object" ? (identifier.userId || identifier._id) : identifier;
    if (!id) return "/profile";
    return `/profile/${encodeSegment(String(id))}`;
}

const ALLOWED_LOG_PAGE_LIMITS = [10, 20, 30, 50];

function normalizeLogLimit(val) {
    const n = parseInt(val, 10);
    return ALLOWED_LOG_PAGE_LIMITS.includes(n) ? n : 20;
}

function normalizeMarkedFilter(val) {
    const m = String(val || "").trim().toLowerCase();
    if (m === "true" || m === "false") return m;
    return "all";
}

/**
 * Builds a clean semantic path URL for Error Logs without ?, #, or =.
 * Example: /admin/error-logs/severity/error/status/unresolved/page/2
 */
export function buildErrorLogsUrl(filters = {}, basePath = "/admin/error-logs") {
    if (filters.detailId) {
        return `${basePath}/detail/${encodeSegment(filters.detailId)}`;
    }

    const parts = [];

    if (filters.status && filters.status !== "all") {
        parts.push("status", encodeSegment(filters.status.toLowerCase()));
    }
    if (filters.severity && filters.severity !== "all") {
        parts.push("severity", encodeSegment(filters.severity.toLowerCase()));
    }
    const marked = normalizeMarkedFilter(filters.marked);
    if (marked !== "all") {
        parts.push("marked", encodeSegment(marked));
    }
    if (filters.search && filters.search.trim()) {
        parts.push("search", encodeSegment(filters.search.trim()));
    }
    if (filters.dateFrom) {
        parts.push("dateFrom", encodeSegment(filters.dateFrom));
    }
    if (filters.dateTo) {
        parts.push("dateTo", encodeSegment(filters.dateTo));
    }
    if (filters.sortBy && filters.sortBy !== "newest") {
        parts.push("sortBy", encodeSegment(filters.sortBy));
    }
    const limit = filters.limit !== undefined ? normalizeLogLimit(filters.limit) : 20;
    if (limit !== 20) {
        parts.push("limit", String(limit));
    }
    if (filters.page && Number(filters.page) > 1) {
        parts.push("page", String(filters.page));
    }

    if (parts.length === 0) return basePath;
    return `${basePath}/${parts.join("/")}`;
}

/**
 * Parses semantic path-based Error Logs filters from a URL pathname.
 */
export function parseErrorLogsUrl(pathname = "", searchStr = "") {
    const filters = {
        status: "all",
        severity: "all",
        marked: "all",
        search: "",
        dateFrom: "",
        dateTo: "",
        sortBy: "newest",
        limit: 20,
        page: 1,
        detailId: null,
    };

    const cleanPath = pathname.replace(/^\/admin\/error-logs\/?/, "");
    if (cleanPath) {
        const segments = cleanPath.split("/").filter(Boolean);
        for (let i = 0; i < segments.length; i++) {
            const key = segments[i];
            if (key === "detail" && i + 1 < segments.length) {
                filters.detailId = decodeSegment(segments[++i]);
            } else if (key === "status" && i + 1 < segments.length) {
                filters.status = decodeSegment(segments[++i]).toLowerCase();
            } else if (key === "severity" && i + 1 < segments.length) {
                filters.severity = decodeSegment(segments[++i]).toLowerCase();
            } else if (key === "marked" && i + 1 < segments.length) {
                filters.marked = normalizeMarkedFilter(decodeSegment(segments[++i]));
            } else if (key === "search" && i + 1 < segments.length) {
                filters.search = decodeSegment(segments[++i]);
            } else if (key === "dateFrom" && i + 1 < segments.length) {
                filters.dateFrom = decodeSegment(segments[++i]);
            } else if (key === "dateTo" && i + 1 < segments.length) {
                filters.dateTo = decodeSegment(segments[++i]);
            } else if ((key === "sortBy" || key === "sort") && i + 1 < segments.length) {
                filters.sortBy = decodeSegment(segments[++i]);
            } else if (key === "limit" && i + 1 < segments.length) {
                filters.limit = normalizeLogLimit(decodeSegment(segments[++i]));
            } else if (key === "page" && i + 1 < segments.length) {
                const p = parseInt(segments[++i], 10);
                if (!isNaN(p) && p > 1) filters.page = p;
            }
        }
    }

    // Backward compatibility for legacy query string
    if (searchStr && searchStr.length > 1) {
        try {
            const sp = new URLSearchParams(searchStr);
            if (sp.get("status")) filters.status = sp.get("status").toLowerCase();
            if (sp.get("severity")) filters.severity = sp.get("severity").toLowerCase();
            if (sp.get("marked")) filters.marked = normalizeMarkedFilter(sp.get("marked"));
            if (sp.get("search")) filters.search = sp.get("search");
            if (sp.get("dateFrom")) filters.dateFrom = sp.get("dateFrom");
            if (sp.get("dateTo")) filters.dateTo = sp.get("dateTo");
            if (sp.get("sortBy")) filters.sortBy = sp.get("sortBy");
            if (sp.get("limit")) filters.limit = normalizeLogLimit(sp.get("limit"));
            if (sp.get("page")) filters.page = Number(sp.get("page")) || 1;
            if (sp.get("id")) filters.detailId = sp.get("id");
        } catch {
            // ignore malformed query strings
        }
    }

    return filters;
}

/**
 * Builds a clean semantic path URL for Audit Logs without ?, #, or =.
 * Example: /admin/audit-logs/action/ROLE_CHANGE/page/2
 */
export function buildAuditLogsUrl(filters = {}, basePath = "/admin/audit-logs") {
    if (filters.detailId) {
        return `${basePath}/detail/${encodeSegment(filters.detailId)}`;
    }

    const parts = [];

    if (filters.action && filters.action !== "all") {
        parts.push("action", encodeSegment(filters.action));
    }
    if (filters.resource && filters.resource !== "all") {
        parts.push("resource", encodeSegment(filters.resource));
    }
    if (filters.status && filters.status !== "all") {
        parts.push("status", encodeSegment(filters.status.toLowerCase()));
    }
    const marked = normalizeMarkedFilter(filters.marked);
    if (marked !== "all") {
        parts.push("marked", encodeSegment(marked));
    }
    if (filters.search && filters.search.trim()) {
        parts.push("search", encodeSegment(filters.search.trim()));
    }
    if (filters.dateFrom) {
        parts.push("dateFrom", encodeSegment(filters.dateFrom));
    }
    if (filters.dateTo) {
        parts.push("dateTo", encodeSegment(filters.dateTo));
    }
    if (filters.sortBy && filters.sortBy !== "newest") {
        parts.push("sortBy", encodeSegment(filters.sortBy));
    }
    const limit = filters.limit !== undefined ? normalizeLogLimit(filters.limit) : 20;
    if (limit !== 20) {
        parts.push("limit", String(limit));
    }
    if (filters.page && Number(filters.page) > 1) {
        parts.push("page", String(filters.page));
    }

    if (parts.length === 0) return basePath;
    return `${basePath}/${parts.join("/")}`;
}

/**
 * Parses semantic path-based Audit Logs filters from a URL pathname.
 */
export function parseAuditLogsUrl(pathname = "", searchStr = "") {
    const filters = {
        action: "all",
        resource: "all",
        status: "all",
        marked: "all",
        search: "",
        dateFrom: "",
        dateTo: "",
        sortBy: "newest",
        limit: 20,
        page: 1,
        detailId: null,
    };

    const cleanPath = pathname.replace(/^\/admin\/audit-logs\/?/, "");
    if (cleanPath) {
        const segments = cleanPath.split("/").filter(Boolean);
        for (let i = 0; i < segments.length; i++) {
            const key = segments[i];
            if (key === "detail" && i + 1 < segments.length) {
                filters.detailId = decodeSegment(segments[++i]);
            } else if (key === "action" && i + 1 < segments.length) {
                filters.action = decodeSegment(segments[++i]);
            } else if (key === "resource" && i + 1 < segments.length) {
                filters.resource = decodeSegment(segments[++i]);
            } else if (key === "status" && i + 1 < segments.length) {
                filters.status = decodeSegment(segments[++i]).toLowerCase();
            } else if (key === "marked" && i + 1 < segments.length) {
                filters.marked = normalizeMarkedFilter(decodeSegment(segments[++i]));
            } else if (key === "search" && i + 1 < segments.length) {
                filters.search = decodeSegment(segments[++i]);
            } else if (key === "dateFrom" && i + 1 < segments.length) {
                filters.dateFrom = decodeSegment(segments[++i]);
            } else if (key === "dateTo" && i + 1 < segments.length) {
                filters.dateTo = decodeSegment(segments[++i]);
            } else if ((key === "sortBy" || key === "sort") && i + 1 < segments.length) {
                filters.sortBy = decodeSegment(segments[++i]);
            } else if (key === "limit" && i + 1 < segments.length) {
                filters.limit = normalizeLogLimit(decodeSegment(segments[++i]));
            } else if (key === "page" && i + 1 < segments.length) {
                const p = parseInt(segments[++i], 10);
                if (!isNaN(p) && p > 1) filters.page = p;
            }
        }
    }

    // Backward compatibility for legacy query string
    if (searchStr && searchStr.length > 1) {
        try {
            const sp = new URLSearchParams(searchStr);
            if (sp.get("action")) filters.action = sp.get("action");
            if (sp.get("resource")) filters.resource = sp.get("resource");
            if (sp.get("status")) filters.status = sp.get("status").toLowerCase();
            if (sp.get("marked")) filters.marked = normalizeMarkedFilter(sp.get("marked"));
            if (sp.get("search")) filters.search = sp.get("search");
            if (sp.get("dateFrom")) filters.dateFrom = sp.get("dateFrom");
            if (sp.get("dateTo")) filters.dateTo = sp.get("dateTo");
            if (sp.get("sortBy")) filters.sortBy = sp.get("sortBy");
            if (sp.get("limit")) filters.limit = normalizeLogLimit(sp.get("limit"));
            if (sp.get("page")) filters.page = Number(sp.get("page")) || 1;
            if (sp.get("id")) filters.detailId = sp.get("id");
        } catch {
            // ignore malformed query strings
        }
    }

    return filters;
}

export const AUTH_ERROR_MESSAGES = {
    google_not_configured:
        "Google OAuth is not configured on this server (GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET).",
    google_auth_disabled:
        "Google Sign-In is currently disabled by the site administrator.",
    oauth_not_configured: "OAuth provider credentials are not configured on this server.",
    unsupported_provider: "Unsupported OAuth provider requested.",
    invalid_oauth_state: "Your OAuth sign-in session expired or failed verification. Please try again.",
    provider_mismatch: "OAuth provider mismatch detected. Please try again.",
    oauth_cancelled: "Social sign-in was cancelled or denied.",
    missing_oauth_code: "Authorization code was missing from the provider response.",
    account_suspended: "This account has been suspended.",
    oauth_failed: "Social authentication failed. Please try again.",
};

/**
 * Resolves a human-readable message from a canonical underscore error slug.
 */
export function resolveAuthErrorMessage(errorType = "", fallbackMessage = "") {
    if (!errorType && !fallbackMessage) return "";
    const slug = String(errorType || "")
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "_")
        .replace(/^_+|_+$/g, "");
    if (AUTH_ERROR_MESSAGES[slug]) {
        return AUTH_ERROR_MESSAGES[slug];
    }
    if (fallbackMessage) return fallbackMessage;
    return slug ? slug.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase()) : "";
}

/**
 * Builds a clean semantic path URL for Auth & OAuth errors without ?, #, =, or +.
 * Example: buildAuthUrl({ mode: "signin", errorType: "google_not_configured" })
 * -> "/auth/signin/error/google_not_configured"
 */
export function buildAuthUrl({ mode = "signin", errorType = "", provider = "", recoveryToken = "" } = {}) {
    const cleanMode = mode === "signup" || mode === "2fa" ? mode : "signin";
    const parts = ["auth", cleanMode];

    if (errorType) {
        const cleanErr = String(errorType)
            .trim()
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, "_")
            .replace(/^_+|_+$/g, "");
        if (cleanErr) {
            parts.push("error", cleanErr);
        }
    }

    if (provider) {
        parts.push("provider", encodeSegment(String(provider).trim().toLowerCase()));
    }

    if (recoveryToken) {
        parts.push("recovery", encodeSegment(String(recoveryToken).trim()));
    }

    return `/${parts.join("/")}`;
}

/**
 * Parses clean path-based Auth & OAuth error routes (and legacy ?mode / ?oauthError fallback).
 */
export function parseAuthUrl(pathname = "", searchStr = "") {
    const result = {
        mode: "signin",
        errorType: "",
        errorMessage: "",
        provider: "",
        recoveryToken: "",
        hadLegacyQuery: false,
    };

    const cleanPath = pathname.replace(/^\/auth\/?/, "");
    if (cleanPath) {
        const segments = cleanPath.split("/").filter(Boolean);
        let idx = 0;
        if (segments[0] === "signin" || segments[0] === "signup" || segments[0] === "2fa") {
            result.mode = segments[0];
            idx = 1;
        }
        for (let i = idx; i < segments.length; i++) {
            const key = segments[i];
            if (key === "error" && i + 1 < segments.length) {
                result.errorType = decodeSegment(segments[++i]);
                result.errorMessage = resolveAuthErrorMessage(result.errorType);
            } else if (key === "provider" && i + 1 < segments.length) {
                result.provider = decodeSegment(segments[++i]).toLowerCase();
            } else if (key === "recovery" && i + 1 < segments.length) {
                result.recoveryToken = decodeSegment(segments[++i]);
            }
        }
    }

    if (searchStr && searchStr.length > 1) {
        try {
            const sp = new URLSearchParams(searchStr);
            const qMode = sp.get("mode");
            if (qMode === "signin" || qMode === "signup" || qMode === "2fa") {
                result.mode = qMode;
                result.hadLegacyQuery = true;
            }
            const qError = sp.get("oauthError") || sp.get("error");
            if (qError && !result.errorType) {
                result.errorType = qError
                    .toLowerCase()
                    .replace(/[^a-z0-9]+/g, "_")
                    .replace(/^_+|_+$/g, "");
                result.errorMessage = resolveAuthErrorMessage(result.errorType, qError);
                result.hadLegacyQuery = true;
            }
            const qRecoveryToken = sp.get("recoveryToken");
            if (qRecoveryToken && !result.recoveryToken) {
                result.recoveryToken = qRecoveryToken;
                result.hadLegacyQuery = true;
            }
        } catch {
            // ignore malformed query strings
        }
    }

    return result;
}

/**
 * Builds a clean semantic callback URL `/auth/oauth/callback/provider/:provider/...`.
 * Supports `code`, `challengeToken`, and `connected` variants.
 */
export function buildOAuthCallbackUrl({
    provider = "",
    code = "",
    challengeToken = "",
    connected = false,
} = {}) {
    const parts = ["auth", "oauth", "callback"];
    if (provider) parts.push("provider", encodeSegment(String(provider).trim().toLowerCase()));
    if (code) parts.push("code", encodeSegment(String(code).trim()));
    if (challengeToken) parts.push("challenge", encodeSegment(String(challengeToken).trim()));
    if (connected) parts.push("connected", "1");
    return `/${parts.join("/")}`;
}

/**
 * Parses `/auth/oauth/callback/provider/:provider/...` (code, challenge, connected, error, plus legacy query fallback).
 */
export function parseOAuthCallbackUrl(pathname = "", searchStr = "") {
    const parsed = {
        provider: "",
        code: "",
        challengeToken: "",
        connected: false,
        errorType: "",
        errorMessage: "",
        recoveryToken: "",
    };
    const cleanPath = pathname.replace(/^\/auth\/oauth\/callback\/?/, "");
    if (cleanPath) {
        const segments = cleanPath.split("/").filter(Boolean);
        for (let i = 0; i < segments.length; i++) {
            const key = segments[i];
            if (key === "provider" && i + 1 < segments.length) {
                parsed.provider = decodeSegment(segments[++i]).toLowerCase();
            } else if (key === "code" && i + 1 < segments.length) {
                parsed.code = decodeSegment(segments[++i]);
            } else if (key === "challenge" && i + 1 < segments.length) {
                parsed.challengeToken = decodeSegment(segments[++i]);
            } else if (key === "connected") {
                if (i + 1 < segments.length) {
                    const val = decodeSegment(segments[++i]).toLowerCase();
                    parsed.connected = val === "1" || val === "true" || val === "yes";
                } else {
                    parsed.connected = true;
                }
            } else if (key === "error" && i + 1 < segments.length) {
                parsed.errorType = decodeSegment(segments[++i]);
                parsed.errorMessage = resolveAuthErrorMessage(parsed.errorType);
            }
        }
    }

    if (searchStr && searchStr.length > 1) {
        try {
            const sp = new URLSearchParams(searchStr);
            if (!parsed.provider && sp.get("provider")) {
                parsed.provider = sp.get("provider").toLowerCase();
            }
            if (!parsed.code && sp.get("code")) {
                parsed.code = sp.get("code");
            }
            if (!parsed.challengeToken && sp.get("challengeToken")) {
                parsed.challengeToken = sp.get("challengeToken");
            }
            if (!parsed.connected && (sp.get("connected") === "1" || sp.get("connected") === "true")) {
                parsed.connected = true;
            }
            const err = sp.get("oauthError") || sp.get("error");
            if (!parsed.errorMessage && err) {
                parsed.errorMessage = resolveAuthErrorMessage(err, err);
            }
            if (!parsed.recoveryToken && sp.get("recoveryToken")) {
                parsed.recoveryToken = sp.get("recoveryToken");
            }
        } catch {
            // ignore malformed query strings
        }
    }

    return parsed;
}


