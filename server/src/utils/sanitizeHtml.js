/**
 * HTML and CSS escaping + URL scheme validation helpers for outbound emails and PDF templates.
 */

export function escapeHtml(value) {
    return String(value ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

export function sanitizeHttpUrl(candidate) {
    if (!candidate || typeof candidate !== "string") return "";
    const trimmed = candidate.trim();
    if (!trimmed) return "";
    try {
        const parsed = new URL(trimmed);
        if (parsed.protocol === "http:" || parsed.protocol === "https:") {
            return parsed.toString();
        }
        return "";
    } catch {
        return "";
    }
}

export function escapeCssUrl(candidate) {
    const safeUrl = sanitizeHttpUrl(candidate);
    if (!safeUrl) return "";
    return safeUrl
        .replace(/\\/g, "%5C")
        .replace(/'/g, "%27")
        .replace(/"/g, "%22")
        .replace(/\(/g, "%28")
        .replace(/\)/g, "%29")
        .replace(/[\r\n]/g, "");
}
