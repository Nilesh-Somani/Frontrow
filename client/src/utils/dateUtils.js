/**
 * Canonical Date, Time, and Calendar Utilities
 *
 * Provides timezone-safe ISO date ("YYYY-MM-DD") parsing, validation,
 * calendar matrix construction, date arithmetic, range boundary checks,
 * and locale-aware formatting for the global DatePicker component and
 * date-driven workflows across Frontrow.
 *
 * Architectural Invariant:
 * All date-only values in state, URLs, and API query payloads use the
 * canonical "YYYY-MM-DD" format. Parsing "YYYY-MM-DD" strings is performed
 * via integer decomposition rather than `new Date("YYYY-MM-DD")` to prevent
 * UTC-midnight-to-local-timezone off-by-one day shifts.
 */

/**
 * Parses a 12-hour ("10:00 AM", "2:30 PM") or 24-hour ("14:30") time string
 * into `{ hours, minutes }`. Defaults to `{ hours: 10, minutes: 0 }`.
 *
 * @param {string} timeStr
 * @returns {{ hours: number, minutes: number }}
 */
export function parseStartTimeToHoursMinutes(timeStr) {
    if (!timeStr || typeof timeStr !== "string") {
        return { hours: 10, minutes: 0 };
    }
    const clean = timeStr.trim();
    // 12-hour format: "10:00 AM", "2:30 pm", "12:00 AM"
    const ampmMatch = clean.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)?$/i);
    if (ampmMatch) {
        let hours = parseInt(ampmMatch[1], 10);
        const minutes = parseInt(ampmMatch[2], 10);
        const modifier = ampmMatch[3]?.toUpperCase();
        if (modifier === "PM" && hours < 12) hours += 12;
        if (modifier === "AM" && hours === 12) hours = 0;
        return {
            hours: Math.min(23, Math.max(0, hours)),
            minutes: Math.min(59, Math.max(0, minutes)),
        };
    }
    // 24-hour format: "14:30"
    const h24Match = clean.match(/^(\d{1,2}):(\d{2})$/);
    if (h24Match) {
        const hours = parseInt(h24Match[1], 10);
        const minutes = parseInt(h24Match[2], 10);
        return {
            hours: Math.min(23, Math.max(0, hours)),
            minutes: Math.min(59, Math.max(0, minutes)),
        };
    }
    return { hours: 10, minutes: 0 };
}

/**
 * Parses a `"HH:mm"` (or `"h:mm AM/PM"`) string into `{ hours24, minutes }`.
 */
export function parseTimeValue(val) {
    if (!val || typeof val !== "string") return null;
    const clean = val.trim();
    const match24 = clean.match(/^(\d{1,2}):(\d{2})$/);
    if (match24) {
        const h = parseInt(match24[1], 10);
        const m = parseInt(match24[2], 10);
        if (h >= 0 && h <= 23 && m >= 0 && m <= 59) {
            return { hours24: h, minutes: m };
        }
    }
    const match12 = clean.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
    if (match12) {
        let h = parseInt(match12[1], 10);
        const m = parseInt(match12[2], 10);
        const period = match12[3].toUpperCase();
        if (h < 1 || h > 12 || m < 0 || m > 59) return null;
        if (period === "PM" && h < 12) h += 12;
        if (period === "AM" && h === 12) h = 0;
        return { hours24: h, minutes: m };
    }
    return null;
}

/**
 * Formats `{ hours24, minutes }` into canonical `"HH:mm"` string.
 */
export function formatTime24(hours24, minutes) {
    const h = String(Math.max(0, Math.min(23, Number(hours24) || 0))).padStart(
        2,
        "0"
    );
    const m = String(Math.max(0, Math.min(59, Number(minutes) || 0))).padStart(
        2,
        "0"
    );
    return `${h}:${m}`;
}

/**
 * Formats a `"HH:mm"` string into human-readable 12-hour `"hh:mm AM/PM"` or 24-hour display.
 */
export function formatTimeDisplay(val, use24Hour = false) {
    const parsed = parseTimeValue(val);
    if (!parsed) return "";
    if (use24Hour) {
        return formatTime24(parsed.hours24, parsed.minutes);
    }
    const period = parsed.hours24 >= 12 ? "PM" : "AM";
    const hour12 = parsed.hours24 % 12 || 12;
    return `${String(hour12).padStart(2, "0")}:${String(
        parsed.minutes
    ).padStart(2, "0")} ${period}`;
}

