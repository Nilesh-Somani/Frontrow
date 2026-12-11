/**
 * Centralized Application Theme Architecture
 * Supports "light", "dark", and "system" (follows OS/browser preferred color scheme).
 */

export const THEMES = Object.freeze(["light", "dark", "system"]);
export const DEFAULT_THEME = "system";

/**
 * Detects the current OS/browser color scheme.
 * @returns {"dark" | "light"}
 */
export function getSystemTheme() {
    if (typeof window === "undefined" || !window.matchMedia) {
        return "light";
    }
    return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

/**
 * Resolves a theme preference ("light" | "dark" | "system") into an effective visual theme ("light" | "dark").
 * @param {string} themePreference
 * @returns {"dark" | "light"}
 */
export function resolveEffectiveTheme(themePreference) {
    if (themePreference === "dark") return "dark";
    if (themePreference === "light") return "light";
    return getSystemTheme();
}

let activeThemePreference = DEFAULT_THEME;
let systemThemeMediaQuery = null;
let mediaQueryListener = null;

/**
 * Applies the given theme preference to the document element, root backgrounds, and meta tags.
 * Ensures portals and standard DOM components inherit dark styling via class="dark" and data-theme.
 *
 * @param {string} themePreference - "light" | "dark" | "system"
 * @returns {"dark" | "light"} The effectively applied visual theme
 */
export function applyTheme(themePreference = DEFAULT_THEME) {
    activeThemePreference = THEMES.includes(themePreference) ? themePreference : DEFAULT_THEME;

    if (typeof document === "undefined") {
        return resolveEffectiveTheme(activeThemePreference);
    }

    const effectiveTheme = resolveEffectiveTheme(activeThemePreference);
    const root = document.documentElement;
    const body = document.body;

    if (effectiveTheme === "dark") {
        root.classList.add("dark");
        root.setAttribute("data-theme", "dark");
        root.style.colorScheme = "dark";
        root.style.backgroundColor = "#111827";
        if (body) {
            body.classList.add("dark");
            body.setAttribute("data-theme", "dark");
            body.style.backgroundColor = "#111827";
        }
    } else {
        root.classList.remove("dark");
        root.setAttribute("data-theme", "light");
        root.style.colorScheme = "light";
        root.style.backgroundColor = "#f9fafb";
        if (body) {
            body.classList.remove("dark");
            body.setAttribute("data-theme", "light");
            body.style.backgroundColor = "#f9fafb";
        }
    }

    // Synchronize meta theme-color tag
    const metaThemeColor = document.querySelector('meta[name="theme-color"]:not([media])');
    if (metaThemeColor) {
        metaThemeColor.setAttribute("content", effectiveTheme === "dark" ? "#111827" : "#f9fafb");
    }

    return effectiveTheme;
}

/**
 * Returns the currently active theme preference ("light" | "dark" | "system").
 */
export function getActiveThemePreference() {
    return activeThemePreference;
}

/**
 * Initializes a system color-scheme change listener.
 * Whenever the OS toggles light/dark and the current preference is "system",
 * this automatically updates the applied theme in real time.
 *
 * @param {function} [onChange] - Optional callback receiving the new effective theme
 * @returns {function} Cleanup function
 */
export function initThemeListener(onChange) {
    if (typeof window === "undefined" || !window.matchMedia) {
        return () => {};
    }

    if (!systemThemeMediaQuery) {
        systemThemeMediaQuery = window.matchMedia("(prefers-color-scheme: dark)");
    }

    if (mediaQueryListener) {
        if (systemThemeMediaQuery.removeEventListener) {
            systemThemeMediaQuery.removeEventListener("change", mediaQueryListener);
        } else if (systemThemeMediaQuery.removeListener) {
            systemThemeMediaQuery.removeListener(mediaQueryListener);
        }
    }

    mediaQueryListener = () => {
        if (activeThemePreference === "system") {
            const effective = applyTheme("system");
            onChange?.(effective);
        }
    };

    if (systemThemeMediaQuery.addEventListener) {
        systemThemeMediaQuery.addEventListener("change", mediaQueryListener);
    } else if (systemThemeMediaQuery.addListener) {
        systemThemeMediaQuery.addListener(mediaQueryListener);
    }

    return () => {
        if (mediaQueryListener && systemThemeMediaQuery) {
            if (systemThemeMediaQuery.removeEventListener) {
                systemThemeMediaQuery.removeEventListener("change", mediaQueryListener);
            } else if (systemThemeMediaQuery.removeListener) {
                systemThemeMediaQuery.removeListener(mediaQueryListener);
            }
            mediaQueryListener = null;
        }
    };
}
