/**
 * Preference Validation Utilities
 * Validates submitted language, currency, and timezone against standards.
 */

// Cached set of standard IANA timezones and ISO currencies
const SUPPORTED_TIMEZONES = new Set(
    typeof Intl !== "undefined" && typeof Intl.supportedValuesOf === "function"
        ? Intl.supportedValuesOf("timeZone")
        : ["UTC", "Asia/Kolkata", "America/New_York", "Europe/London", "Asia/Tokyo"]
);

const SUPPORTED_CURRENCIES = new Set(
    typeof Intl !== "undefined" && typeof Intl.supportedValuesOf === "function"
        ? Intl.supportedValuesOf("currency")
        : ["USD", "INR", "EUR", "GBP", "JPY", "CAD", "AUD"]
);

export function isValidLanguage(lang) {
    if (!lang || typeof lang !== "string") return false;
    const clean = lang.trim();
    // Validates ISO 639-1 / BCP-47 pattern like 'en', 'hi', 'en-US', 'zh-Hans'
    return /^[a-zA-Z]{2,4}(-[a-zA-Z0-9]{2,8})?$/.test(clean);
}

export function isValidCurrency(curr) {
    if (!curr || typeof curr !== "string") return false;
    const code = curr.trim().toUpperCase();
    return SUPPORTED_CURRENCIES.has(code);
}

export function isValidTimezone(tz) {
    if (!tz || typeof tz !== "string") return false;
    const clean = tz.trim();
    if (clean === "UTC" || clean === "GMT" || clean === "Asia/Kolkata" || clean === "Asia/Calcutta") return true;
    return SUPPORTED_TIMEZONES.has(clean);
}

export const SUPPORTED_DATE_FORMATS = [
    "DD/MM/YYYY",
    "MM/DD/YYYY",
    "YYYY-MM-DD",
    "DD-MM-YYYY",
    "MMM D, YYYY",
    "D MMM YYYY",
    "MMMM D, YYYY",
];

const SUPPORTED_DATE_FORMAT_SET = new Set(SUPPORTED_DATE_FORMATS);

export const SUPPORTED_NUMBER_FORMATS = [
    "1,000.00",
    "1,00,000.00",
    "1.000,00",
    "1 000,00",
];

const SUPPORTED_NUMBER_FORMAT_SET = new Set(SUPPORTED_NUMBER_FORMATS);

export function isValidTheme(theme) {
    if (!theme || typeof theme !== "string") return false;
    const clean = theme.trim().toLowerCase();
    return clean === "light" || clean === "dark" || clean === "system";
}

export function isValidDateFormat(dateFormat) {
    if (!dateFormat || typeof dateFormat !== "string") return false;
    return SUPPORTED_DATE_FORMAT_SET.has(dateFormat.trim());
}

export function isValidNumberFormat(numberFormat) {
    if (!numberFormat || typeof numberFormat !== "string") return false;
    return SUPPORTED_NUMBER_FORMAT_SET.has(numberFormat.trim());
}

export function validatePreferences({ language, currency, timezone, theme, dateFormat, numberFormat }) {
    const errors = [];
    if (language !== undefined && !isValidLanguage(language)) {
        errors.push(`Invalid language code "${language}". Must be a valid locale identifier (e.g. en, hi, es).`);
    }
    if (currency !== undefined && !isValidCurrency(currency)) {
        errors.push(`Invalid currency code "${currency}". Must be a standard 3-letter ISO 4217 currency.`);
    }
    if (timezone !== undefined && !isValidTimezone(timezone)) {
        errors.push(`Invalid timezone "${timezone}". Must be a valid IANA timezone identifier (e.g. Asia/Kolkata, America/New_York).`);
    }
    if (theme !== undefined && !isValidTheme(theme)) {
        errors.push(`Invalid theme "${theme}". Must be one of: light, dark, system.`);
    }
    if (dateFormat !== undefined && !isValidDateFormat(dateFormat)) {
        errors.push(`Invalid dateFormat "${dateFormat}". Must be one of: ${SUPPORTED_DATE_FORMATS.join(", ")}.`);
    }
    if (numberFormat !== undefined && !isValidNumberFormat(numberFormat)) {
        errors.push(`Invalid numberFormat "${numberFormat}". Must be one of: ${SUPPORTED_NUMBER_FORMATS.join(", ")}.`);
    }
    return {
        isValid: errors.length === 0,
        errors,
    };
}