/**
 * Returns the exact number of days in a given month (0-indexed: 0 = Jan, 11 = Dec)
 * for the specified 4-digit year, accounting for leap years.
 *
 * @param {number} year - Full year (e.g. 2026)
 * @param {number} month - 0-indexed month (0..11)
 * @returns {number} Number of days in the month (28..31)
 */
export function getDaysInMonth(year, month) {
    return new Date(year, month + 1, 0).getDate();
}

/**
 * Formats integer `{ year, month, day }` (where `month` is 0-indexed 0..11)
 * into a canonical zero-padded `"YYYY-MM-DD"` string.
 *
 * @param {number} year - 4-digit year
 * @param {number} month - 0-indexed month (0..11)
 * @param {number} day - 1-indexed day of month (1..31)
 * @returns {string} Canonical "YYYY-MM-DD" string
 */
export function formatPartsToISO(year, month, day) {
    const y = String(year).padStart(4, "0");
    const m = String(month + 1).padStart(2, "0");
    const d = String(day).padStart(2, "0");
    return `${y}-${m}-${d}`;
}

/**
 * Parses a date input (`"YYYY-MM-DD"`, ISO timestamp `"2026-11-16T00:00:00.000Z"`,
 * or `Date` object) into validated integer parts `{ year, month, day }` where
 * `month` is 0-indexed (`0..11`) and `day` is `1..31`.
 *
 * Rejects invalid calendar dates such as `"2026-02-30"` or `"2026-13-01"`.
 *
 * @param {string | Date | null | undefined} value
 * @returns {{ year: number, month: number, day: number } | null}
 */
export function parseDateParts(value) {
    if (!value) return null;

    if (value instanceof Date) {
        if (Number.isNaN(value.getTime())) return null;
        return {
            year: value.getFullYear(),
            month: value.getMonth(),
            day: value.getDate(),
        };
    }

    if (typeof value !== "string") return null;
    const trimmed = value.trim();
    if (!trimmed) return null;

    // Extract YYYY-MM-DD prefix if it's an ISO string like "2026-11-16T00:00:00.000Z"
    const datePart = trimmed.includes("T") ? trimmed.split("T")[0] : trimmed;
    const match = datePart.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!match) return null;

    const year = parseInt(match[1], 10);
    const monthOneBased = parseInt(match[2], 10);
    const day = parseInt(match[3], 10);

    if (year < 1000 || year > 9999) return null;
    if (monthOneBased < 1 || monthOneBased > 12) return null;

    const month = monthOneBased - 1;
    const maxDays = getDaysInMonth(year, month);
    if (day < 1 || day > maxDays) return null;

    return { year, month, day };
}

/**
 * Normalizes any valid date input (`"YYYY-MM-DD"`, ISO timestamp, or `Date`)
 * into a canonical `"YYYY-MM-DD"` string, or returns `""` if invalid/empty.
 *
 * @param {string | Date | null | undefined} value
 * @returns {string} Canonical "YYYY-MM-DD" or ""
 */
export function normalizeDateString(value) {
    const parts = parseDateParts(value);
    if (!parts) return "";
    return formatPartsToISO(parts.year, parts.month, parts.day);
}

/**
 * Returns today's local date in canonical `"YYYY-MM-DD"` format.
 *
 * @param {Date} [now] - Optional reference Date instance (for deterministic testing)
 * @returns {string}
 */
export function getTodayISO(now = new Date()) {
    return formatPartsToISO(now.getFullYear(), now.getMonth(), now.getDate());
}

/**
 * Compares two date values in canonical `"YYYY-MM-DD"` order.
 * Returns `-1` if `dateA < dateB`, `0` if equal, `1` if `dateA > dateB`,
 * or `null` if either input is not a valid date.
 *
 * @param {string | Date} dateA
 * @param {string | Date} dateB
 * @returns {-1 | 0 | 1 | null}
 */
export function compareDateStrings(dateA, dateB) {
    const normA = normalizeDateString(dateA);
    const normB = normalizeDateString(dateB);
    if (!normA || !normB) return null;
    if (normA < normB) return -1;
    if (normA > normB) return 1;
    return 0;
}

/**
 * Determines whether a given date is disabled according to `min`, `max`,
 * and `disabledDates` constraints.
 *
 * @param {string | Date} dateValue - Candidate date to check
 * @param {Object} [constraints]
 * @param {string} [constraints.min] - Minimum allowed date ("YYYY-MM-DD")
 * @param {string} [constraints.max] - Maximum allowed date ("YYYY-MM-DD")
 * @param {Array<string> | Set<string> | ((dateStr: string, dateObj: Date) => boolean)} [constraints.disabledDates]
 * @returns {boolean} True if the date is disabled / unselectable
 */
