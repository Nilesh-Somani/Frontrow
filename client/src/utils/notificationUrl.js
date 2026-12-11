/**
 * Normalizes VITE_API_URL (with or without trailing slash or `/api` suffix)
 * so EventSource always connects to `${baseOrigin}/api/notifications/stream`.
 */
export function buildNotificationsStreamUrl(rawApiUrl, token) {
    const isProd = typeof import.meta !== "undefined" && Boolean(import.meta.env?.PROD);
    const fallbackOrigin =
        isProd && typeof window !== "undefined" && window.location?.origin
            ? window.location.origin
            : "http://localhost:5000";
    const trimmed = String(rawApiUrl || fallbackOrigin)
        .trim()
        .replace(/\/+$/, "");
    const baseApi = trimmed.endsWith("/api") ? trimmed : `${trimmed}/api`;
    return `${baseApi}/notifications/stream?token=${encodeURIComponent(token || "")}`;
}
