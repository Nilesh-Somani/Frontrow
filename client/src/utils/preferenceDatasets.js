/**
 * Comprehensive datasets for Language, Currency, and Timezone preferences.
 * Standards-compliant, utilizing Intl APIs where available with rich metadata.
 */

// Comprehensive world languages with native and English names
export const COMPREHENSIVE_LANGUAGES = [
    { value: "en", label: "English", nativeName: "English", region: "Global" },
    { value: "hi", label: "हिन्दी (Hindi)", nativeName: "हिन्दी", region: "India" },
    { value: "es", label: "Español (Spanish)", nativeName: "Español", region: "Spain / Latin America" },
    { value: "fr", label: "Français (French)", nativeName: "Français", region: "France / Global" },
    { value: "de", label: "Deutsch (German)", nativeName: "Deutsch", region: "Germany / Austria" },
    { value: "zh", label: "简体中文 (Chinese)", nativeName: "简体中文", region: "China" },
    { value: "ja", label: "日本語 (Japanese)", nativeName: "日本語", region: "Japan" },
    { value: "ar", label: "العربية (Arabic)", nativeName: "العربية", region: "Middle East" },
    { value: "pt", label: "Português (Portuguese)", nativeName: "Português", region: "Brazil / Portugal" },
    { value: "ru", label: "Русский (Russian)", nativeName: "Русский", region: "Eastern Europe" },
    { value: "bn", label: "বাংলা (Bengali)", nativeName: "বাংলা", region: "India / Bangladesh" },
    { value: "pa", label: "ਪੰਜਾਬੀ (Punjabi)", nativeName: "ਪੰਜਾਬੀ", region: "India / Pakistan" },
    { value: "mr", label: "मराठी (Marathi)", nativeName: "मराठी", region: "India" },
    { value: "ta", label: "தமிழ் (Tamil)", nativeName: "தமிழ்", region: "India / Sri Lanka" },
    { value: "te", label: "తెలుగు (Telugu)", nativeName: "తెలుగు", region: "India" },
    { value: "gu", label: "ગુજરાતી (Gujarati)", nativeName: "ગુજરાતી", region: "India" },
    { value: "kn", label: "ಕನ್ನಡ (Kannada)", nativeName: "ಕನ್ನಡ", region: "India" },
    { value: "ml", label: "മലയാളം (Malayalam)", nativeName: "മലയാളം", region: "India" },
    { value: "ko", label: "한국어 (Korean)", nativeName: "한국어", region: "South Korea" },
    { value: "it", label: "Italiano (Italian)", nativeName: "Italiano", region: "Italy" },
    { value: "tr", label: "Türkçe (Turkish)", nativeName: "Türkçe", region: "Turkey" },
    { value: "nl", label: "Nederlands (Dutch)", nativeName: "Nederlands", region: "Netherlands" },
    { value: "pl", label: "Polski (Polish)", nativeName: "Polski", region: "Poland" },
    { value: "sv", label: "Svenska (Swedish)", nativeName: "Svenska", region: "Sweden" },
    { value: "vi", label: "Tiếng Việt (Vietnamese)", nativeName: "Tiếng Việt", region: "Vietnam" },
    { value: "th", label: "ไทย (Thai)", nativeName: "ไทย", region: "Thailand" },
    { value: "id", label: "Bahasa Indonesia (Indonesian)", nativeName: "Bahasa Indonesia", region: "Indonesia" },
    { value: "el", label: "Ελληνικά (Greek)", nativeName: "Ελληνικά", region: "Greece" },
    { value: "he", label: "עברית (Hebrew)", nativeName: "עברית", region: "Israel" },
    { value: "ur", label: "اردو (Urdu)", nativeName: "اردو", region: "Pakistan / India" },
    { value: "fa", label: "فارسی (Persian)", nativeName: "فارسی", region: "Iran" },
    { value: "ms", label: "Bahasa Melayu (Malay)", nativeName: "Bahasa Melayu", region: "Malaysia" },
    { value: "uk", label: "Українська (Ukrainian)", nativeName: "Українська", region: "Ukraine" },
    { value: "cs", label: "Čeština (Czech)", nativeName: "Čeština", region: "Czechia" },
    { value: "ro", label: "Română (Romanian)", nativeName: "Română", region: "Romania" },
    { value: "hu", label: "Magyar (Hungarian)", nativeName: "Magyar", region: "Hungary" },
    { value: "da", label: "Dansk (Danish)", nativeName: "Dansk", region: "Denmark" },
    { value: "fi", label: "Suomi (Finnish)", nativeName: "Suomi", region: "Finland" },
    { value: "no", label: "Norsk (Norwegian)", nativeName: "Norsk", region: "Norway" },
    { value: "fil", label: "Filipino (Tagalog)", nativeName: "Filipino", region: "Philippines" },
    { value: "sw", label: "Kiswahili (Swahili)", nativeName: "Kiswahili", region: "East Africa" },
];

