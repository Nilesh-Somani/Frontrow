import api from "../api/axios.js";
import { getCachedExchangeRates, setCachedExchangeRates } from "./storage.js";

// Local cache for rates
let exchangeRatesCache = {
    base: "USD",
    rates: {
        USD: 1.0,
        EUR: 0.92,
        GBP: 0.79,
        INR: 86.8,
        JPY: 154.5,
        CAD: 1.36,
        AUD: 1.54,
        AED: 3.67,
        SGD: 1.35,
        CHF: 0.91,
    },
    updatedAt: null,
};

let isFetching = false;
let fetchPromise = null;

// Initialize from sessionStorage if present
try {
    const parsed = getCachedExchangeRates();
    if (parsed && parsed.rates) {
        exchangeRatesCache = parsed;
    }
} catch {
    // Ignore storage parse errors
}

/**
 * Fetch latest exchange rates from backend provider.
 * Shared and batched: will not re-fetch concurrently.
 */
export async function fetchExchangeRates(force = false) {
    if (isFetching && fetchPromise) return fetchPromise;

    const lastUpdated = exchangeRatesCache.updatedAt ? new Date(exchangeRatesCache.updatedAt).getTime() : 0;
    const isStale = Date.now() - lastUpdated > 60 * 60 * 1000; // 1 hour live sync

    if (!force && !isStale && exchangeRatesCache.updatedAt) {
        return exchangeRatesCache;
    }

    isFetching = true;
    fetchPromise = (async () => {
        try {
            const res = await api.get("/currency/rates");
            if (res.data?.success && res.data.data?.rates) {
                exchangeRatesCache = res.data.data;
                setCachedExchangeRates(exchangeRatesCache);
            }
        } catch (err) {
            console.warn("Could not fetch remote exchange rates; using cached baseline:", err.message);
        } finally {
            isFetching = false;
            fetchPromise = null;
        }
        return exchangeRatesCache;
    })();

    return fetchPromise;
}

// Auto-trigger rate fetch on load in background
if (typeof window !== "undefined") {
    setTimeout(() => {
        fetchExchangeRates().catch(() => {});
    }, 100);
}

/**
 * Get exchange rate between two ISO currencies
 * @param {string} fromCurrency
 * @param {string} toCurrency
 * @param {object|null} lockedRates Optional fixed rate map captured at event creation
 * @returns {number|null}
 */
export function getExchangeRate(fromCurrency = "INR", toCurrency = "INR", lockedRates = null) {
    const from = (fromCurrency || "INR").toUpperCase();
    const to = (toCurrency || "INR").toUpperCase();
    if (from === to) return 1.0;

    const rates =
        lockedRates && typeof lockedRates === "object" && Object.keys(lockedRates).length > 0
            ? lockedRates
            : exchangeRatesCache.rates;
    if (!rates) return null;

    const rateFrom = rates[from];
    const rateTo = rates[to];

    if (!rateFrom || !rateTo) {
        return null;
    }

    return rateTo / rateFrom;
}

/**
 * Convert an amount from one currency to another
 * @param {number} amount
 * @param {string} fromCurrency
 * @param {string} toCurrency
 * @param {object|null} lockedRates
 * @returns {number|null} null if reliable conversion is unavailable
 */
export function convertCurrency(amount, fromCurrency = "INR", toCurrency = "INR", lockedRates = null) {
    if (amount === 0) return 0;
    const num = Number(amount);
    if (isNaN(num)) return 0;

    const from = (fromCurrency || "INR").toUpperCase();
    const to = (toCurrency || "INR").toUpperCase();
    if (from === to) return num;

    const rate = getExchangeRate(from, to, lockedRates);
    if (rate === null) {
        return null;
    }

    return num * rate;
}

/**
 * Get currency symbol
 */
export function getCurrencySymbol(currency = "INR", locale = "en-US") {
    try {
        const curr = (currency || "INR").toUpperCase();
        const parts = new Intl.NumberFormat(locale, {
            style: "currency",
            currency: curr,
            currencyDisplay: "narrowSymbol",
        }).formatToParts(1);
        const sym = parts.find((p) => p.type === "currency");
        return sym?.value || curr;
    } catch {
        return currency || "₹";
    }
}