export function isDateDisabled(dateValue, { min, max, disabledDates } = {}) {
    const parts = parseDateParts(dateValue);
    if (!parts) return true;

    const norm = formatPartsToISO(parts.year, parts.month, parts.day);
    const normMin = normalizeDateString(min);
    const normMax = normalizeDateString(max);

    if (normMin && norm < normMin) return true;
    if (normMax && norm > normMax) return true;

    if (disabledDates) {
        if (typeof disabledDates === "function") {
            const localDateObj = new Date(parts.year, parts.month, parts.day);
            return Boolean(disabledDates(norm, localDateObj));
        }
        if (Array.isArray(disabledDates)) {
            return disabledDates.some((d) => normalizeDateString(d) === norm);
        }
        if (disabledDates instanceof Set) {
            return disabledDates.has(norm);
        }
    }

    return false;
}

/**
 * Clamps a canonical `"YYYY-MM-DD"` date string into the `[min, max]` interval.
 *
 * @param {string} dateValue
 * @param {{ min?: string, max?: string }} [bounds]
 * @returns {string}
 */
export function clampDateToRange(dateValue, { min, max } = {}) {
    const norm = normalizeDateString(dateValue);
    if (!norm) return "";

    const normMin = normalizeDateString(min);
    const normMax = normalizeDateString(max);

    // If both min and max exist and min > max (inverted bounds), prefer min
    if (normMin && normMax && normMin > normMax) {
        return normMin;
    }
    if (normMin && norm < normMin) return normMin;
    if (normMax && norm > normMax) return normMax;
    return norm;
}

/**
 * Adds (or subtracts) a number of calendar days to a `"YYYY-MM-DD"` string
 * and returns the resulting canonical `"YYYY-MM-DD"` string.
 *
 * @param {string} dateStr - Starting date ("YYYY-MM-DD")
 * @param {number} deltaDays - Number of days to add (positive or negative)
 * @returns {string} Resulting "YYYY-MM-DD" string
 */
export function addDaysISO(dateStr, deltaDays) {
    const parts = parseDateParts(dateStr);
    if (!parts) return "";
    const d = new Date(parts.year, parts.month, parts.day + Number(deltaDays || 0));
    return formatPartsToISO(d.getFullYear(), d.getMonth(), d.getDate());
}

/**
 * Adds (or subtracts) a number of calendar months to a `"YYYY-MM-DD"` string,
 * clamping the day of the month to the target month's maximum days
 * (e.g. `"2026-01-31"` + 1 month -> `"2026-02-28"`).
 *
 * @param {string} dateStr - Starting date ("YYYY-MM-DD")
 * @param {number} deltaMonths - Number of months to add (positive or negative)
 * @returns {string} Resulting "YYYY-MM-DD" string
 */
export function addMonthsISO(dateStr, deltaMonths) {
    const parts = parseDateParts(dateStr);
    if (!parts) return "";

    const totalMonths = parts.year * 12 + parts.month + Number(deltaMonths || 0);
    const targetYear = Math.floor(totalMonths / 12);
    const targetMonth = ((totalMonths % 12) + 12) % 12;
    const maxDay = getDaysInMonth(targetYear, targetMonth);
    const clampedDay = Math.min(parts.day, maxDay);

    return formatPartsToISO(targetYear, targetMonth, clampedDay);
}

/**
 * Adds (or subtracts) a number of calendar years to a `"YYYY-MM-DD"` string,
 * clamping Feb 29 on leap years to Feb 28 on non-leap years.
 *
 * @param {string} dateStr - Starting date ("YYYY-MM-DD")
 * @param {number} deltaYears - Number of years to add (positive or negative)
 * @returns {string} Resulting "YYYY-MM-DD" string
 */
export function addYearsISO(dateStr, deltaYears) {
    return addMonthsISO(dateStr, Number(deltaYears || 0) * 12);
}

