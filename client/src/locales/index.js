import en from "./en.json" with { type: "json" };
import hi from "./hi.json" with { type: "json" };
import es from "./es.json" with { type: "json" };
import fr from "./fr.json" with { type: "json" };
import de from "./de.json" with { type: "json" };
import {
    getCachedTranslationBundle,
    setCachedTranslationBundle,
} from "../utils/storage.js";

// Offline/baseline fallback dictionaries for instant synchronous SSR/test & fallback resolution
const fallbackBundles = {
    en,
    hi,
    es,
    fr,
    de,
};

// Active bundles dictionary (hydrated dynamically via Translation API in browser runtime)
const localeBundles = {
    en,
    hi,
    es,
    fr,
    de,
};

// Lazy offline fallback loaders for additional languages if API is unreachable
const lazyFallbackLoaders = {
    zh: () => import("./zh.json"),
    ja: () => import("./ja.json"),
    ar: () => import("./ar.json"),
    pt: () => import("./pt.json"),
    ru: () => import("./ru.json"),
};

const apiHydratedLanguages = new Set(["en"]);
const inFlightLiveBundles = new Map();
const translationListeners = new Set();

export function subscribeTranslations(listener) {
    if (typeof listener !== "function") return () => {};
    translationListeners.add(listener);
    return () => translationListeners.delete(listener);
}

function notifyTranslationListeners(langCode) {
    translationListeners.forEach((cb) => {
        try {
            cb(langCode);
        } catch {
            // Ignore subscriber errors
        }
    });
}

/**
 * Dynamically hydrates translations from the backend Translation API (`/translations/bundle`)
 * for all non-English languages in the browser, caching results in sessionStorage while
 * keeping baseline dictionaries as immediate synchronous & offline fallback.
 */
export async function loadLocaleBundle(langCode, { forceApi = false } = {}) {
    if (!langCode) return localeBundles.en;
    const clean = langCode.split("-")[0].toLowerCase();

    if (clean === "en") {
        return localeBundles.en;
    }

    // Ensure lazy offline fallback is also loaded if available
    if (!fallbackBundles[clean] && lazyFallbackLoaders[clean]) {
        try {
            const module = await lazyFallbackLoaders[clean]();
            const fallback = module.default || module;
            fallbackBundles[clean] = fallback;
            if (!localeBundles[clean]) {
                localeBundles[clean] = fallback;
            }
        } catch {
            // Proceed with API hydration / English fallback
        }
    }

    // Browser runtime: fetch live translations via Translation API with sessionStorage cache
    if (typeof window !== "undefined") {
        if (!forceApi && apiHydratedLanguages.has(clean) && localeBundles[clean]) {
            return localeBundles[clean];
        }

        if (!forceApi) {
            const cached = getCachedTranslationBundle(clean);
            if (cached && typeof cached === "object" && Object.keys(cached).length > 0) {
                localeBundles[clean] = {
                    ...(fallbackBundles[clean] || en),
                    ...cached,
                };
                apiHydratedLanguages.add(clean);
                notifyTranslationListeners(clean);
                return localeBundles[clean];
            }
        }

        if (inFlightLiveBundles.has(clean)) {
            return inFlightLiveBundles.get(clean);
        }

        const promise = (async () => {
            try {
                const { default: api } = await import("../api/axios.js");
                const res = await api.post("/translations/bundle", {
                    targetLang: clean,
                    sourceLang: "en",
                    keys: en,
                });
                const translated = res.data?.data?.translations;
                if (translated && typeof translated === "object" && Object.keys(translated).length > 0) {
                    const merged = {
                        ...(fallbackBundles[clean] || en),
                        ...translated,
                    };
                    localeBundles[clean] = merged;
                    apiHydratedLanguages.add(clean);
                    setCachedTranslationBundle(clean, merged);
                    notifyTranslationListeners(clean);
                    return merged;
                }
            } catch {
                // Offline or API error: fall back cleanly to baseline bundle
            } finally {
                inFlightLiveBundles.delete(clean);
            }
            return localeBundles[clean] || fallbackBundles[clean] || localeBundles.en;
        })();

        inFlightLiveBundles.set(clean, promise);
        return promise;
    }

    return localeBundles[clean] || fallbackBundles[clean] || localeBundles.en;
}

export function getTranslation(key, langCode = "en") {
    if (!key) return null;
    const clean = (langCode || "en").split("-")[0].toLowerCase();
    const bundle = localeBundles[clean] || fallbackBundles[clean] || localeBundles.en;
    if (bundle && bundle[key] !== undefined) {
        return bundle[key];
    }
    // Fallback to English
    if (localeBundles.en && localeBundles.en[key] !== undefined) {
        return localeBundles.en[key];
    }
    // Alias fallbacks for backwards compatibility
    if (key === "nav.signOut") {
        const logoutVal = bundle?.["nav.logout"] || localeBundles.en?.["nav.logout"];
        if (logoutVal) return logoutVal;
    }
    if (key === "nav.logout") {
        const signOutVal = bundle?.["nav.signOut"] || localeBundles.en?.["nav.signOut"];
        if (signOutVal) return signOutVal;
    }
    if (key === "events.free") {
        const freeVal = bundle?.["button.free"] || localeBundles.en?.["button.free"];
        if (freeVal) return freeVal;
    }
    if (key === "common.save") {
        const saveVal = bundle?.["button.save"] || localeBundles.en?.["button.save"];
        if (saveVal) return saveVal;
    }
    if (key === "bookings.cancel") {
        const cancelVal = bundle?.["myBookings.cancelBooking"] || localeBundles.en?.["myBookings.cancelBooking"];
        if (cancelVal) return cancelVal;
    }
    if (key === "profile.edit") {
        const editVal = bundle?.["button.edit"] || localeBundles.en?.["button.edit"];
        if (editVal) return editVal;
    }
    return null;
}

export default localeBundles;
