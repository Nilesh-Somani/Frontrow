import {
    getAuthUser,
    getSessionItem,
    removeSessionItem,
    setSessionItem,
} from "./storage.js";

export const CATEGORY_CACHE_TTL_MS = 60 * 1000; // 1 minute
const CATEGORY_CACHE_PREFIX = "eh_categories_cache_";

export function resolveCategoryCacheKey(params = {}) {
    const scopePart = params?.all ? "all" : "public";
    const userId = getAuthUser()?._id || "guest";
    return `${CATEGORY_CACHE_PREFIX}${scopePart}_${userId}`;
}

export function computeCategoriesDigest(categories = []) {
    if (!Array.isArray(categories)) return "";
    return categories
        .map((cat) =>
            [
                cat?._id || "",
                cat?.slug || "",
                cat?.name || "",
                cat?.icon || "",
                cat?.scope || "",
                cat?.approvalStatus || "",
                cat?.eventCount ?? 0,
                cat?.popularityScore ?? 0,
            ].join(":")
        )
        .join("|");
}

export function readCategoryCache(cacheKey) {
    const raw = getSessionItem(cacheKey);
    if (!raw) return null;
    try {
        const parsed = JSON.parse(raw);
        if (!Array.isArray(parsed?.categories) || typeof parsed?.ts !== "number") {
            return null;
        }
        return parsed;
    } catch {
        return null;
    }
}

export function writeCategoryCache(cacheKey, categories) {
    try {
        const digest = computeCategoriesDigest(categories);
        setSessionItem(
            cacheKey,
            JSON.stringify({
                ts: Date.now(),
                digest,
                categories,
            })
        );
        return digest;
    } catch {
        return "";
    }
}

export function invalidateCategoryCache() {
    try {
        if (typeof window !== "undefined" && window.sessionStorage) {
            const keys = [];
            for (let i = 0; i < window.sessionStorage.length; i++) {
                const k = window.sessionStorage.key(i);
                if (k && k.startsWith(CATEGORY_CACHE_PREFIX)) {
                    keys.push(k);
                }
            }
            keys.forEach((k) => removeSessionItem(k));
        }
    } catch {
        // Ignore storage errors
    }
}