/**
 * Constructs a 42-cell (6 weeks × 7 days) calendar grid matrix for a given
 * `year` and 0-indexed `month` (`0..11`).
 *
 * Includes trailing days from the previous month and leading days from the
 * next month so the calendar popup maintains a stable height across all months.
 *
 * @param {number} year - 4-digit year (e.g. 2026)
 * @param {number} month - 0-indexed month (0 = January .. 11 = December)
 * @param {Object} [options]
 * @param {0 | 1} [options.firstDayOfWeek=0] - 0 for Sunday, 1 for Monday
 * @param {string} [options.min] - Minimum selectable date ("YYYY-MM-DD")
 * @param {string} [options.max] - Maximum selectable date ("YYYY-MM-DD")
 * @param {Array<string> | Set<string> | Function} [options.disabledDates]
 * @param {string} [options.selectedDate] - Currently selected date ("YYYY-MM-DD")
 * @param {string} [options.todayDate] - Today's date ("YYYY-MM-DD", defaults to getTodayISO())
 * @returns {Array<{
 *   dateStr: string,
 *   day: number,
 *   month: number,
 *   year: number,
 *   isCurrentMonth: boolean,
 *   isPrevMonth: boolean,
 *   isNextMonth: boolean,
 *   isToday: boolean,
 *   isSelected: boolean,
 *   isDisabled: boolean,
 *   isWeekend: boolean,
 *   dayOfWeek: number
 * }>}
 */
export function buildCalendarGrid(
    year,
    month,
    {
        firstDayOfWeek = 0,
        min,
        max,
        disabledDates,
        selectedDate,
        todayDate = getTodayISO(),
    } = {}
) {
    const normSelected = normalizeDateString(selectedDate);
    const normToday = normalizeDateString(todayDate) || getTodayISO();
    const startOffset = firstDayOfWeek === 1 ? 1 : 0;

    const firstOfMonth = new Date(year, month, 1);
    const firstDayIndex = firstOfMonth.getDay(); // 0 (Sun) .. 6 (Sat)
    const leadingDaysCount = (firstDayIndex - startOffset + 7) % 7;

    const daysInCurrentMonth = getDaysInMonth(year, month);

    // Previous month year & month
    const prevMonthYear = month === 0 ? year - 1 : year;
    const prevMonth = month === 0 ? 11 : month - 1;
    const daysInPrevMonth = getDaysInMonth(prevMonthYear, prevMonth);

    // Next month year & month
    const nextMonthYear = month === 11 ? year + 1 : year;
    const nextMonth = month === 11 ? 0 : month + 1;

    const cells = [];

    // 1. Trailing days from previous month
    for (let i = leadingDaysCount - 1; i >= 0; i--) {
        const day = daysInPrevMonth - i;
        const dateStr = formatPartsToISO(prevMonthYear, prevMonth, day);
        const dayOfWeek = new Date(prevMonthYear, prevMonth, day).getDay();
        cells.push({
            dateStr,
            day,
            month: prevMonth,
            year: prevMonthYear,
            isCurrentMonth: false,
            isPrevMonth: true,
            isNextMonth: false,
            isToday: dateStr === normToday,
            isSelected: Boolean(normSelected && dateStr === normSelected),
            isDisabled: isDateDisabled(dateStr, { min, max, disabledDates }),
            isWeekend: dayOfWeek === 0 || dayOfWeek === 6,
            dayOfWeek,
        });
    }

    // 2. Days of the active month
    for (let day = 1; day <= daysInCurrentMonth; day++) {
        const dateStr = formatPartsToISO(year, month, day);
        const dayOfWeek = new Date(year, month, day).getDay();
        cells.push({
            dateStr,
            day,
            month,
            year,
            isCurrentMonth: true,
            isPrevMonth: false,
            isNextMonth: false,
            isToday: dateStr === normToday,
            isSelected: Boolean(normSelected && dateStr === normSelected),
            isDisabled: isDateDisabled(dateStr, { min, max, disabledDates }),
            isWeekend: dayOfWeek === 0 || dayOfWeek === 6,
            dayOfWeek,
        });
    }

    // 3. Leading days from next month to fill 42 cells (6 full rows)
    const remainingCells = 42 - cells.length;
    for (let day = 1; day <= remainingCells; day++) {
        const dateStr = formatPartsToISO(nextMonthYear, nextMonth, day);
        const dayOfWeek = new Date(nextMonthYear, nextMonth, day).getDay();
        cells.push({
            dateStr,
            day,
            month: nextMonth,
            year: nextMonthYear,
            isCurrentMonth: false,
            isPrevMonth: false,
            isNextMonth: true,
            isToday: dateStr === normToday,
            isSelected: Boolean(normSelected && dateStr === normSelected),
            isDisabled: isDateDisabled(dateStr, { min, max, disabledDates }),
            isWeekend: dayOfWeek === 0 || dayOfWeek === 6,
            dayOfWeek,
        });
    }

    return cells;
}