/**
 * Builds the comprehensive Currency dataset.
 * Combines Intl.supportedValuesOf('currency') with localized names and symbols.
 */
function buildCurrencyDataset() {
    let codes = [];
    if (typeof Intl !== "undefined" && typeof Intl.supportedValuesOf === "function") {
        try {
            codes = Intl.supportedValuesOf("currency");
        } catch {
            codes = [];
        }
    }
    if (!codes || codes.length === 0) {
        codes = [
            "USD", "INR", "EUR", "GBP", "JPY", "CAD", "AUD", "CHF", "CNY", "AED",
            "SGD", "NZD", "BRL", "MXN", "KRW", "SEK", "NOK", "DKK", "ZAR", "RUB",
            "THB", "IDR", "MYR", "PHP", "VND", "PLN", "TRY", "SAR", "HKD", "TWD"
        ];
    }

    const popularCodes = ["INR", "USD", "EUR", "GBP", "JPY", "CAD", "AUD", "AED", "SGD", "CHF"];
    const displayNames = typeof Intl !== "undefined" && Intl.DisplayNames
        ? new Intl.DisplayNames(["en"], { type: "currency" })
        : null;

    const list = codes.map((code) => {
        let name = code;
        let symbol = code;
        try {
            if (displayNames) {
                name = displayNames.of(code) || code;
            }
            const parts = new Intl.NumberFormat("en", {
                style: "currency",
                currency: code,
                currencyDisplay: "narrowSymbol",
            }).formatToParts(1);
            const symPart = parts.find((p) => p.type === "currency");
            if (symPart) symbol = symPart.value;
        } catch {
            // fallback
        }

        const label = symbol !== code ? `${code} (${symbol}) - ${name}` : `${code} - ${name}`;
        return {
            value: code,
            label,
            code,
            symbol,
            name,
            isPopular: popularCodes.includes(code),
        };
    });

    // Sort popular to top, then alphabetical
    return list.sort((a, b) => {
        if (a.isPopular && !b.isPopular) return -1;
        if (!a.isPopular && b.isPopular) return 1;
        return a.code.localeCompare(b.code);
    });
}

export const COMPREHENSIVE_CURRENCIES = buildCurrencyDataset();

/**
 * Builds the comprehensive Timezone dataset.
 * Combines Intl.supportedValuesOf('timeZone') with formatted GMT/UTC offsets.
 */
function buildTimezoneDataset() {
    let zones = [];
    if (typeof Intl !== "undefined" && typeof Intl.supportedValuesOf === "function") {
        try {
            zones = Intl.supportedValuesOf("timeZone");
        } catch {
            zones = [];
        }
    }
    if (!zones || zones.length === 0) {
        zones = [
            "UTC", "Asia/Kolkata", "America/New_York", "America/Los_Angeles",
            "America/Chicago", "Europe/London", "Europe/Paris", "Europe/Berlin",
            "Asia/Tokyo", "Asia/Dubai", "Asia/Singapore", "Australia/Sydney"
        ];
    } else {
        if (!zones.includes("Asia/Kolkata") && zones.includes("Asia/Calcutta")) {
            zones.push("Asia/Kolkata");
        }
    }

    const popularZones = [
        "Asia/Kolkata", "UTC", "America/New_York", "America/Los_Angeles",
        "America/Chicago", "Europe/London", "Europe/Paris", "Europe/Berlin",
        "Asia/Dubai", "Asia/Singapore", "Asia/Tokyo", "Australia/Sydney"
    ];

    const now = new Date();

    const list = zones.map((tz) => {
        let offsetStr = "UTC";
        try {
            const parts = new Intl.DateTimeFormat("en-US", {
                timeZone: tz,
                timeZoneName: "shortOffset",
            }).formatToParts(now);
            const tzPart = parts.find((p) => p.type === "timeZoneName");
            if (tzPart && tzPart.value) {
                offsetStr = tzPart.value.replace("GMT", "UTC");
            }
        } catch {
            // fallback
        }

        const label = `${tz} (${offsetStr})`;
        return {
            value: tz,
            label,
            timezone: tz,
            offset: offsetStr,
            isPopular: popularZones.includes(tz),
        };
    });

    return list.sort((a, b) => {
        if (a.isPopular && !b.isPopular) return -1;
        if (!a.isPopular && b.isPopular) return 1;
        return a.value.localeCompare(b.value);
    });
}

export const COMPREHENSIVE_TIMEZONES = buildTimezoneDataset();

/**
 * Intelligent Guest Preference Detection
 */
export function detectGuestLanguage() {
    if (typeof navigator === "undefined") return "en";
    const raw = navigator.languages?.[0] || navigator.language || "en";
    const primary = raw.split("-")[0].toLowerCase();
    const match = COMPREHENSIVE_LANGUAGES.find(
        (l) => l.value.toLowerCase() === raw.toLowerCase() || l.value.toLowerCase() === primary
    );
    return match ? match.value : "en";
}

