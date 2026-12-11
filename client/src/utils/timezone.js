/**
 * Centralized Timezone-Aware Date & Time Formatter
 * Provides canonical conversion, viewer formatting, user-preferred date formatting,
 * and event-local displays.
 */

import {
    parseStartTimeToHoursMinutes,
    parseDateParts,
    formatDatePartsByPattern,
    getActiveDateFormat,
} from "./dateUtils.js";

function extractDatePartsInTimezone(date, timeZone = "Asia/Kolkata") {
    try {
        const formatted = new Intl.DateTimeFormat("en-CA", {
            timeZone: timeZone || "Asia/Kolkata",
            year: "numeric",
            month: "2-digit",
            day: "2-digit",
        }).format(date);
        const parts = parseDateParts(formatted);
        if (parts) return parts;
    } catch {
        // Fallback to UTC
        try {
            const formatted = new Intl.DateTimeFormat("en-CA", {
                timeZone: "UTC",
                year: "numeric",
                month: "2-digit",
                day: "2-digit",
            }).format(date);
            const parts = parseDateParts(formatted);
            if (parts) return parts;
        } catch {
            // ignore
        }
    }
    return {
        year: date.getFullYear(),
        month: date.getMonth(),
        day: date.getDate(),
    };
}

/**
 * Format a Date or date string in a specific timezone, honoring user's dateFormat preference
 */
export const formatDateTimeInTimezone = (
    dateInput,
    timeZone = "Asia/Kolkata",
    options = {},
    locale = "en-US"
) => {
    if (!dateInput) return "";
    const date = new Date(dateInput);
    if (isNaN(date.getTime())) return "";

    const { dateFormat, ...intlOverrides } = options || {};
    const tz = timeZone || "Asia/Kolkata";
    const safeLocale = locale || "en-US";

    const hasExplicitDateSuppression =
        Object.prototype.hasOwnProperty.call(intlOverrides, "year") &&
        intlOverrides.year === undefined &&
        intlOverrides.month === undefined &&
        intlOverrides.day === undefined;

    const hasExplicitTimeSuppression =
        Object.prototype.hasOwnProperty.call(intlOverrides, "hour") &&
        intlOverrides.hour === undefined &&
        intlOverrides.minute === undefined;

    const hasCustomPartialDate =
        (Object.prototype.hasOwnProperty.call(intlOverrides, "year") ||
            Object.prototype.hasOwnProperty.call(intlOverrides, "month") ||
            Object.prototype.hasOwnProperty.call(intlOverrides, "day") ||
            Object.prototype.hasOwnProperty.call(intlOverrides, "weekday")) &&
        !hasExplicitDateSuppression;

    // If caller passed custom partial Intl date options (like { year: "numeric", month: "short", day: undefined }), use Intl directly
    if (hasCustomPartialDate) {
        const defaultOptions = {
            timeZone: tz,
            year: "numeric",
            month: "short",
            day: "numeric",
            hour: "numeric",
            minute: "2-digit",
            hour12: true,
            ...intlOverrides,
        };
        try {
            return new Intl.DateTimeFormat(safeLocale, defaultOptions).format(date);
        } catch {
            try {
                return new Intl.DateTimeFormat(safeLocale, { ...defaultOptions, timeZone: "UTC" }).format(date);
            } catch {
                return date.toLocaleString();
            }
        }
    }

    // Time-only mode
    if (hasExplicitDateSuppression) {
        const timeOpts = {
            timeZone: tz,
            hour: "numeric",
            minute: "2-digit",
            hour12: true,
            ...intlOverrides,
        };
        try {
            return new Intl.DateTimeFormat(safeLocale, timeOpts).format(date);
        } catch {
            try {
                return new Intl.DateTimeFormat(safeLocale, { ...timeOpts, timeZone: "UTC" }).format(date);
            } catch {
                return date.toLocaleTimeString();
            }
        }
    }

    const activeFmt = dateFormat || getActiveDateFormat();
    const parts = extractDatePartsInTimezone(date, tz);
    const dateStr = formatDatePartsByPattern(parts, activeFmt, safeLocale);

    // Date-only mode
    if (hasExplicitTimeSuppression) {
        return dateStr;
    }

    // Date + Time mode
    const timeOpts = {
        timeZone: tz,
        hour: "numeric",
        minute: "2-digit",
        hour12: true,
        ...intlOverrides,
    };
    let timeStr = "";
    try {
        timeStr = new Intl.DateTimeFormat(safeLocale, timeOpts).format(date);
    } catch {
        try {
            timeStr = new Intl.DateTimeFormat(safeLocale, { ...timeOpts, timeZone: "UTC" }).format(date);
        } catch {
            timeStr = date.toLocaleTimeString();
        }
    }

    return timeStr ? `${dateStr}, ${timeStr}` : dateStr;
};

