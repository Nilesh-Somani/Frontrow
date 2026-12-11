/**
 * Category Filtering, Best-Criteria Ranking & Responsive Single-Row Layout Utilities
 */

export const CATEGORY_SEARCH_THRESHOLD = 8;

/**
 * Returns true if the category is approved for global public display
 * (Home page, public Categories directory, public Events discovery).
 */
export function isPublicGlobalCategory(category) {
    if (!category || category.isActive === false) return false;
    const scope = category.scope || "global";
    const status = category.approvalStatus || "approved";
    return scope === "global" && status === "approved";
}

/**
 * Filters an array of categories to only globally approved public categories.
 */
export function filterPublicCategories(categories = []) {
    if (!Array.isArray(categories)) return [];
    return categories.filter(isPublicGlobalCategory);
}

/**
 * Computes the ranking score for selecting the "best" categories:
 * - upcomingEventsCount * 25 (live upcoming inventory has highest weight)
 * - eventCount * 12 (total active approved events)
 * - bookingsCount * 5 (real attendee demand)
 * - viewCount * 1 (discovery interest)
 * - priority (curated editorial tie-breaker when engagement is equal)
 */
export function computeCategoryBestScore(category) {
    if (!category || typeof category !== "object") return 0;
    if (typeof category.popularityScore === "number" && !Number.isNaN(category.popularityScore)) {
        return category.popularityScore;
    }
    const upcoming = Number(category.upcomingEventsCount) || 0;
    const total = Number(category.eventCount) || 0;
    const bookings = Number(category.bookingsCount) || 0;
    const views = Number(category.viewCount) || 0;
    const priority = Number(category.priority) || 50;

    return upcoming * 25 + total * 12 + bookings * 5 + views + priority;
}

/**
 * Ranks public global categories by our Best-Criteria score and optionally
 * caps the returned list to `limit` items.
 */
export function selectBestCategories(categories = [], limit = null) {
    const publicCats = filterPublicCategories(categories);
    const ranked = [...publicCats].sort((a, b) => {
        const diff = computeCategoryBestScore(b) - computeCategoryBestScore(a);
        if (diff !== 0) return diff;
        return String(a.name || "").localeCompare(String(b.name || ""));
    });

    if (typeof limit === "number" && limit > 0) {
        return ranked.slice(0, limit);
    }
    return ranked;
}

/**
 * Determines how many category cards fit cleanly into a SINGLE horizontal row
 * on the Home page based on current viewport width, matching the Tailwind grid breakpoints:
 * - < 640px (grid-cols-2): 2 items
 * - 640px - 767px (sm:grid-cols-3): 3 items
 * - 768px - 1023px (md:grid-cols-4): 4 items
 * - >= 1024px (lg:grid-cols-6): 6 items
 */
export function getHomeCategoryColumnCount(viewportWidth = 1280) {
    const width = Number(viewportWidth) || 1280;
    if (width < 640) return 2;
    if (width < 768) return 3;
    if (width < 1024) return 4;
    return 6;
}

/**
 * Filters categories for search bars by name, description, slug, or tags.
 */
export function filterCategoriesByQuery(categories = [], query = "") {
    if (!Array.isArray(categories)) return [];
    const q = String(query || "").trim().toLowerCase();
    if (!q) return categories;

    return categories.filter((cat) => {
        const nameMatch = String(cat.name || "").toLowerCase().includes(q);
        const slugMatch = String(cat.slug || "").toLowerCase().includes(q);
        const descMatch = String(cat.description || "").toLowerCase().includes(q);
        const tagsMatch = Array.isArray(cat.tags)
            ? cat.tags.some((t) => String(t || "").toLowerCase().includes(q))
            : false;
        return nameMatch || slugMatch || descMatch || tagsMatch;
    });
}
