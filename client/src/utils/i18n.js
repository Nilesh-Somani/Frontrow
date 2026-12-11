import { getTranslation, loadLocaleBundle } from "../locales/index.js";

let activeLanguage = "en";

export const setAppLanguage = (lang) => {
    if (lang) {
        activeLanguage = lang;
        loadLocaleBundle(lang);
    }
};

export const getAppLanguage = () => activeLanguage;

// Supported standard language codes across the application
const KNOWN_LANG_CODES = new Set([
    "en", "hi", "es", "fr", "de", "zh", "ja", "ar", "pt", "ru",
    "bn", "pa", "mr", "ta", "te", "gu", "kn", "ml", "ko", "it",
    "tr", "nl", "pl", "sv", "vi", "th", "id", "el", "he", "ur",
    "fa", "ms", "uk", "cs", "ro", "hu", "da", "fi", "no", "fil", "sw"
]);

/**
 * Checks if a value is formatted as a language code (e.g. "en", "hi", "zh-CN", "en-US")
 * @param {*} val
 * @returns {boolean}
 */
export function isLikelyLanguageCode(val) {
    if (typeof val !== "string") return false;
    const clean = val.trim().split("-")[0].toLowerCase();
    return KNOWN_LANG_CODES.has(clean) || (/^[a-z]{2,3}$/.test(clean) && val.length <= 7);
}

// Development warning tracking to avoid spamming the console
const warnedMissingKeys = new Set();

function warnMissingKeyDev(key, lang) {
    const isDev = Boolean(
        (typeof import.meta !== "undefined" && import.meta.env?.DEV) ||
        (typeof globalThis !== "undefined" && globalThis.process?.env?.NODE_ENV !== "production")
    );
    if (isDev) {
        const warnId = `${lang}:${key}`;
        if (!warnedMissingKeys.has(warnId)) {
            warnedMissingKeys.add(warnId);
            console.warn(`[i18n] Missing translation for key: "${key}" (lang: "${lang}", fallback: "en")`);
        }
    }
}

/**
 * Translate a key with language fallback, alias resolution, and explicit default text.
 *
 * Supported signatures:
 *   t(key)                                        -> returns translated string or ""
 *   t(key, "Default Text")                        -> returns translated string or "Default Text"
 *   t(key, { defaultValue: "Default Text" })      -> returns translated string or "Default Text"
 *   t(key, "hi")                                  -> translates into "hi" or fallback or ""
 *   t(key, "hi", "Default Text")                  -> translates into "hi" or fallback or "Default Text"
 *   t(key, "hi", { defaultValue: "Default Text" })-> translates into "hi" or fallback or "Default Text"
 *
 * Resolution flow:
 *   1. Requested Language translation
 *   2. Fallback Language (English) translation
 *   3. Explicit Default/Fallback text (if provided)
 *   4. Safe empty string "" (never renders raw key string in UI)
 *
 * @param {string} key - Translation key identifier
 * @param {string|object} [arg1] - Language code, default text, or options object
 * @param {string|object} [arg2] - Default text or options object (when arg1 is lang)
 * @returns {string}
 */
export const t = (key, arg1, arg2) => {
    if (!key || typeof key !== "string") return "";

    let lang = activeLanguage || "en";
    let defaultText = undefined;

    if (arg1 !== undefined && arg1 !== null) {
        if (typeof arg1 === "object") {
            if (arg1.lang && typeof arg1.lang === "string") {
                lang = arg1.lang;
            }
            defaultText = arg1.defaultValue ?? arg1.fallback ?? arg1.default;
        } else if (typeof arg1 === "string") {
            if (arg2 !== undefined) {
                // Signature: (key, lang, defaultTextOrOptions)
                lang = arg1;
                if (typeof arg2 === "object" && arg2 !== null) {
                    defaultText = arg2.defaultValue ?? arg2.fallback ?? arg2.default;
                } else {
                    defaultText = arg2;
                }
            } else {
                // Signature: (key, arg1) where arg2 is undefined
                if (isLikelyLanguageCode(arg1)) {
                    lang = arg1;
                } else {
                    defaultText = arg1;
                }
            }
        }
    }

    const val = getTranslation(key, lang);

    // If valid translation exists in requested or fallback language
    if (val !== null && val !== undefined && val !== "") {
        return val;
    }

    // Report missing key in development diagnostics (once per key:lang)
    warnMissingKeyDev(key, lang);

    // If caller provided an explicit default value
    if (defaultText !== undefined && defaultText !== null) {
        return String(defaultText);
    }

    // Safe missing-translation fallback: returns empty string so that
    // JS `t("key") || "Fallback"` properly triggers, and JSX `{t("key")}`
    // renders nothing rather than raw keys like "events.free"
    return "";
};