/**
 * Format date only in timezone using user's dateFormat preference
 */
export const formatDate = (
    dateInput,
    timeZone = "Asia/Kolkata",
    locale = "en-US",
    options = {}
) => {
    return formatDateTimeInTimezone(
        dateInput,
        timeZone,
        {
            hour: undefined,
            minute: undefined,
            hour12: undefined,
            ...options,
        },
        locale
    );
};

/**
 * Format time only in timezone
 */
export const formatTime = (
    dateInput,
    timeZone = "Asia/Kolkata",
    locale = "en-US",
    options = {}
) => {
    return formatDateTimeInTimezone(
        dateInput,
        timeZone,
        {
            year: undefined,
            month: undefined,
            day: undefined,
            hour: "numeric",
            minute: "2-digit",
            hour12: true,
            ...options,
        },
        locale
    );
};

export const formatTimeInTimezone = (
    dateInput,
    timeZone = "Asia/Kolkata",
    locale = "en-US"
) => {
    return formatTime(dateInput, timeZone, locale);
};

/**
 * Convert local date + time in event timezone to canonical UTC Date
 */
export function getCanonicalEventDate(event) {
    if (!event) return null;
    if (event.startsAt) {
        const d = new Date(event.startsAt);
        if (!isNaN(d.getTime())) return d;
    }
    if (!event.date) return null;

    const base = new Date(event.date);
    if (isNaN(base.getTime())) return null;

    const timeStr = event.startTime || "10:00 AM";
    const { hours, minutes } = parseStartTimeToHoursMinutes(timeStr);
    const year = base.getUTCFullYear();
    const month = base.getUTCMonth();
    const day = base.getUTCDate();

    try {
        const tz = event.timezone || "Asia/Kolkata";
        const utcArbitrary = new Date(Date.UTC(year, month, day, hours, minutes, 0, 0));
        const invDate = new Date(utcArbitrary.toLocaleString("en-US", { timeZone: "UTC" }));
        const tzDate = new Date(utcArbitrary.toLocaleString("en-US", { timeZone: tz }));
        const diff = tzDate.getTime() - invDate.getTime();
        return new Date(utcArbitrary.getTime() - diff);
    } catch {
        const d = new Date(base.getTime());
        d.setHours(hours, minutes, 0, 0);
        return d;
    }
}

/**
 * Format event date & time for a viewer, converting from canonical event time
 * to viewer timezone, while optionally showing the organizer's event-local time.
 */
export function formatEventSchedule(
    event,
    viewerTimezone = "Asia/Kolkata",
    viewerLocale = "en-US",
    showLocalBadge = true,
    dateFormat = null
) {
    if (!event) return { dateStr: "", timeStr: "", fullDisplay: "" };

    const canonical = getCanonicalEventDate(event);
    const fmtOpts = dateFormat ? { dateFormat } : {};
    if (!canonical) {
        return {
            dateStr: event.date ? formatDate(event.date, viewerTimezone, viewerLocale, fmtOpts) : "",
            timeStr: event.startTime || "",
            fullDisplay: event.startTime || "",
        };
    }

    const viewerTz = viewerTimezone || "Asia/Kolkata";
    const eventTz = event.timezone || "Asia/Kolkata";

    const viewerDateStr = formatDate(canonical, viewerTz, viewerLocale, fmtOpts);
    const viewerTimeStr = formatTime(canonical, viewerTz, viewerLocale);

    let fullDisplay = `${viewerDateStr} at ${viewerTimeStr}`;

    // If viewer timezone is different from event's intended timezone, expose event-local time
    if (showLocalBadge && eventTz && eventTz !== viewerTz) {
        const localTimeStr = formatTime(canonical, eventTz, viewerLocale);
        fullDisplay += ` (${localTimeStr} ${eventTz.split("/").pop()?.replace(/_/g, " ")})`;
    }

    return {
        dateStr: viewerDateStr,
        timeStr: viewerTimeStr,
        fullDisplay,
        canonical,
    };
}
