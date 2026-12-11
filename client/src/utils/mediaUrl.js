/**
 * Resolves uploaded asset URLs cleanly across local `/uploads/...` disk fallback
 * and remote Cloudinary / HTTP URLs.
 */
export function resolveMediaUrl(rawUrl) {
    if (!rawUrl || typeof rawUrl !== "string") return "";
    const trimmed = rawUrl.trim();
    if (!trimmed) return "";

    if (
        trimmed.startsWith("http://") ||
        trimmed.startsWith("https://") ||
        trimmed.startsWith("data:image/") ||
        trimmed.startsWith("blob:")
    ) {
        return trimmed;
    }

    if (trimmed.startsWith("/uploads/")) {
        const envApiUrl =
            typeof import.meta !== "undefined" ? import.meta.env?.VITE_API_URL : "";
        const isProd =
            typeof import.meta !== "undefined" && Boolean(import.meta.env?.PROD);
        const fallbackOrigin =
            isProd && typeof window !== "undefined" && window.location?.origin
                ? window.location.origin
                : "http://localhost:5000";
        const apiUrl = envApiUrl || fallbackOrigin;
        const origin = String(apiUrl).trim().replace(/\/+$/, "").replace(/\/api$/i, "").replace(/\/+$/, "");
        return `${origin}${trimmed}`;
    }

    return trimmed;
}

/**
 * Returns a resolved uploaded image URL when a category has a custom icon image,
 * or null when the category relies on fallback react-icons.
 */
export function getCustomCategoryIconUrl(category) {
    if (!category || typeof category !== "object") return null;
    const rawIcon = String(category.icon || category.iconUrl || "").trim();
    if (!rawIcon) return null;

    if (
        rawIcon.startsWith("http://") ||
        rawIcon.startsWith("https://") ||
        rawIcon.startsWith("/uploads/") ||
        rawIcon.startsWith("data:image/") ||
        rawIcon.startsWith("blob:")
    ) {
        return resolveMediaUrl(rawIcon);
    }

    return null;
}
