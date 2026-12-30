/**
 * Normalizes VITE_API_URL (with or without trailing slash or `/api` suffix)
 * so EventSource connects to `${baseOrigin}/api/notifications/stream?ticket=...`
 * using a short-lived single-use SSE ticket (never a long-lived JWT `?token=`).
 */
export function buildNotificationsStreamUrl(rawApiUrl, ticket) {
    const isProd = typeof import.meta !== "undefined" && Boolean(import.meta.env?.PROD);
    const fallbackOrigin =
        isProd && typeof window !== "undefined" && window.location?.origin
            ? window.location.origin
            : "http://localhost:5000";
    const trimmed = String(rawApiUrl || fallbackOrigin)
        .trim()
        .replace(/\/+$/, "");
    const baseApi = trimmed.endsWith("/api") ? trimmed : `${trimmed}/api`;
    return `${baseApi}/notifications/stream?ticket=${encodeURIComponent(ticket || "")}`;
}
