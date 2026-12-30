/**
 * Reduced-motion-aware scroll behavior utilities.
 */

export function prefersReducedMotion() {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
        return false;
    }
    try {
        return Boolean(window.matchMedia("(prefers-reduced-motion: reduce)")?.matches);
    } catch {
        return false;
    }
}

export function getScrollBehavior(preferred = "smooth") {
    if (preferred === "instant") return "instant";
    return prefersReducedMotion() ? "auto" : preferred;
}