export const SUPPORTED_DATE_FORMATS = Object.freeze([
    "DD/MM/YYYY",
    "MM/DD/YYYY",
    "YYYY-MM-DD",
    "DD-MM-YYYY",
    "MMM D, YYYY",
    "D MMM YYYY",
    "MMMM D, YYYY",
]);

export const DEFAULT_DATE_FORMAT = "MMM D, YYYY";

let activeDateFormat = DEFAULT_DATE_FORMAT;

export function setActiveDateFormat(fmt) {
    if (fmt && SUPPORTED_DATE_FORMATS.includes(fmt)) {
        activeDateFormat = fmt;
    } else {
        activeDateFormat = DEFAULT_DATE_FORMAT;
    }
}

export function getActiveDateFormat() {
    return activeDateFormat;
}

/**
 * Formats integer `{ year, month, day }` (0-indexed month) according to a user-selected pattern.
 */
export function formatDatePartsByPattern(parts, pattern = getActiveDateFormat(), locale = "en-US") {
    if (!parts) return "";
    const { year, month, day } = parts;
    const yyyy = String(year).padStart(4, "0");
    const mm = String(month + 1).padStart(2, "0");
    const dd = String(day).padStart(2, "0");
    const dNum = String(day);
    const safeLocale = locale || "en-US";
    const localDate = new Date(year, month, day);

    const getMonthName = (style) => {
        try {
            return new Intl.DateTimeFormat(safeLocale, { month: style }).format(localDate);
        } catch {
            return new Intl.DateTimeFormat("en-US", { month: style }).format(localDate);
        }
    };

    switch (pattern) {
        case "DD/MM/YYYY":
            return `${dd}/${mm}/${yyyy}`;
        case "MM/DD/YYYY":
            return `${mm}/${dd}/${yyyy}`;
        case "YYYY-MM-DD":
            return `${yyyy}-${mm}-${dd}`;
        case "DD-MM-YYYY":
            return `${dd}-${mm}-${yyyy}`;
        case "D MMM YYYY":
            return `${dNum} ${getMonthName("short")} ${yyyy}`;
        case "MMMM D, YYYY":
            return `${getMonthName("long")} ${dNum}, ${yyyy}`;
        case "MMM D, YYYY":
        default:
            return `${getMonthName("short")} ${dNum}, ${yyyy}`;
    }
}

/**
 * Formats a date value for human-friendly display inside the DatePicker trigger.
 *
 * Supported `format` values:
 * - User dateFormat patterns: `"DD/MM/YYYY"`, `"MM/DD/YYYY"`, `"YYYY-MM-DD"`, `"DD-MM-YYYY"`, `"MMM D, YYYY"`, `"D MMM YYYY"`, `"MMMM D, YYYY"`
 * - `"medium"`: e.g. `"Nov 16, 2026"`
 * - `"short"`: e.g. `"11/16/2026"`
 * - `"long"`: e.g. `"November 16, 2026"`
 * - `"full"`: e.g. `"Mon, Nov 16, 2026"`
 * - `"iso"`: e.g. `"2026-11-16"`
 * - `"user"` (or omitted): uses global active date format preference
 * - Custom function: `(dateStr, parts) => string`
 *
 * @param {string | Date} value - Date value to format
 * @param {Object} [options]
 * @param {string | Function} [options.format]
 * @param {string} [options.locale="en-US"]
 * @returns {string} Formatted display string, or `""` if value is invalid/empty
 */
export function formatDisplayDate(value, { format = "user", locale = "en-US" } = {}) {
    const parts = parseDateParts(value);
    if (!parts) return "";

    const iso = formatPartsToISO(parts.year, parts.month, parts.day);
    if (typeof format === "function") {
        return format(iso, parts);
    }

    const effectiveFormat = !format || format === "user" ? getActiveDateFormat() : format;
    if (SUPPORTED_DATE_FORMATS.includes(effectiveFormat)) {
        return formatDatePartsByPattern(parts, effectiveFormat, locale);
    }

    if (effectiveFormat === "iso") {
        return iso;
    }

    const localDate = new Date(parts.year, parts.month, parts.day);
    const safeLocale = locale || "en-US";

    try {
        if (effectiveFormat === "short") {
            return new Intl.DateTimeFormat(safeLocale, {
                year: "numeric",
                month: "2-digit",
                day: "2-digit",
            }).format(localDate);
        }
        if (effectiveFormat === "long") {
            return new Intl.DateTimeFormat(safeLocale, {
                year: "numeric",
                month: "long",
                day: "numeric",
            }).format(localDate);
        }
        if (effectiveFormat === "full") {
            return new Intl.DateTimeFormat(safeLocale, {
                weekday: "short",
                year: "numeric",
                month: "short",
                day: "numeric",
            }).format(localDate);
        }
        // Default: "medium" -> "Nov 16, 2026"
        return new Intl.DateTimeFormat(safeLocale, {
            year: "numeric",
            month: "short",
            day: "numeric",
        }).format(localDate);
    } catch {
        return iso;
    }
}