export const DEFAULT_NUMBER_FORMAT = "1,000.00";
export const SUPPORTED_NUMBER_FORMATS = ["1,000.00", "1,00,000.00", "1.000,00", "1 000,00"];

const NUMBER_FORMAT_LOCALE_MAP = {
    "1,000.00": "en-US",
    "1,00,000.00": "en-IN",
    "1.000,00": "de-DE",
    "1 000,00": "fr-FR",
};

let activeNumberFormat = DEFAULT_NUMBER_FORMAT;

export function setActiveNumberFormat(format) {
    if (SUPPORTED_NUMBER_FORMATS.includes(format)) {
        activeNumberFormat = format;
    }
}

export function getActiveNumberFormat() {
    return activeNumberFormat;
}

function getNumberFormatLocale(numberFormat = activeNumberFormat) {
    return NUMBER_FORMAT_LOCALE_MAP[numberFormat] || "en-US";
}

/**
 * Formats a plain numeric value according to the active or specified number format.
 */
export function formatNumber(value = 0, numberFormat = activeNumberFormat, options = {}) {
    const num = Number(value);
    if (isNaN(num)) return "0";
    const resolvedFmt = SUPPORTED_NUMBER_FORMATS.includes(numberFormat) ? numberFormat : activeNumberFormat;
    const intlLocale = getNumberFormatLocale(resolvedFmt);
    try {
        let out = new Intl.NumberFormat(intlLocale, options).format(num);
        if (resolvedFmt === "1 000,00") {
            out = out.replace(/[\u202f\u00a0]/g, " ");
        }
        return out;
    } catch {
        return String(num);
    }
}

function formatWithNumberPreference(
    num,
    currencyCode,
    { compact = false, numberFormat = activeNumberFormat, fallbackLocale = "en-US" } = {}
) {
    const resolvedFmt = SUPPORTED_NUMBER_FORMATS.includes(numberFormat) ? numberFormat : activeNumberFormat;
    const intlLocale = NUMBER_FORMAT_LOCALE_MAP[resolvedFmt] || getNumberFormatLocale(resolvedFmt) || fallbackLocale;
    let formatted = new Intl.NumberFormat(intlLocale, {
        style: "currency",
        currency: currencyCode,
        ...(compact ? { notation: "compact" } : {}),
    }).format(num);

    if (resolvedFmt === "1 000,00") {
        formatted = formatted.replace(/[\u202f\u00a0]/g, " ");
    }
    return formatted;
}

/**
 * Formats a localized money string.
 * Honors user's numberFormat preference (default 1,000.00) while defaulting currency to INR.
 */
export function formatMoney(options = {}) {
    const isDirectNumber = typeof options === "number" || typeof options === "string";
    const amount = isDirectNumber ? options : (options?.amount ?? 0);
    const fromCurrency = (isDirectNumber ? "INR" : (options?.fromCurrency || "INR")).toUpperCase();
    const toCurrency = (isDirectNumber ? fromCurrency : (options?.toCurrency || fromCurrency)).toUpperCase();
    const numberFormat = isDirectNumber ? activeNumberFormat : (options?.numberFormat || activeNumberFormat);
    const showOriginal = isDirectNumber ? false : Boolean(options?.showOriginal);
    const allowZero = isDirectNumber ? false : Boolean(options?.allowZero);
    const compact = isDirectNumber ? false : Boolean(options?.compact);
    const lockedRates = isDirectNumber ? null : (options?.lockedRates || null);

    const num = Number(amount);
    if (isNaN(num)) return "Free";
    if (num === 0 && !allowZero) return "Free";

    const from = fromCurrency;
    const to = toCurrency;

    // If same currency, format directly
    if (from === to) {
        try {
            return formatWithNumberPreference(num, from, { compact, numberFormat });
        } catch {
            return `${from} ${num.toFixed(2)}`;
        }
    }

    // Attempt conversion
    const converted = convertCurrency(num, from, to, lockedRates);
    if (converted !== null) {
        try {
            const formattedTarget = formatWithNumberPreference(converted, to, { compact, numberFormat });

            if (showOriginal) {
                const formattedOriginal = formatWithNumberPreference(num, from, { numberFormat });
                return `${formattedTarget} (~${formattedOriginal})`;
            }

            return formattedTarget;
        } catch {
            return `${to} ${converted.toFixed(2)}`;
        }
    }

    // Fallback if rate cannot be reliably retrieved: show original currency
    try {
        return formatWithNumberPreference(num, from, { compact, numberFormat });
    } catch {
        return `${from} ${num.toFixed(2)}`;
    }
}