export function detectGuestTimezone() {
    if (typeof Intl === "undefined" || !Intl.DateTimeFormat) return "Asia/Kolkata";
    try {
        const resolved = Intl.DateTimeFormat().resolvedOptions().timeZone;
        if (resolved && COMPREHENSIVE_TIMEZONES.some((t) => t.value === resolved)) {
            return resolved;
        }
    } catch {
        // fallback
    }
    return "Asia/Kolkata";
}

export const DEFAULT_CURRENCY = "INR";
export const DEFAULT_NUMBER_FORMAT = "1,000.00";

export const COMPREHENSIVE_NUMBER_FORMATS = [
    { value: "1,000.00", label: "1,000.00 — International (Comma thousands, dot decimal)", example: "1,234,567.89" },
    { value: "1,00,000.00", label: "1,00,000.00 — Indian / South Asian (Lakh/Crore)", example: "12,34,567.89" },
    { value: "1.000,00", label: "1.000,00 — European (Dot thousands, comma decimal)", example: "1.234.567,89" },
    { value: "1 000,00", label: "1 000,00 — ISO / Space separator (Space thousands, comma decimal)", example: "1 234 567,89" },
];

export function detectGuestCurrency() {
    if (typeof navigator === "undefined") return DEFAULT_CURRENCY;

    const tz = detectGuestTimezone();
    if (tz.startsWith("Asia/Kolkata") || tz.startsWith("Asia/Calcutta")) {
        return "INR";
    }

    const rawLocale = (navigator.languages?.[0] || navigator.language || "").toUpperCase();
    const parts = rawLocale.split("-");
    const region = parts.length > 1 ? parts[1] : "";

    const REGION_CURRENCY_MAP = {
        IN: "INR",
        GB: "GBP",
        UK: "GBP",
        EU: "EUR",
        DE: "EUR",
        FR: "EUR",
        ES: "EUR",
        IT: "EUR",
        NL: "EUR",
        JP: "JPY",
        CA: "CAD",
        AU: "AUD",
        AE: "AED",
        SG: "SGD",
        NZ: "NZD",
        CH: "CHF",
        CN: "CNY",
        BR: "BRL",
        MX: "MXN",
        KR: "KRW",
        SE: "SEK",
        NO: "NOK",
        DK: "DKK",
        ZA: "ZAR",
        RU: "RUB",
        TH: "THB",
        ID: "IDR",
        MY: "MYR",
        PH: "PHP",
        VN: "VND",
        SA: "SAR",
    };

    if (region && REGION_CURRENCY_MAP[region]) {
        return REGION_CURRENCY_MAP[region];
    }

    if (region === "US" && tz.startsWith("America/")) {
        return "USD";
    }

    return DEFAULT_CURRENCY;
}

export function detectGuestNumberFormat() {
    return DEFAULT_NUMBER_FORMAT;
}

export const COMPREHENSIVE_DATE_FORMATS = [
    { value: "MMM D, YYYY", label: "MMM D, YYYY (e.g. Dec 7, 2026)", example: "Dec 7, 2026" },
    { value: "D MMM YYYY", label: "D MMM YYYY (e.g. 7 Dec 2026)", example: "7 Dec 2026" },
    { value: "MMMM D, YYYY", label: "MMMM D, YYYY (e.g. December 7, 2026)", example: "December 7, 2026" },
    { value: "DD/MM/YYYY", label: "DD/MM/YYYY (e.g. 07/12/2026)", example: "07/12/2026" },
    { value: "MM/DD/YYYY", label: "MM/DD/YYYY (e.g. 12/07/2026)", example: "12/07/2026" },
    { value: "YYYY-MM-DD", label: "YYYY-MM-DD (e.g. 2026-12-07)", example: "2026-12-07" },
    { value: "DD-MM-YYYY", label: "DD-MM-YYYY (e.g. 07-12-2026)", example: "07-12-2026" },
];

export function detectGuestDateFormat() {
    if (typeof navigator === "undefined") return "MMM D, YYYY";
    const rawLocale = (navigator.languages?.[0] || navigator.language || "").toUpperCase();
    const parts = rawLocale.split("-");
    const region = parts.length > 1 ? parts[1] : parts[0];

    if (region === "US" || region === "PH") return "MM/DD/YYYY";
    if (region === "JP" || region === "CN" || region === "KR" || region === "SE" || region === "CA") {
        return "YYYY-MM-DD";
    }
    if (region === "IN" || region === "GB" || region === "UK" || region === "AU" || region === "DE" || region === "FR") {
        return "DD/MM/YYYY";
    }
    return "MMM D, YYYY";
}

export function detectGuestPreferences() {
    return {
        language: detectGuestLanguage(),
        currency: detectGuestCurrency(),
        timezone: detectGuestTimezone(),
        dateFormat: detectGuestDateFormat(),
        numberFormat: detectGuestNumberFormat(),
    };
}