/**
 * Generates an accessible screen-reader label (`aria-label`) for a calendar day cell.
 * Example: `"Monday, November 16, 2026 (Today, Selected)"`
 *
 * @param {string} dateStr - "YYYY-MM-DD"
 * @param {Object} [options]
 * @param {string} [options.locale="en-US"]
 * @param {boolean} [options.isToday=false]
 * @param {boolean} [options.isSelected=false]
 * @param {boolean} [options.isDisabled=false]
 * @returns {string}
 */
export function formatAccessibleDateLabel(
    dateStr,
    { locale = "en-US", isToday = false, isSelected = false, isDisabled = false } = {}
) {
    const parts = parseDateParts(dateStr);
    if (!parts) return String(dateStr || "");

    const localDate = new Date(parts.year, parts.month, parts.day);
    let baseLabel = dateStr;
    try {
        baseLabel = new Intl.DateTimeFormat(locale || "en-US", {
            weekday: "long",
            year: "numeric",
            month: "long",
            day: "numeric",
        }).format(localDate);
    } catch {
        baseLabel = dateStr;
    }

    const tags = [];
    if (isToday) tags.push("Today");
    if (isSelected) tags.push("Selected");
    if (isDisabled) tags.push("Unavailable");

    return tags.length > 0 ? `${baseLabel} (${tags.join(", ")})` : baseLabel;
}

/**
 * Returns localized weekday header labels (`short` display text and `long` screen-reader label)
 * ordered according to `firstDayOfWeek` (`0` = Sunday, `1` = Monday).
 *
 * @param {string} [locale="en-US"]
 * @param {0 | 1} [firstDayOfWeek=0]
 * @returns {Array<{ short: string, long: string, dayIndex: number }>}
 */
export function getWeekdayLabels(locale = "en-US", firstDayOfWeek = 0) {
    const safeLocale = locale || "en-US";
    // Reference Sunday: Jan 4, 2026 is a Sunday
    const baseSunday = new Date(2026, 0, 4);
    const items = [];

    for (let i = 0; i < 7; i++) {
        const dayIndex = (i + (firstDayOfWeek === 1 ? 1 : 0)) % 7;
        const d = new Date(
            baseSunday.getFullYear(),
            baseSunday.getMonth(),
            baseSunday.getDate() + dayIndex
        );
        let short = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"][dayIndex];
        let long = [
            "Sunday",
            "Monday",
            "Tuesday",
            "Wednesday",
            "Thursday",
            "Friday",
            "Saturday",
        ][dayIndex];

        try {
            short = new Intl.DateTimeFormat(safeLocale, { weekday: "short" })
                .format(d)
                .slice(0, 2);
            long = new Intl.DateTimeFormat(safeLocale, { weekday: "long" }).format(d);
        } catch {
            // Keep English fallback
        }
        items.push({ short, long, dayIndex });
    }

    return items;
}

/**
 * Returns localized month labels (0..11) in both `short` ("Jan") and `long` ("January") forms.
 *
 * @param {string} [locale="en-US"]
 * @returns {Array<{ index: number, short: string, long: string }>}
 */
export function getMonthLabels(locale = "en-US") {
    const safeLocale = locale || "en-US";
    const fallbackShort = [
        "Jan", "Feb", "Mar", "Apr", "May", "Jun",
        "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
    ];
    const fallbackLong = [
        "January", "February", "March", "April", "May", "June",
        "July", "August", "September", "October", "November", "December",
    ];

    return Array.from({ length: 12 }, (_, idx) => {
        const d = new Date(2026, idx, 1);
        let short = fallbackShort[idx];
        let long = fallbackLong[idx];
        try {
            short = new Intl.DateTimeFormat(safeLocale, { month: "short" }).format(d);
            long = new Intl.DateTimeFormat(safeLocale, { month: "long" }).format(d);
        } catch {
            // Keep English fallback
        }
        return { index: idx, short, long };
    });
}