/**
 * Backward-compatible formatCurrency wrapper.
 * Can be called as:
 * formatCurrency(amount, targetCurrency, fromCurrency, locale)
 */
export function formatCurrency(amount = 0, targetCurrency = "INR", fromCurrency = "INR", locale = "en-US") {
    return formatMoney({
        amount,
        fromCurrency,
        toCurrency: targetCurrency,
        locale,
        showOriginal: false,
    });
}

/**
 * Language-code to canonical BCP-47 locale tag mapping.
 * Used to convert short ISO-639-1 codes stored in preferences to valid Intl locale strings.
 */
const LANGUAGE_TO_LOCALE = {
    en: "en-US",
    hi: "hi-IN",
    es: "es-ES",
    fr: "fr-FR",
    de: "de-DE",
    zh: "zh-CN",
    ja: "ja-JP",
    ar: "ar-SA",
    pt: "pt-BR",
    ru: "ru-RU",
    bn: "bn-BD",
    pa: "pa-IN",
    mr: "mr-IN",
    ta: "ta-IN",
    te: "te-IN",
    gu: "gu-IN",
    kn: "kn-IN",
    ml: "ml-IN",
    ko: "ko-KR",
    it: "it-IT",
    tr: "tr-TR",
    nl: "nl-NL",
    pl: "pl-PL",
    sv: "sv-SE",
    vi: "vi-VN",
    th: "th-TH",
    id: "id-ID",
    el: "el-GR",
    he: "he-IL",
    ur: "ur-PK",
    fa: "fa-IR",
    ms: "ms-MY",
    uk: "uk-UA",
    cs: "cs-CZ",
    ro: "ro-RO",
    hu: "hu-HU",
    da: "da-DK",
    fi: "fi-FI",
    no: "no-NO",
    fil: "fil-PH",
    sw: "sw-KE",
};

/**
 * Converts a fixed preview base amount from the base currency to the target
 * currency using the project's centralized exchange-rate cache, then formats
 * the result with the correct locale for the selected language.
 *
 * Base: 1,000 INR (always converts FROM this fixed base — never chains conversions).
 *
 * Returns null when a reliable exchange rate is unavailable so callers can
 * show an appropriate unavailable state instead of fake/unchanged numbers.
 *
 * @param {string} currency - Target ISO 4217 currency code (e.g. "USD", "EUR", "JPY")
 * @param {string} language - Short language code (e.g. "en", "hi", "fr") or full BCP-47 tag
 * @returns {string|null} Formatted converted amount, or null if rate unavailable
 */
export function formatCurrencyPreview(currency = "INR", language = "en", numberFormat = activeNumberFormat) {
    const PREVIEW_BASE_AMOUNT = 1000;
    const PREVIEW_BASE_CURRENCY = "INR";
    const curr = (currency || "INR").toUpperCase();
    const fallbackLocale = LANGUAGE_TO_LOCALE[String(language || "en").trim()] || "en-US";

    // Convert from fixed base (1000 INR) to the selected currency
    const converted = convertCurrency(PREVIEW_BASE_AMOUNT, PREVIEW_BASE_CURRENCY, curr);

    // If rate is unavailable, return null so caller can show an error state
    if (converted === null) {
        return null;
    }

    try {
        return formatWithNumberPreference(converted, curr, { numberFormat, fallbackLocale });
    } catch {
        return `${curr} ${formatNumber(converted, numberFormat, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    }
}
