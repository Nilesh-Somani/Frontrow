import { useEffect } from "react";
import { useSelector } from "react-redux";
import { t, getAppLanguage } from "../utils/i18n.js";

export const APP_NAME = "Frontrow";
export const DEFAULT_TAGLINE = "Online Event Booking";
export const DEFAULT_TITLE = `${APP_NAME} - ${DEFAULT_TAGLINE}`;

/**
 * Formats a raw or translated title into standard document title.
 * e.g. "Events" -> "Events | Frontrow"
 * "Frontrow" -> "Frontrow - Online Event Booking"
 * "" -> "Frontrow - Online Event Booking"
 *
 * @param {string} pageTitle
 * @param {string} [appName=APP_NAME]
 * @returns {string}
 */
export function formatPageTitle(pageTitle, appName = APP_NAME) {
    if (!pageTitle || typeof pageTitle !== "string") {
        return DEFAULT_TITLE;
    }
    const clean = pageTitle.trim();
    if (
        !clean ||
        clean === appName ||
        clean === DEFAULT_TAGLINE ||
        clean.toLowerCase() === "home"
    ) {
        return DEFAULT_TITLE;
    }
    // If it already ends with | AppName or includes AppName, do not duplicate
    if (clean.includes(`| ${appName}`) || clean.endsWith(appName)) {
        return clean;
    }
    return `${clean} | ${appName}`;
}

/**
 * Hook to set and dynamically maintain the browser/document title.
 *
 * Guarantees:
 * 1. Every page gets an appropriate, consistent title with the application name.
 * 2. Static titles resolve via the existing i18n translation system.
 * 3. Raw translation keys (e.g. "nav.settings") are NEVER exposed to the browser tab.
 * 4. Dynamic database entity titles (Event Name, Display Name) are used directly without translation.
 * 5. While async data is loading, sensible human-readable fallbacks are displayed.
 *
 * @param {string} titleOrKey - Meaningful page title or translation key
 * @param {object} [options={}] - Configuration options
 * @param {string} [options.fallback=""] - Fallback title while loading or if key missing
 * @param {boolean} [options.isDynamic=false] - True for database/user data (skips i18n lookup)
 * @param {string} [options.appName=APP_NAME] - Target application name
 */
export function usePageTitle(titleOrKey, options = {}) {
    const { fallback = "", isDynamic = false, appName = APP_NAME } = options;
    let language = "en";
    try {
        const reduxLang = useSelector((state) => state.preferences?.language);
        language = reduxLang || getAppLanguage();
    } catch {
        language = getAppLanguage();
    }

    useEffect(() => {
        if (typeof document === "undefined") return;

        let finalTitle = "";

        if (isDynamic) {
            // User-generated/database content: use verbatim, or fallback if loading
            if (titleOrKey && typeof titleOrKey === "string" && titleOrKey.trim()) {
                finalTitle = titleOrKey.trim();
            } else {
                finalTitle = fallback || "";
            }
        } else if (titleOrKey && typeof titleOrKey === "string") {
            const raw = titleOrKey.trim();
            // Check if string is a dot-notated translation key
            if (raw.includes(".") && !raw.includes(" ")) {
                const translated = t(raw, fallback || "");
                // Ensure raw dot key is never displayed if missing
                if (translated && translated !== raw) {
                    finalTitle = translated;
                } else if (fallback) {
                    finalTitle = fallback;
                } else {
                    const lastPart = raw.split(".").pop();
                    finalTitle = lastPart.charAt(0).toUpperCase() + lastPart.slice(1);
                }
            } else {
                const translated = t(raw, raw);
                finalTitle = translated || raw || fallback;
            }
        } else {
            finalTitle = fallback || "";
        }

        document.title = formatPageTitle(finalTitle, appName);
    }, [titleOrKey, fallback, isDynamic, appName, language]);
}

/**
 * Declarative component wrapper for usePageTitle
 */
export function PageTitle({ title, fallback, isDynamic = false, appName = APP_NAME }) {
    usePageTitle(title, { fallback, isDynamic, appName });
    return null;
}

export default usePageTitle;