/**
 * Generates standard quick-select date presets relative to `todayStr`.
 *
 * @param {string} [todayStr=getTodayISO()]
 * @returns {Array<{ label: string, value: string }>}
 */
export function getDefaultDatePresets(todayStr = getTodayISO()) {
    const normToday = normalizeDateString(todayStr) || getTodayISO();
    const parts = parseDateParts(normToday);
    if (!parts) return [];

    const tomorrow = addDaysISO(normToday, 1);
    const nextWeek = addDaysISO(normToday, 7);
    const nextMonth = addMonthsISO(normToday, 1);

    // Next Saturday (or today if Saturday)
    const dayOfWeek = new Date(parts.year, parts.month, parts.day).getDay();
    const daysUntilSaturday = (6 - dayOfWeek + 7) % 7 || 7;
    const weekend = addDaysISO(normToday, daysUntilSaturday);

    return [
        { label: "Today", value: normToday },
        { label: "Tomorrow", value: tomorrow },
        { label: "This Weekend", value: weekend },
        { label: "+7 Days", value: nextWeek },
        { label: "+1 Month", value: nextMonth },
    ];
}

/**
 * Computes viewport-aware adaptive sizing, scale density, and fixed coordinates
 * for the DatePicker calendar popover based on the viewable height and width
 * (`viewportWidth`, `viewportHeight`) and the trigger element's bounding rect.
 *
 * Guarantees:
 * 1. **Dynamic Component Scaling (`scaleMode`)**:
 *    - `"regular"`: Standard roomy desktop/tablet layout (width ~312px, 36px day cells).
 *    - `"compact"`: Medium-constrained viewports (`bestSpace < 360` or `viewportHeight < 640` or `viewportWidth < 360`),
 *      reducing cell size, header/footer padding, and width (~284px) so the calendar fits naturally.
 *    - `"ultra-compact"`: Tightly constrained viewports (`bestSpace < 285` or `viewportHeight < 480` or `viewportWidth < 310`,
 *      such as mobile landscape or split-screen windows), shrinking cell dimensions (26px) and spacing (~260px).
 * 2. **Zero Out-of-View Overflow**:
 *    - Flips between `"bottom"` and `"top"` depending on available vertical space.
 *    - If neither `"bottom"` nor `"top"` alone has sufficient height (e.g. trigger is vertically centered
 *      inside a very short viewport), activates `"viewport-fit"` mode to anchor within `[padding, viewportHeight - padding]`
 *      using the full viewable height of the screen.
 *    - Clamps `left`, `width`, `maxWidth`, and `maxHeight` so the popover never exceeds
 *      `[padding, viewportWidth - padding]` horizontally or `[padding, viewportHeight - padding]` vertically.
 *
 * @param {Object} params
 * @param {{ top: number, bottom: number, left: number, right: number, width: number, height: number }} params.triggerRect
 * @param {number} params.viewportWidth - Viewable window width in px
 * @param {number} params.viewportHeight - Viewable window height in px
 * @param {"auto" | "top" | "bottom"} [params.direction="auto"]
 * @param {"auto" | "start" | "center" | "end"} [params.align="auto"]
 * @param {boolean} [params.hasPresets=false]
 * @param {number} [params.viewportPadding=8]
 * @param {number} [params.gap=6]
 * @returns {{
 *   top: number | "auto",
 *   bottom: number | "auto",
 *   left: number,
 *   width: number,
 *   maxWidth: number,
 *   maxHeight: number,
 *   placement: "bottom" | "top" | "viewport-fit",
 *   scaleMode: "regular" | "compact" | "ultra-compact",
 *   isReady: boolean
 * }}
 */
export function computeAdaptivePopoverMetrics({
    triggerRect,
    viewportWidth,
    viewportHeight,
    direction = "auto",
    align = "auto",
    hasPresets = false,
    viewportPadding = 8,
    gap = 6,
} = {}) {
    const safeVw = Math.max(240, Number(viewportWidth) || 1024);
    const safeVh = Math.max(200, Number(viewportHeight) || 768);
    const pad = Math.max(4, Number(viewportPadding) || 8);
    const rect = triggerRect || {
        top: 100,
        bottom: 140,
        left: 16,
        right: 260,
        width: 244,
        height: 40,
    };

    const spaceBelow = Math.max(0, safeVh - rect.bottom - pad - gap);
    const spaceAbove = Math.max(0, rect.top - pad - gap);
    const bestVerticalSpace = Math.max(spaceBelow, spaceAbove);

    // 1. Determine adaptive scale mode based on viewable height, width, and available space
    let scaleMode = "regular";
    if (
        bestVerticalSpace < 285 ||
        safeVh < 480 ||
        safeVw < 310
    ) {
        scaleMode = "ultra-compact";
    } else if (
        bestVerticalSpace < 365 ||
        safeVh < 640 ||
        safeVw < 360
    ) {
        scaleMode = "compact";
    }

    // Estimated natural heights per scale mode
    const presetExtra = hasPresets ? (scaleMode === "ultra-compact" ? 28 : 34) : 0;
    const naturalHeight =
        (scaleMode === "ultra-compact"
            ? 250
            : scaleMode === "compact"
            ? 300
            : 356) + presetExtra;

    // 2. Determine width clamped strictly to viewable width
    const maxAllowedWidth = Math.max(200, safeVw - pad * 2);
    const preferredBaseWidth =
        scaleMode === "ultra-compact"
            ? 264
            : scaleMode === "compact"
            ? 288
            : 312;
    const width = Math.round(Math.min(maxAllowedWidth, preferredBaseWidth));

    // 3. Determine horizontal `left` position with collision flipping and strict clamping
    let rawLeft = rect.left;
    if (align === "end") {
        rawLeft = rect.right - width;
    } else if (align === "center") {
        rawLeft = rect.left + (rect.width - width) / 2;
    } else {
        // "start" or "auto": flip to right-aligned if overflowing right edge
        const overflowsRight = rect.left + width > safeVw - pad;
        if (overflowsRight && rect.right - width >= pad) {
            rawLeft = rect.right - width;
        }
    }
    const left = Math.round(
        Math.max(pad, Math.min(rawLeft, safeVw - width - pad))
    );

    // 4. Determine vertical placement ("bottom" | "top" | "viewport-fit") & maxHeight
    let placement = "bottom";
    if (direction === "top") {
        placement = spaceAbove < 180 && spaceBelow > spaceAbove ? "bottom" : "top";
    } else if (direction === "bottom") {
        placement = spaceBelow < 180 && spaceAbove > spaceBelow ? "top" : "bottom";
    } else {
        // Auto: prefer bottom if it fits naturalHeight; otherwise flip to top if top has more space
        if (spaceBelow >= naturalHeight) {
            placement = "bottom";
        } else if (spaceAbove >= naturalHeight) {
            placement = "top";
        } else {
            placement = spaceAbove > spaceBelow ? "top" : "bottom";
        }
    }

    const chosenSpace = placement === "bottom" ? spaceBelow : spaceAbove;
    const fullViewportAvailable = Math.max(160, safeVh - pad * 2);

    let top = "auto";
    let bottom = "auto";
    let maxHeight = Math.round(Math.min(440, Math.max(160, chosenSpace)));

    // If both above and below the trigger are too cramped (< 220px) because the trigger is
    // near the vertical middle of a short viewport, fit within the full viewable viewport height
    if (chosenSpace < 220 && fullViewportAvailable > chosenSpace + 32) {
        placement = "viewport-fit";
        const effectiveBoxHeight = Math.min(naturalHeight, fullViewportAvailable);
        const idealTop = rect.top + rect.height / 2 - effectiveBoxHeight / 2;
        top = Math.round(
            Math.max(pad, Math.min(idealTop, safeVh - pad - effectiveBoxHeight))
        );
        maxHeight = Math.max(160, Math.min(440, safeVh - top - pad));
        bottom = "auto";
    } else if (placement === "bottom") {
        const rawTop = Math.round(rect.bottom + gap);
        const maxTop = Math.max(pad, safeVh - pad - Math.min(naturalHeight, maxHeight));
        top = Math.max(pad, Math.min(rawTop, maxTop));
        maxHeight = Math.max(160, Math.min(440, safeVh - top - pad));
    } else {
        // placement === "top": anchor via `bottom` so the popup grows upward from trigger.top
        const rawBottom = Math.round(safeVh - rect.top + gap);
        const maxBottom = Math.max(pad, safeVh - pad - Math.min(naturalHeight, maxHeight));
        bottom = Math.max(pad, Math.min(rawBottom, maxBottom));
        maxHeight = Math.max(160, Math.min(440, safeVh - bottom - pad));
    }

    return {
        top,
        bottom,
        left,
        width,
        maxWidth: maxAllowedWidth,
        maxHeight: Math.round(maxHeight),
        placement,
        scaleMode,
        isReady: true,
    };
}

