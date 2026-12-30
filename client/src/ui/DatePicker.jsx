import {
    useState,
    useRef,
    useEffect,
    useId,
    useCallback,
    useMemo,
    useContext,
    forwardRef,
} from "react";
import { createPortal } from "react-dom";
import { ReactReduxContext } from "react-redux";
import {
    CalendarOutlineIcon,
    ArrowLeftIcon,
    ArrowRightIcon,
} from "../components/Icon";
import FormFieldError from "./FormFieldError";
import { notifyOverlayOpened, notifyOverlayClosed } from "../utils/overlayCoordinator";
import {
    normalizeDateString,
    parseDateParts,
    formatPartsToISO,
    getTodayISO,
    isDateDisabled,
    clampDateToRange,
    addDaysISO,
    addMonthsISO,
    addYearsISO,
    buildCalendarGrid,
    formatDisplayDate,
    formatAccessibleDateLabel,
    getWeekdayLabels,
    getMonthLabels,
    getDefaultDatePresets,
    computeAdaptivePopoverMetrics,
    getActiveDateFormat,
} from "../utils/dateUtils";

const VIEWPORT_PADDING = 8;
const POPUP_GAP = 6;
const POPUP_WIDTH = 312;
const YEAR_PAGE_SIZE = 20;

/**
 * Cohesive structural variants for the global DatePicker component.
 * Matches the visual language of `Dropdown.jsx`, `Input.jsx`, and `Tooltip.jsx`.
 */
export const DATEPICKER_VARIANTS = Object.freeze({
    form: {
        trigger:
            "bg-white dark:bg-gray-900 border-gray-300 dark:border-gray-700 text-gray-900 dark:text-gray-100 shadow-2xs",
        popup:
            "bg-white dark:bg-gray-850 border border-gray-200 dark:border-gray-700 text-gray-900 dark:text-gray-100 shadow-2xl ring-1 ring-black/5 dark:ring-white/10",
        header:
            "border-b border-gray-100 dark:border-gray-750 bg-gray-50/70 dark:bg-gray-800/80",
        footer:
            "border-t border-gray-100 dark:border-gray-750 bg-gray-50/60 dark:bg-gray-800/60",
    },
    filter: {
        trigger:
            "bg-white dark:bg-gray-800 border-gray-300 dark:border-gray-700 text-gray-800 dark:text-gray-100 shadow-2xs font-medium",
        popup:
            "bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-900 dark:text-gray-100 shadow-2xl ring-1 ring-black/5 dark:ring-white/10",
        header:
            "border-b border-gray-100 dark:border-gray-700 bg-gray-50/80 dark:bg-gray-750",
        footer:
            "border-t border-gray-100 dark:border-gray-700 bg-gray-50/60 dark:bg-gray-750",
    },
    admin: {
        trigger:
            "bg-white dark:bg-gray-800 border-gray-300 dark:border-gray-700 text-gray-800 dark:text-gray-200 shadow-2xs",
        popup:
            "bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-900 dark:text-gray-100 shadow-2xl ring-1 ring-black/5 dark:ring-white/10",
        header:
            "border-b border-gray-100 dark:border-gray-700 bg-gray-50/80 dark:bg-gray-750",
        footer:
            "border-t border-gray-100 dark:border-gray-700 bg-gray-50/60 dark:bg-gray-750",
    },
    hero: {
        trigger:
            "bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700 text-gray-900 dark:text-gray-100 shadow-2xs",
        popup:
            "bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-900 dark:text-gray-100 shadow-2xl ring-1 ring-black/5 dark:ring-white/10",
        header:
            "border-b border-gray-100 dark:border-gray-700 bg-purple-50/40 dark:bg-gray-750",
        footer:
            "border-t border-gray-100 dark:border-gray-700 bg-gray-50/60 dark:bg-gray-750",
    },
    settings: {
        trigger:
            "bg-white dark:bg-gray-900 border-gray-300 dark:border-gray-600 text-gray-900 dark:text-gray-100 shadow-2xs",
        popup:
            "bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-900 dark:text-gray-100 shadow-2xl ring-1 ring-black/5 dark:ring-white/10",
        header:
            "border-b border-gray-100 dark:border-gray-700 bg-gray-50/70 dark:bg-gray-750",
        footer:
            "border-t border-gray-100 dark:border-gray-700 bg-gray-50/60 dark:bg-gray-750",
    },
    compact: {
        trigger:
            "bg-white dark:bg-gray-900 border-gray-300 dark:border-gray-700 text-gray-900 dark:text-gray-100 shadow-2xs",
        popup:
            "bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-900 dark:text-gray-100 shadow-xl ring-1 ring-black/5 dark:ring-white/10",
        header:
            "border-b border-gray-100 dark:border-gray-700 bg-gray-50/70 dark:bg-gray-750",
        footer:
            "border-t border-gray-100 dark:border-gray-700 bg-gray-50/60 dark:bg-gray-750",
    },
});

/**
 * Customizable color accent palettes.
 * Controls focus rings, selected day badges, today indicators, hover states, and action buttons.
 */
export const ACCENT_THEMES = Object.freeze({
    purple: {
        focusRing:
            "hover:border-purple-400 dark:hover:border-purple-500 focus:border-purple-600 dark:focus:border-purple-400 focus:ring-2 focus:ring-purple-100 dark:focus:ring-purple-900/40",
        openRing:
            "border-purple-600 dark:border-purple-400 ring-2 ring-purple-100 dark:ring-purple-900/40",
        iconActive: "text-purple-600 dark:text-purple-400",
        selectedDay:
            "bg-purple-600 dark:bg-purple-500 text-white font-semibold shadow-xs hover:bg-purple-700 dark:hover:bg-purple-600",
        todayRing:
            "ring-1 ring-purple-500 dark:ring-purple-400 text-purple-700 dark:text-purple-300 font-semibold",
        hoverDay:
            "hover:bg-purple-50 dark:hover:bg-purple-950/50 hover:text-purple-700 dark:hover:text-purple-300",
        focusedDay: "ring-2 ring-purple-400 dark:ring-purple-500 ring-offset-1 dark:ring-offset-gray-800",
        actionText:
            "text-purple-600 dark:text-purple-400 hover:text-purple-800 dark:hover:text-purple-300 hover:bg-purple-50 dark:hover:bg-purple-950/40",
        presetActive:
            "bg-purple-100 dark:bg-purple-950/70 text-purple-700 dark:text-purple-300 border-purple-300 dark:border-purple-700",
    },
    teal: {
        focusRing:
            "hover:border-teal-400 dark:hover:border-teal-500 focus:border-teal-600 dark:focus:border-teal-400 focus:ring-2 focus:ring-teal-100 dark:focus:ring-teal-900/40",
        openRing:
            "border-teal-600 dark:border-teal-400 ring-2 ring-teal-100 dark:ring-teal-900/40",
        iconActive: "text-teal-600 dark:text-teal-400",
        selectedDay:
            "bg-teal-600 dark:bg-teal-500 text-white font-semibold shadow-xs hover:bg-teal-700 dark:hover:bg-teal-600",
        todayRing:
            "ring-1 ring-teal-500 dark:ring-teal-400 text-teal-700 dark:text-teal-300 font-semibold",
        hoverDay:
            "hover:bg-teal-50 dark:hover:bg-teal-950/50 hover:text-teal-700 dark:hover:text-teal-300",
        focusedDay: "ring-2 ring-teal-400 dark:ring-teal-500 ring-offset-1 dark:ring-offset-gray-800",
        actionText:
            "text-teal-600 dark:text-teal-400 hover:text-teal-800 dark:hover:text-teal-300 hover:bg-teal-50 dark:hover:bg-teal-950/40",
        presetActive:
            "bg-teal-100 dark:bg-teal-950/70 text-teal-700 dark:text-teal-300 border-teal-300 dark:border-teal-700",
    },
    indigo: {
        focusRing:
            "hover:border-indigo-400 dark:hover:border-indigo-500 focus:border-indigo-600 dark:focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100 dark:focus:ring-indigo-900/40",
        openRing:
            "border-indigo-600 dark:border-indigo-400 ring-2 ring-indigo-100 dark:ring-indigo-900/40",
        iconActive: "text-indigo-600 dark:text-indigo-400",
        selectedDay:
            "bg-indigo-600 dark:bg-indigo-500 text-white font-semibold shadow-xs hover:bg-indigo-700 dark:hover:bg-indigo-600",
        todayRing:
            "ring-1 ring-indigo-500 dark:ring-indigo-400 text-indigo-700 dark:text-indigo-300 font-semibold",
        hoverDay:
            "hover:bg-indigo-50 dark:hover:bg-indigo-950/50 hover:text-indigo-700 dark:hover:text-indigo-300",
        focusedDay: "ring-2 ring-indigo-400 dark:ring-indigo-500 ring-offset-1 dark:ring-offset-gray-800",
        actionText:
            "text-indigo-600 dark:text-indigo-400 hover:text-indigo-800 dark:hover:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-indigo-950/40",
        presetActive:
            "bg-indigo-100 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 border-indigo-300 dark:border-indigo-700",
    },
    blue: {
        focusRing:
            "hover:border-blue-400 dark:hover:border-blue-500 focus:border-blue-600 dark:focus:border-blue-400 focus:ring-2 focus:ring-blue-100 dark:focus:ring-blue-900/40",
        openRing:
            "border-blue-600 dark:border-blue-400 ring-2 ring-blue-100 dark:ring-blue-900/40",
        iconActive: "text-blue-600 dark:text-blue-400",
        selectedDay:
            "bg-blue-600 dark:bg-blue-500 text-white font-semibold shadow-xs hover:bg-blue-700 dark:hover:bg-blue-600",
        todayRing:
            "ring-1 ring-blue-500 dark:ring-blue-400 text-blue-700 dark:text-blue-300 font-semibold",
        hoverDay:
            "hover:bg-blue-50 dark:hover:bg-blue-950/50 hover:text-blue-700 dark:hover:text-blue-300",
        focusedDay: "ring-2 ring-blue-400 dark:ring-blue-500 ring-offset-1 dark:ring-offset-gray-800",
        actionText:
            "text-blue-600 dark:text-blue-400 hover:text-blue-800 dark:hover:text-blue-300 hover:bg-blue-50 dark:hover:bg-blue-950/40",
        presetActive:
            "bg-blue-100 dark:bg-blue-950/70 text-blue-700 dark:text-blue-300 border-blue-300 dark:border-blue-700",
    },
    emerald: {
        focusRing:
            "hover:border-emerald-400 dark:hover:border-emerald-500 focus:border-emerald-600 dark:focus:border-emerald-400 focus:ring-2 focus:ring-emerald-100 dark:focus:ring-emerald-900/40",
        openRing:
            "border-emerald-600 dark:border-emerald-400 ring-2 ring-emerald-100 dark:ring-emerald-900/40",
        iconActive: "text-emerald-600 dark:text-emerald-400",
        selectedDay:
            "bg-emerald-600 dark:bg-emerald-500 text-white font-semibold shadow-xs hover:bg-emerald-700 dark:hover:bg-emerald-600",
        todayRing:
            "ring-1 ring-emerald-500 dark:ring-emerald-400 text-emerald-700 dark:text-emerald-300 font-semibold",
        hoverDay:
            "hover:bg-emerald-50 dark:hover:bg-emerald-950/50 hover:text-emerald-700 dark:hover:text-emerald-300",
        focusedDay: "ring-2 ring-emerald-400 dark:ring-emerald-500 ring-offset-1 dark:ring-offset-gray-800",
        actionText:
            "text-emerald-600 dark:text-emerald-400 hover:text-emerald-800 dark:hover:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/40",
        presetActive:
            "bg-emerald-100 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-700",
    },
    rose: {
        focusRing:
            "hover:border-rose-400 dark:hover:border-rose-500 focus:border-rose-600 dark:focus:border-rose-400 focus:ring-2 focus:ring-rose-100 dark:focus:ring-rose-900/40",
        openRing:
            "border-rose-600 dark:border-rose-400 ring-2 ring-rose-100 dark:ring-rose-900/40",
        iconActive: "text-rose-600 dark:text-rose-400",
        selectedDay:
            "bg-rose-600 dark:bg-rose-500 text-white font-semibold shadow-xs hover:bg-rose-700 dark:hover:bg-rose-600",
        todayRing:
            "ring-1 ring-rose-500 dark:ring-rose-400 text-rose-700 dark:text-rose-300 font-semibold",
        hoverDay:
            "hover:bg-rose-50 dark:hover:bg-rose-950/50 hover:text-rose-700 dark:hover:text-rose-300",
        focusedDay: "ring-2 ring-rose-400 dark:ring-rose-500 ring-offset-1 dark:ring-offset-gray-800",
        actionText:
            "text-rose-600 dark:text-rose-400 hover:text-rose-800 dark:hover:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40",
        presetActive:
            "bg-rose-100 dark:bg-rose-950/70 text-rose-700 dark:text-rose-300 border-rose-300 dark:border-rose-700",
    },
    amber: {
        focusRing:
            "hover:border-amber-400 dark:hover:border-amber-500 focus:border-amber-600 dark:focus:border-amber-400 focus:ring-2 focus:ring-amber-100 dark:focus:ring-amber-900/40",
        openRing:
            "border-amber-600 dark:border-amber-400 ring-2 ring-amber-100 dark:ring-amber-900/40",
        iconActive: "text-amber-600 dark:text-amber-400",
        selectedDay:
            "bg-amber-600 dark:bg-amber-500 text-white font-semibold shadow-xs hover:bg-amber-700 dark:hover:bg-amber-600",
        todayRing:
            "ring-1 ring-amber-500 dark:ring-amber-400 text-amber-700 dark:text-amber-300 font-semibold",
        hoverDay:
            "hover:bg-amber-50 dark:hover:bg-amber-950/50 hover:text-amber-700 dark:hover:text-amber-300",
        focusedDay: "ring-2 ring-amber-400 dark:ring-amber-500 ring-offset-1 dark:ring-offset-gray-800",
        actionText:
            "text-amber-600 dark:text-amber-400 hover:text-amber-800 dark:hover:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/40",
        presetActive:
            "bg-amber-100 dark:bg-amber-950/70 text-amber-700 dark:text-amber-300 border-amber-300 dark:border-amber-700",
    },
});

const SIZE_STYLES = Object.freeze({
    sm: {
        trigger: "py-1.5 pl-8 pr-7 text-xs rounded-lg",
        iconWrap: "pl-2.5",
        iconSize: 15,
        clearWrap: "pr-2",
    },
    md: {
        trigger: "py-2.5 pl-10 pr-9 text-sm rounded-lg",
        iconWrap: "pl-3.5",
        iconSize: 18,
        clearWrap: "pr-2.5",
    },
    lg: {
        trigger: "py-3 pl-11 pr-10 text-sm sm:text-base rounded-lg",
        iconWrap: "pl-3.5",
        iconSize: 19,
        clearWrap: "pr-3",
    },
});

/**
 * Viewport-adaptive internal scale presets for the calendar popover.
 * Dynamically selected based on the viewable height and width (`scaleMode`)
 * so the calendar resizes itself to never overflow small or constrained screens.
 */
export const POPUP_SCALE_CLASSES = Object.freeze({
    regular: {
        headerPad: "px-3 py-2.5",
        headerTitle: "text-sm",
        navIconSize: 16,
        bodyPad: "p-3",
        weekdayText: "text-[11px] py-1 mb-1.5",
        weekSpacing: "space-y-1",
        dayGap: "gap-0.5",
        dayBtn: "w-9 h-9 rounded-lg text-xs",
        monthGrid: "grid-cols-3 gap-2 py-1",
        monthBtn: "py-2.5 px-2 text-xs rounded-lg",
        yearGrid: "grid-cols-4 gap-1.5 py-1",
        yearBtn: "py-2 px-1 text-xs rounded-lg",
        presetsPad: "px-3 py-2 gap-1.5",
        presetBtn: "px-2 py-0.5 text-[11px]",
        footerPad: "px-3 py-2 text-xs",
        footerBtn: "px-2.5 py-1",
    },
    compact: {
        headerPad: "px-2.5 py-2",
        headerTitle: "text-xs",
        navIconSize: 15,
        bodyPad: "p-2",
        weekdayText: "text-[10px] py-0.5 mb-1",
        weekSpacing: "space-y-0.5",
        dayGap: "gap-0.5",
        dayBtn: "w-7.5 h-7.5 rounded-md text-[11px]",
        monthGrid: "grid-cols-3 gap-1.5 py-0.5",
        monthBtn: "py-2 px-1.5 text-[11px] rounded-md",
        yearGrid: "grid-cols-4 gap-1 py-0.5",
        yearBtn: "py-1.5 px-1 text-[11px] rounded-md",
        presetsPad: "px-2.5 py-1.5 gap-1",
        presetBtn: "px-1.5 py-0.5 text-[10px]",
        footerPad: "px-2.5 py-1.5 text-[11px]",
        footerBtn: "px-2 py-0.5",
    },
    "ultra-compact": {
        headerPad: "px-2 py-1.5",
        headerTitle: "text-xs",
        navIconSize: 14,
        bodyPad: "p-1.5",
        weekdayText: "text-[10px] py-0 mb-0.5",
        weekSpacing: "space-y-0.5",
        dayGap: "gap-0.5",
        dayBtn: "w-6.5 h-6.5 rounded-md text-[10px]",
        monthGrid: "grid-cols-4 gap-1 py-0.5",
        monthBtn: "py-1.5 px-1 text-[10px] rounded-md",
        yearGrid: "grid-cols-5 gap-1 py-0.5",
        yearBtn: "py-1 px-0.5 text-[10px] rounded-md",
        presetsPad: "px-2 py-1 gap-1",
        presetBtn: "px-1.5 py-0.5 text-[10px]",
        footerPad: "px-2 py-1 text-[11px]",
        footerBtn: "px-1.5 py-0.5",
    },
});

/**
 * Reads the true viewable viewport width and height, respecting mobile
 * `window.visualViewport` (virtual keyboard, pinch-zoom, dynamic address bars)
 * and `document.documentElement.clientWidth/clientHeight`.
 */
function getViewableViewport() {
    if (typeof window === "undefined") {
        return { width: 1024, height: 768 };
    }
    const vw = Math.min(
        window.innerWidth || Infinity,
        document.documentElement?.clientWidth || Infinity,
        window.visualViewport?.width || Infinity
    );
    const vh = Math.min(
        window.innerHeight || Infinity,
        document.documentElement?.clientHeight || Infinity,
        window.visualViewport?.height || Infinity
    );
    return {
        width: Number.isFinite(vw) ? vw : 1024,
        height: Number.isFinite(vh) ? vh : 768,
    };
}

/**
 * Global Customizable & Viewport-Adaptive Accessible DatePicker Component
 *
 * Replaces all native `<input type="date">` controls across the application
 * with a unified, theme-aware, portal-rendered interactive calendar popover.
 *
 * Key Architectural Features:
 * 1. **Zero Native Browser Date Popups**: Eliminates inconsistent OS/browser date inputs
 *    in favor of a custom, theme-synchronized calendar experience.
 * 2. **Viewport-Adaptive Sizing & Collision Detection**:
 *    - Continuously tracks viewable height and width (`window.innerWidth/innerHeight`,
 *      `document.documentElement.clientWidth/clientHeight`, and `window.visualViewport`).
 *    - Dynamically adapts component size across 3 scale modes (`regular`, `compact`, `ultra-compact`)
 *      and constrains `width`, `maxWidth`, and `maxHeight` with internal flex scroll protection
 *      so the calendar never overflows or goes out of view on any page or screen size.
 *    - Performs both pre-render geometric placement (`bottom`, `top`, `viewport-fit`) and
 *      post-render DOM bounding-rect verification (`getBoundingClientRect`).
 * 3. **Full Theme & Variant Customization**:
 *    - `variant`: `"form"` | `"filter"` | `"admin"` | `"hero"` | `"settings"` | `"compact"`
 *    - `accent`: `"purple"` | `"teal"` | `"indigo"` | `"blue"` | `"emerald"` | `"rose"` | `"amber"`
 *    - `size`: `"sm"` | `"md"` | `"lg"`
 *    - Fine-grained class overrides (`className`, `triggerClassName`, `popupClassName`,
 *      `dayClassName`, `selectedDayClassName`, `headerClassName`, `footerClassName`, `theme`).
 * 4. **Multi-View Navigation (Days / Months / Years)**:
 *    - Day grid view (42 cells, 6 weeks × 7 days)
 *    - Month quick-switcher (12 months)
 *    - Year paginated grid (20 years per page) for rapid selection of historical dates
 *      such as Date of Birth as well as future event schedules.
 * 5. **WCAG 2.1 AA / WAI-ARIA Accessibility**:
 *    - `role="dialog"`, `role="grid"`, `aria-selected`, `aria-disabled`, `aria-current="date"`,
 *      and full screen-reader `aria-label` descriptions for every day cell.
 *    - Complete keyboard support: `ArrowLeft`/`ArrowRight` (±1 day), `ArrowUp`/`ArrowDown` (±7 days),
 *      `PageUp`/`PageDown` (±1 month), `Shift+PageUp`/`Shift+PageDown` (±1 year),
 *      `Home`/`End` (start/end of week), `Enter`/`Space` (select), `Escape` (close & restore focus),
 *      `T` (jump to Today), and `Backspace`/`Delete` (clear when focused on trigger).
 * 6. **Seamless Form & Sibling Field Integration**:
 *    - Supports both controlled (`value` + `onChange`) and uncontrolled (`defaultValue`) usage.
 *    - Emits `onChange(isoDateString, syntheticEvent)` so handlers expecting either `(val)` or
 *      `(val, event)` / `event.target.value` work effortlessly.
 *    - Synchronizes a visually hidden form input when `name` or `required` is set so native
 *      `<form>` `FormData` extraction and required field validation work out of the box.
 */
const DatePicker = forwardRef(function DatePicker(
    {
        // Field & form props
        label,
        description,
        helperText = "",
        error = "",
        value,
        defaultValue = "",
        onChange,
        onBlur,
        onFocus,
        min,
        max,
        disabledDates,
        disabled = false,
        readOnly = false,
        required = false,
        clearable = true,
        placeholder = "Select date",
        id,
        name,

        // Customization & theming props
        variant = "form", // "form" | "filter" | "admin" | "hero" | "settings" | "compact"
        accent = "purple", // "purple" | "teal" | "indigo" | "blue" | "emerald" | "rose" | "amber"
        size, // "sm" | "md" | "lg" (defaults based on variant)
        displayFormat, // optional override; defaults to user's dateFormat preference
        locale = "en-US",
        firstDayOfWeek = 0, // 0 = Sunday, 1 = Monday
        showTodayButton = true,
        showClearButton = true,
        showPresets = false,
        presets, // Optional custom presets array: [{ label, value }]
        closeOnSelect = true,
        icon: CustomIcon = null,

        // Positioning props
        direction = "auto", // "auto" | "top" | "bottom"
        align = "auto", // "auto" | "start" | "center" | "end"

        // Class overrides
        className = "",
        labelClassName = "",
        triggerClassName = "",
        popupClassName = "",
        headerClassName = "",
        dayClassName = "",
        selectedDayClassName = "",
        footerClassName = "",
        theme = {},
        ...rest
    },
    forwardedRef
) {
    const generatedId = useId();
    const inputId = id || (name ? `date-${name}` : `datepicker-${generatedId}`);
    const dialogId = `${inputId}-dialog`;
    const headerTitleId = `${inputId}-calendar-header`;
    const errorId = `${inputId}-error`;
    const helperId = `${inputId}-helper`;

    // Controlled vs uncontrolled state management
    const isControlled = value !== undefined;
    const [internalValue, setInternalValue] = useState(() =>
        normalizeDateString(defaultValue)
    );
    const [validationError, setValidationError] = useState("");
    const activeError = error || validationError;

    const normalizedValue = useMemo(
        () => normalizeDateString(isControlled ? value : internalValue),
        [isControlled, value, internalValue]
    );

    const normalizedMin = useMemo(() => normalizeDateString(min), [min]);
    const normalizedMax = useMemo(() => normalizeDateString(max), [max]);
    const todayISO = useMemo(() => getTodayISO(), []);

    // Resolve initial calendar view month/year from selected value, min/max bounds, or today
    const getInitialViewDate = useCallback(() => {
        if (normalizedValue) {
            const parts = parseDateParts(normalizedValue);
            if (parts) return { year: parts.year, month: parts.month, dateStr: normalizedValue };
        }
        const clampedToday = clampDateToRange(todayISO, {
            min: normalizedMin,
            max: normalizedMax,
        });
        const fallbackParts = parseDateParts(clampedToday || todayISO);
        return {
            year: fallbackParts ? fallbackParts.year : new Date().getFullYear(),
            month: fallbackParts ? fallbackParts.month : new Date().getMonth(),
            dateStr: clampedToday || todayISO,
        };
    }, [normalizedValue, todayISO, normalizedMin, normalizedMax]);

    const [open, setOpen] = useState(false);
    // "days" | "months" | "years"
    const [viewMode, setViewMode] = useState("days");
    const [viewYear, setViewYear] = useState(() => getInitialViewDate().year);
    const [viewMonth, setViewMonth] = useState(() => getInitialViewDate().month);
    const [focusedDateStr, setFocusedDateStr] = useState(
        () => getInitialViewDate().dateStr
    );
    const [yearPageStart, setYearPageStart] = useState(() => {
        const y = getInitialViewDate().year;
        return Math.floor(y / YEAR_PAGE_SIZE) * YEAR_PAGE_SIZE;
    });

    const [floatingCoords, setFloatingCoords] = useState({
        top: "auto",
        bottom: "auto",
        left: 16,
        width: POPUP_WIDTH,
        maxWidth: POPUP_WIDTH,
        maxHeight: 380,
        placement: "bottom",
        scaleMode: "regular",
        isReady: false,
    });

    const containerRef = useRef(null);
    const triggerRef = useRef(null);
    const popupRef = useRef(null);
    const dayButtonRefs = useRef({});

    // Resolve active variant, accent, and size presets
    const activeVariant = DATEPICKER_VARIANTS[variant] || DATEPICKER_VARIANTS.form;
    const activeAccent = ACCENT_THEMES[accent] || ACCENT_THEMES.purple;
    const effectiveSizeKey =
        size || (variant === "admin" || variant === "compact" ? "sm" : "md");
    const activeSize = SIZE_STYLES[effectiveSizeKey] || SIZE_STYLES.md;
    const activeScale =
        POPUP_SCALE_CLASSES[floatingCoords.scaleMode] ||
        POPUP_SCALE_CLASSES.regular;

    // Quick-select presets
    const resolvedPresets = useMemo(() => {
        if (!showPresets && !Array.isArray(presets)) return [];
        const rawPresets = Array.isArray(presets)
            ? presets
            : getDefaultDatePresets(todayISO);
        return rawPresets.map((p) => ({
            label: p.label,
            value: normalizeDateString(p.value),
            disabled: isDateDisabled(p.value, {
                min: normalizedMin,
                max: normalizedMax,
                disabledDates,
            }),
        }));
    }, [showPresets, presets, todayISO, normalizedMin, normalizedMax, disabledDates]);

    const hasPresetsBar = resolvedPresets.length > 0 && viewMode === "days";

    // Keep view month/year synced when external controlled value changes while closed
    useEffect(() => {
        if (!open && normalizedValue) {
            const parts = parseDateParts(normalizedValue);
            if (parts) {
                setViewYear(parts.year);
                setViewMonth(parts.month);
                setFocusedDateStr(normalizedValue);
                setYearPageStart(Math.floor(parts.year / YEAR_PAGE_SIZE) * YEAR_PAGE_SIZE);
            }
        }
    }, [normalizedValue, open]);

    /**
     * Viewport-aware adaptive sizing & collision detection for the portaled calendar popup.
     *
     * 1. Computes `scaleMode` ("regular" | "compact" | "ultra-compact"), `width`, `maxHeight`,
     *    and initial coordinates using `computeAdaptivePopoverMetrics`.
     * 2. Inspects the actual rendered DOM rectangle (`popupRef.current.getBoundingClientRect()`)
     *    when open so that if the rendered popup height/width ever approaches any viewport edge,
     *    it is immediately clamped inside `[VIEWPORT_PADDING, viewportDim - VIEWPORT_PADDING]`.
     */
    const updatePosition = useCallback(() => {
        if (!triggerRef.current || typeof window === "undefined") return;
        const triggerRect = triggerRef.current.getBoundingClientRect();
        const { width: viewportWidth, height: viewportHeight } = getViewableViewport();

        const metrics = computeAdaptivePopoverMetrics({
            triggerRect,
            viewportWidth,
            viewportHeight,
            direction,
            align,
            hasPresets: hasPresetsBar,
            viewportPadding: VIEWPORT_PADDING,
            gap: POPUP_GAP,
        });

        // Post-render actual DOM bounding check to guarantee 0px overflow on any screen
        if (popupRef.current) {
            const popupRect = popupRef.current.getBoundingClientRect();
            const actualHeight = popupRect.height;
            const actualWidth = popupRect.width || metrics.width;

            // Horizontal safety clamp using actual rendered width
            if (metrics.left + actualWidth > viewportWidth - VIEWPORT_PADDING) {
                metrics.left = Math.max(
                    VIEWPORT_PADDING,
                    Math.round(viewportWidth - actualWidth - VIEWPORT_PADDING)
                );
            }

            // Vertical safety clamp using actual rendered height
            if (
                metrics.top !== "auto" &&
                actualHeight > 0 &&
                metrics.top + actualHeight > viewportHeight - VIEWPORT_PADDING
            ) {
                const spaceAbove = triggerRect.top - VIEWPORT_PADDING - POPUP_GAP;
                const spaceBelow =
                    viewportHeight - triggerRect.bottom - VIEWPORT_PADDING - POPUP_GAP;

                // Flip to top if there is more room above
                if (
                    direction === "auto" &&
                    metrics.placement === "bottom" &&
                    spaceAbove > spaceBelow &&
                    spaceAbove >= Math.min(actualHeight, 200)
                ) {
                    metrics.placement = "top";
                    metrics.top = "auto";
                    metrics.bottom = Math.max(
                        VIEWPORT_PADDING,
                        Math.round(viewportHeight - triggerRect.top + POPUP_GAP)
                    );
                    metrics.maxHeight = Math.max(
                        160,
                        Math.round(viewportHeight - metrics.bottom - VIEWPORT_PADDING)
                    );
                } else {
                    // Otherwise shift `top` up so the bottom edge stays strictly inside viewport
                    metrics.top = Math.max(
                        VIEWPORT_PADDING,
                        Math.round(viewportHeight - actualHeight - VIEWPORT_PADDING)
                    );
                    metrics.maxHeight = Math.max(
                        160,
                        Math.round(viewportHeight - metrics.top - VIEWPORT_PADDING)
                    );
                }
            } else if (
                metrics.bottom !== "auto" &&
                actualHeight > 0 &&
                viewportHeight - metrics.bottom - actualHeight < VIEWPORT_PADDING
            ) {
                metrics.bottom = Math.max(
                    VIEWPORT_PADDING,
                    Math.round(viewportHeight - actualHeight - VIEWPORT_PADDING)
                );
                metrics.maxHeight = Math.max(
                    160,
                    Math.round(viewportHeight - metrics.bottom - VIEWPORT_PADDING)
                );
            }
        }

        setFloatingCoords(metrics);
    }, [direction, align, hasPresetsBar]);

    // Recalculate position and scale on open, viewMode change, window scroll/resize, and visualViewport changes
    useEffect(() => {
        if (!open) return;
        updatePosition();
        // Run a second pass on next animation frame to measure actual rendered DOM dimensions
        const rafId =
            typeof window !== "undefined" && window.requestAnimationFrame
                ? window.requestAnimationFrame(() => updatePosition())
                : null;

        const handleScrollOrResize = () => updatePosition();
        window.addEventListener("resize", handleScrollOrResize);
        window.addEventListener("scroll", handleScrollOrResize, true);
        window.visualViewport?.addEventListener("resize", handleScrollOrResize);
        window.visualViewport?.addEventListener("scroll", handleScrollOrResize);

        return () => {
            if (rafId && window.cancelAnimationFrame) {
                window.cancelAnimationFrame(rafId);
            }
            window.removeEventListener("resize", handleScrollOrResize);
            window.removeEventListener("scroll", handleScrollOrResize, true);
            window.visualViewport?.removeEventListener(
                "resize",
                handleScrollOrResize
            );
            window.visualViewport?.removeEventListener(
                "scroll",
                handleScrollOrResize
            );
        };
    }, [open, viewMode, updatePosition]);

    const closeCalendar = useCallback(() => {
        setOpen(false);
        setViewMode("days");
    }, []);

    // Coordinate mutual exclusion with other floating overlays
    useEffect(() => {
        if (open) {
            notifyOverlayOpened(dialogId, closeCalendar);
        } else {
            notifyOverlayClosed(dialogId);
        }
        return () => notifyOverlayClosed(dialogId);
    }, [open, dialogId, closeCalendar]);

    // Dismiss on outside pointerdown or capture-phase Escape key
    useEffect(() => {
        if (!open) return;

        const handlePointerDown = (e) => {
            const inTrigger = containerRef.current?.contains(e.target);
            const inPopup = popupRef.current?.contains(e.target);
            if (!inTrigger && !inPopup) {
                closeCalendar();
            }
        };

        const handleKeyDown = (e) => {
            if (e.key === "Escape") {
                e.preventDefault();
                if (viewMode !== "days") {
                    setViewMode("days");
                } else {
                    closeCalendar();
                    triggerRef.current?.focus({ preventScroll: true });
                }
            }
        };

        document.addEventListener("pointerdown", handlePointerDown, true);
        document.addEventListener("keydown", handleKeyDown, true);
        return () => {
            document.removeEventListener("pointerdown", handlePointerDown, true);
            document.removeEventListener("keydown", handleKeyDown, true);
        };
    }, [open, viewMode, closeCalendar]);

    // Focus the active day button when navigating via keyboard in "days" view
    useEffect(() => {
        if (open && viewMode === "days" && focusedDateStr) {
            const btn = dayButtonRefs.current[focusedDateStr];
            if (btn && document.activeElement !== triggerRef.current) {
                btn.focus({ preventScroll: true });
            }
        }
    }, [open, viewMode, focusedDateStr, viewYear, viewMonth]);

    /**
     * Emits the normalized date value to both internal state (if uncontrolled)
     * and the caller's `onChange(dateString, syntheticEvent)` callback.
     */
    const emitChange = useCallback(
        (nextDateStr, originalEvent) => {
            const cleanVal = normalizeDateString(nextDateStr);
            if (!isControlled) {
                setInternalValue(cleanVal);
            }
            if (cleanVal) {
                setValidationError("");
            }
            const syntheticEvent = {
                ...(originalEvent || {}),
                type: "change",
                target: {
                    value: cleanVal,
                    name: name || "",
                    id: inputId,
                },
                currentTarget: {
                    value: cleanVal,
                    name: name || "",
                    id: inputId,
                },
            };
            onChange?.(cleanVal, syntheticEvent);
        },
        [isControlled, name, inputId, onChange]
    );

    const openCalendar = useCallback(() => {
        if (disabled || readOnly) return;
        const init = getInitialViewDate();
        setViewYear(init.year);
        setViewMonth(init.month);
        setFocusedDateStr(init.dateStr);
        setYearPageStart(Math.floor(init.year / YEAR_PAGE_SIZE) * YEAR_PAGE_SIZE);
        setViewMode("days");
        updatePosition();
        setOpen(true);
    }, [disabled, readOnly, getInitialViewDate, updatePosition]);

    const toggleCalendar = useCallback(() => {
        if (disabled || readOnly) return;
        if (open) {
            setOpen(false);
            setViewMode("days");
        } else {
            openCalendar();
        }
    }, [disabled, readOnly, open, openCalendar]);

    const handleSelectDate = useCallback(
        (dateStr, e) => {
            if (
                isDateDisabled(dateStr, {
                    min: normalizedMin,
                    max: normalizedMax,
                    disabledDates,
                })
            ) {
                return;
            }
            emitChange(dateStr, e);
            const parts = parseDateParts(dateStr);
            if (parts) {
                setViewYear(parts.year);
                setViewMonth(parts.month);
                setFocusedDateStr(dateStr);
            }
            if (closeOnSelect) {
                setOpen(false);
                setViewMode("days");
                triggerRef.current?.focus({ preventScroll: true });
            }
        },
        [normalizedMin, normalizedMax, disabledDates, emitChange, closeOnSelect]
    );

    const handleClear = useCallback(
        (e) => {
            e.stopPropagation();
            if (disabled || readOnly) return;
            emitChange("", e);
            triggerRef.current?.focus({ preventScroll: true });
        },
        [disabled, readOnly, emitChange]
    );

    const handleTodayClick = useCallback(
        (e) => {
            e.stopPropagation();
            const isTodayUnselectable = isDateDisabled(todayISO, {
                min: normalizedMin,
                max: normalizedMax,
                disabledDates,
            });
            const todayParts = parseDateParts(todayISO);
            if (todayParts) {
                setViewYear(todayParts.year);
                setViewMonth(todayParts.month);
                setFocusedDateStr(todayISO);
                setViewMode("days");
            }
            if (!isTodayUnselectable) {
                handleSelectDate(todayISO, e);
            }
        },
        [todayISO, normalizedMin, normalizedMax, disabledDates, handleSelectDate]
    );

    const navigateMonth = useCallback(
        (deltaMonths) => {
            setViewMonth((prevMonth) => {
                const total = viewYear * 12 + prevMonth + deltaMonths;
                const nextY = Math.floor(total / 12);
                const nextM = ((total % 12) + 12) % 12;
                setViewYear(nextY);
                setYearPageStart(
                    Math.floor(nextY / YEAR_PAGE_SIZE) * YEAR_PAGE_SIZE
                );
                return nextM;
            });
        },
        [viewYear]
    );

    const moveFocusedDate = useCallback(
        (nextDateStr) => {
            if (!nextDateStr) return;
            const clamped = clampDateToRange(nextDateStr, {
                min: normalizedMin,
                max: normalizedMax,
            });
            const target = clamped || nextDateStr;
            const parts = parseDateParts(target);
            if (parts) {
                setViewYear(parts.year);
                setViewMonth(parts.month);
                setFocusedDateStr(target);
                setTimeout(() => {
                    dayButtonRefs.current[target]?.focus({
                        preventScroll: true,
                    });
                }, 0);
            }
        },
        [normalizedMin, normalizedMax]
    );

    // Keyboard navigation on the trigger button
    const handleTriggerKeyDown = (e) => {
        if (disabled || readOnly) return;

        if (
            e.key === "Enter" ||
            e.key === " " ||
            e.key === "ArrowDown" ||
            e.key === "ArrowUp"
        ) {
            e.preventDefault();
            if (!open) {
                openCalendar();
                setTimeout(() => {
                    const initDate =
                        normalizedValue || getInitialViewDate().dateStr;
                    dayButtonRefs.current[initDate]?.focus({
                        preventScroll: true,
                    });
                }, 10);
            } else {
                dayButtonRefs.current[focusedDateStr]?.focus({
                    preventScroll: true,
                });
            }
        } else if (
            (e.key === "Backspace" || e.key === "Delete") &&
            clearable &&
            !required &&
            normalizedValue
        ) {
            e.preventDefault();
            emitChange("", e);
        } else if (e.key === "Escape" && open) {
            e.preventDefault();
            setOpen(false);
            setViewMode("days");
        }
    };

    // Keyboard navigation inside the calendar dialog
    const handleCalendarKeyDown = (e) => {
        if (viewMode !== "days") return;

        const baseDate = focusedDateStr || normalizedValue || todayISO;

        if (e.key === "ArrowLeft") {
            e.preventDefault();
            moveFocusedDate(addDaysISO(baseDate, -1));
        } else if (e.key === "ArrowRight") {
            e.preventDefault();
            moveFocusedDate(addDaysISO(baseDate, 1));
        } else if (e.key === "ArrowUp") {
            e.preventDefault();
            moveFocusedDate(addDaysISO(baseDate, -7));
        } else if (e.key === "ArrowDown") {
            e.preventDefault();
            moveFocusedDate(addDaysISO(baseDate, 7));
        } else if (e.key === "PageUp") {
            e.preventDefault();
            moveFocusedDate(
                e.shiftKey
                    ? addYearsISO(baseDate, -1)
                    : addMonthsISO(baseDate, -1)
            );
        } else if (e.key === "PageDown") {
            e.preventDefault();
            moveFocusedDate(
                e.shiftKey
                    ? addYearsISO(baseDate, 1)
                    : addMonthsISO(baseDate, 1)
            );
        } else if (e.key === "Home") {
            e.preventDefault();
            const parts = parseDateParts(baseDate);
            if (parts) {
                const dayOfWeek = new Date(
                    parts.year,
                    parts.month,
                    parts.day
                ).getDay();
                const offset =
                    (dayOfWeek - (firstDayOfWeek === 1 ? 1 : 0) + 7) % 7;
                moveFocusedDate(addDaysISO(baseDate, -offset));
            }
        } else if (e.key === "End") {
            e.preventDefault();
            const parts = parseDateParts(baseDate);
            if (parts) {
                const dayOfWeek = new Date(
                    parts.year,
                    parts.month,
                    parts.day
                ).getDay();
                const offset =
                    6 - ((dayOfWeek - (firstDayOfWeek === 1 ? 1 : 0) + 7) % 7);
                moveFocusedDate(addDaysISO(baseDate, offset));
            }
        } else if (e.key === "t" || e.key === "T") {
            e.preventDefault();
            handleTodayClick(e);
        } else if (e.key === "Enter" || e.key === " ") {
            if (
                focusedDateStr &&
                document.activeElement === dayButtonRefs.current[focusedDateStr]
            ) {
                e.preventDefault();
                handleSelectDate(focusedDateStr, e);
            }
        }
    };

    // Localized labels & calendar matrix
    const weekdayLabels = useMemo(
        () => getWeekdayLabels(locale, firstDayOfWeek),
        [locale, firstDayOfWeek]
    );
    const monthLabels = useMemo(() => getMonthLabels(locale), [locale]);
    const currentMonthLabel = monthLabels[viewMonth]?.long || "Month";

    const calendarCells = useMemo(
        () =>
            buildCalendarGrid(viewYear, viewMonth, {
                firstDayOfWeek,
                min: normalizedMin,
                max: normalizedMax,
                disabledDates,
                selectedDate: normalizedValue,
                todayDate: todayISO,
            }),
        [
            viewYear,
            viewMonth,
            firstDayOfWeek,
            normalizedMin,
            normalizedMax,
            disabledDates,
            normalizedValue,
            todayISO,
        ]
    );

    // Group 42 cells into 6 rows of 7 days for accessible role="row" semantics
    const calendarWeeks = useMemo(() => {
        const weeks = [];
        for (let i = 0; i < calendarCells.length; i += 7) {
            weeks.push(calendarCells.slice(i, i + 7));
        }
        return weeks;
    }, [calendarCells]);

    const reduxCtx = useContext(ReactReduxContext);
    const [preferredDateFormat, setPreferredDateFormat] = useState(
        () => reduxCtx?.store?.getState()?.preferences?.dateFormat || getActiveDateFormat()
    );
    useEffect(() => {
        if (!reduxCtx?.store) return;
        setPreferredDateFormat(
            reduxCtx.store.getState()?.preferences?.dateFormat || getActiveDateFormat()
        );
        return reduxCtx.store.subscribe(() => {
            const next =
                reduxCtx.store.getState()?.preferences?.dateFormat || getActiveDateFormat();
            setPreferredDateFormat((prev) => (prev !== next ? next : prev));
        });
    }, [reduxCtx]);

    // Display string inside trigger
    const effectiveDisplayFormat = displayFormat || preferredDateFormat || getActiveDateFormat();
    const formattedDisplay = useMemo(
        () =>
            normalizedValue
                ? formatDisplayDate(normalizedValue, {
                      format: effectiveDisplayFormat,
                      locale,
                  })
                : "",
        [normalizedValue, effectiveDisplayFormat, locale]
    );

    const isTodayDisabled = useMemo(
        () =>
            isDateDisabled(todayISO, {
                min: normalizedMin,
                max: normalizedMax,
                disabledDates,
            }),
        [todayISO, normalizedMin, normalizedMax, disabledDates]
    );

    const IconComponent = CustomIcon || CalendarOutlineIcon;

    // Popup inline positioning & viewport-bounded flex layout styles
    const popupStyle = floatingCoords.isReady
        ? {
              position: "fixed",
              zIndex: 180,
              top:
                  floatingCoords.top !== "auto"
                      ? `${floatingCoords.top}px`
                      : "auto",
              bottom:
                  floatingCoords.bottom !== "auto"
                      ? `${floatingCoords.bottom}px`
                      : "auto",
              left: `${floatingCoords.left}px`,
              width: `${floatingCoords.width}px`,
              maxWidth: `calc(100vw - ${VIEWPORT_PADDING * 2}px)`,
              maxHeight: `${floatingCoords.maxHeight}px`,
              display: "flex",
              flexDirection: "column",
          }
        : {
              position: "fixed",
              zIndex: 180,
              visibility: "hidden",
              width: `${POPUP_WIDTH}px`,
              maxWidth: `calc(100vw - ${VIEWPORT_PADDING * 2}px)`,
              display: "flex",
              flexDirection: "column",
          };

    // Portal calendar dialog markup
    const calendarPopup = open ? (
        <div
            ref={popupRef}
            id={dialogId}
            role="dialog"
            aria-modal="false"
            aria-label={label ? `Choose ${label}` : "Choose date"}
            data-dialog-portal="true"
            data-scale-mode={floatingCoords.scaleMode}
            data-placement={floatingCoords.placement}
            style={popupStyle}
            onKeyDown={handleCalendarKeyDown}
            className={`rounded-xl overflow-hidden select-none transition-opacity duration-150 ${
                theme.popup || activeVariant.popup
            } ${popupClassName}`.trim()}
        >
            {/* Calendar Header: Month / Year Switchers & Navigation Arrows (shrink-0 stays pinned) */}
            <div
                className={`shrink-0 ${activeScale.headerPad} flex items-center justify-between gap-1 ${
                    theme.header || activeVariant.header
                } ${headerClassName}`.trim()}
            >
                <button
                    type="button"
                    onClick={() => {
                        if (viewMode === "years") {
                            setYearPageStart((prev) => prev - YEAR_PAGE_SIZE);
                        } else if (viewMode === "months") {
                            setViewYear((prev) => prev - 1);
                        } else {
                            navigateMonth(-1);
                        }
                    }}
                    aria-label={
                        viewMode === "years"
                            ? "Previous 20 years"
                            : viewMode === "months"
                            ? "Previous year"
                            : "Previous month"
                    }
                    className="p-1.5 rounded-lg text-gray-600 dark:text-gray-300 hover:bg-gray-200/70 dark:hover:bg-gray-700 transition-colors cursor-pointer"
                >
                    <ArrowLeftIcon size={activeScale.navIconSize} />
                </button>

                <div
                    id={headerTitleId}
                    aria-live="polite"
                    className={`flex items-center gap-1 font-semibold ${activeScale.headerTitle} text-gray-900 dark:text-gray-100`}
                >
                    <button
                        type="button"
                        onClick={() =>
                            setViewMode((m) => (m === "months" ? "days" : "months"))
                        }
                        aria-label={`Select month, currently ${currentMonthLabel}`}
                        aria-expanded={viewMode === "months"}
                        className={`px-2 py-0.5 rounded-md transition-colors cursor-pointer ${
                            viewMode === "months"
                                ? activeAccent.selectedDay
                                : "hover:bg-gray-200/70 dark:hover:bg-gray-700"
                        }`}
                    >
                        {currentMonthLabel}
                    </button>

                    <button
                        type="button"
                        onClick={() => {
                            setYearPageStart(
                                Math.floor(viewYear / YEAR_PAGE_SIZE) * YEAR_PAGE_SIZE
                            );
                            setViewMode((m) => (m === "years" ? "days" : "years"));
                        }}
                        aria-label={`Select year, currently ${viewYear}`}
                        aria-expanded={viewMode === "years"}
                        className={`px-2 py-0.5 rounded-md transition-colors cursor-pointer ${
                            viewMode === "years"
                                ? activeAccent.selectedDay
                                : "hover:bg-gray-200/70 dark:hover:bg-gray-700"
                        }`}
                    >
                        {viewYear}
                    </button>
                </div>

                <button
                    type="button"
                    onClick={() => {
                        if (viewMode === "years") {
                            setYearPageStart((prev) => prev + YEAR_PAGE_SIZE);
                        } else if (viewMode === "months") {
                            setViewYear((prev) => prev + 1);
                        } else {
                            navigateMonth(1);
                        }
                    }}
                    aria-label={
                        viewMode === "years"
                            ? "Next 20 years"
                            : viewMode === "months"
                            ? "Next year"
                            : "Next month"
                    }
                    className="p-1.5 rounded-lg text-gray-600 dark:text-gray-300 hover:bg-gray-200/70 dark:hover:bg-gray-700 transition-colors cursor-pointer"
                >
                    <ArrowRightIcon size={activeScale.navIconSize} />
                </button>
            </div>

            {/* Optional Quick-Select Presets Bar */}
            {hasPresetsBar && (
                <div
                    className={`shrink-0 ${activeScale.presetsPad} border-b border-gray-100 dark:border-gray-750 flex flex-wrap bg-gray-50/30 dark:bg-gray-800/30`}
                >
                    {resolvedPresets.map((preset) => {
                        const isPresetSelected =
                            normalizedValue && preset.value === normalizedValue;
                        return (
                            <button
                                key={preset.label}
                                type="button"
                                disabled={preset.disabled}
                                onClick={(e) => handleSelectDate(preset.value, e)}
                                className={`${activeScale.presetBtn} font-medium rounded-md border transition-colors cursor-pointer ${
                                    isPresetSelected
                                        ? activeAccent.presetActive
                                        : "border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700"
                                } ${
                                    preset.disabled
                                        ? "opacity-40 cursor-not-allowed pointer-events-none"
                                        : ""
                                }`}
                            >
                                {preset.label}
                            </button>
                        );
                    })}
                </div>
            )}

            {/* Calendar Body: Day Grid / Month Picker / Year Picker (min-h-0 flex-1 overflow-y-auto prevents clipping on extreme short viewports) */}
            <div className={`${activeScale.bodyPad} min-h-0 flex-1 overflow-y-auto overflow-x-hidden`}>
                {viewMode === "days" && (
                    <div role="grid" aria-labelledby={headerTitleId}>
                        {/* Weekday Column Headers */}
                        <div
                            role="row"
                            className={`grid grid-cols-7 text-center ${activeScale.weekdayText}`}
                        >
                            {weekdayLabels.map((wd) => (
                                <span
                                    key={wd.dayIndex}
                                    role="columnheader"
                                    aria-label={wd.long}
                                    className="font-semibold uppercase tracking-wider text-gray-400 dark:text-gray-500"
                                >
                                    {wd.short}
                                </span>
                            ))}
                        </div>

                        {/* 6-Week × 7-Day Matrix */}
                        <div className={activeScale.weekSpacing}>
                            {calendarWeeks.map((week, weekIdx) => (
                                <div
                                    key={weekIdx}
                                    role="row"
                                    className={`grid grid-cols-7 ${activeScale.dayGap}`}
                                >
                                    {week.map((cell) => {
                                        const isFocused =
                                            focusedDateStr === cell.dateStr;
                                        const accessibleLabel =
                                            formatAccessibleDateLabel(
                                                cell.dateStr,
                                                {
                                                    locale,
                                                    isToday: cell.isToday,
                                                    isSelected: cell.isSelected,
                                                    isDisabled: cell.isDisabled,
                                                }
                                            );

                                        return (
                                            <div
                                                key={cell.dateStr}
                                                role="gridcell"
                                                aria-selected={cell.isSelected}
                                                className="flex items-center justify-center"
                                            >
                                                <button
                                                    ref={(el) => {
                                                        if (el) {
                                                            dayButtonRefs.current[
                                                                cell.dateStr
                                                            ] = el;
                                                        } else {
                                                            delete dayButtonRefs
                                                                .current[
                                                                cell.dateStr
                                                            ];
                                                        }
                                                    }}
                                                    type="button"
                                                    tabIndex={isFocused ? 0 : -1}
                                                    disabled={cell.isDisabled}
                                                    aria-label={accessibleLabel}
                                                    aria-selected={cell.isSelected}
                                                    aria-disabled={cell.isDisabled}
                                                    aria-current={
                                                        cell.isToday
                                                            ? "date"
                                                            : undefined
                                                    }
                                                    onClick={(e) =>
                                                        handleSelectDate(
                                                            cell.dateStr,
                                                            e
                                                        )
                                                    }
                                                    onFocus={() =>
                                                        setFocusedDateStr(
                                                            cell.dateStr
                                                        )
                                                    }
                                                    className={`${
                                                        activeScale.dayBtn
                                                    } flex items-center justify-center transition-all focus:outline-hidden ${
                                                        cell.isSelected
                                                            ? selectedDayClassName ||
                                                              theme.selectedDay ||
                                                              activeAccent.selectedDay
                                                            : cell.isToday
                                                            ? theme.todayDay ||
                                                              activeAccent.todayRing
                                                            : cell.isCurrentMonth
                                                            ? "text-gray-800 dark:text-gray-200 font-medium"
                                                            : "text-gray-400 dark:text-gray-600"
                                                    } ${
                                                        !cell.isSelected &&
                                                        !cell.isDisabled
                                                            ? `${activeAccent.hoverDay} cursor-pointer`
                                                            : ""
                                                    } ${
                                                        cell.isDisabled
                                                            ? theme.disabledDay ||
                                                              "opacity-35 cursor-not-allowed pointer-events-none"
                                                            : "cursor-pointer"
                                                    } ${
                                                        isFocused &&
                                                        !cell.isSelected
                                                            ? activeAccent.focusedDay
                                                            : ""
                                                    } ${dayClassName}`.trim()}
                                                >
                                                    {cell.day}
                                                </button>
                                            </div>
                                        );
                                    })}
                                </div>
                            ))}
                        </div>
                    </div>
                )}

                {viewMode === "months" && (
                    <div
                        role="listbox"
                        aria-label="Select month"
                        className={`grid ${activeScale.monthGrid}`}
                    >
                        {monthLabels.map((m) => {
                            const monthStart = formatPartsToISO(viewYear, m.index, 1);
                            const monthEnd = formatPartsToISO(
                                viewYear,
                                m.index,
                                31
                            );
                            const isMonthOutOfBounds =
                                (normalizedMin && monthEnd < normalizedMin) ||
                                (normalizedMax && monthStart > normalizedMax);
                            const isCurrentSelectedMonth = m.index === viewMonth;

                            return (
                                <button
                                    key={m.index}
                                    type="button"
                                    role="option"
                                    aria-selected={isCurrentSelectedMonth}
                                    disabled={isMonthOutOfBounds}
                                    onClick={() => {
                                        setViewMonth(m.index);
                                        setViewMode("days");
                                    }}
                                    className={`${activeScale.monthBtn} font-medium transition-colors ${
                                        isCurrentSelectedMonth
                                            ? activeAccent.selectedDay
                                            : `text-gray-700 dark:text-gray-200 ${activeAccent.hoverDay}`
                                    } ${
                                        isMonthOutOfBounds
                                            ? "opacity-35 cursor-not-allowed pointer-events-none"
                                            : "cursor-pointer"
                                    }`}
                                >
                                    {m.short}
                                </button>
                            );
                        })}
                    </div>
                )}

                {viewMode === "years" && (
                    <div
                        role="listbox"
                        aria-label="Select year"
                        className={`grid ${activeScale.yearGrid}`}
                    >
                        {Array.from({ length: YEAR_PAGE_SIZE }, (_, idx) => {
                            const y = yearPageStart + idx;
                            const yearStart = `${String(y).padStart(4, "0")}-01-01`;
                            const yearEnd = `${String(y).padStart(4, "0")}-12-31`;
                            const isYearOutOfBounds =
                                (normalizedMin && yearEnd < normalizedMin) ||
                                (normalizedMax && yearStart > normalizedMax);
                            const isCurrentSelectedYear = y === viewYear;

                            return (
                                <button
                                    key={y}
                                    type="button"
                                    role="option"
                                    aria-selected={isCurrentSelectedYear}
                                    disabled={isYearOutOfBounds}
                                    onClick={() => {
                                        setViewYear(y);
                                        setViewMode("months");
                                    }}
                                    className={`${activeScale.yearBtn} font-medium transition-colors ${
                                        isCurrentSelectedYear
                                            ? activeAccent.selectedDay
                                            : `text-gray-700 dark:text-gray-200 ${activeAccent.hoverDay}`
                                    } ${
                                        isYearOutOfBounds
                                            ? "opacity-35 cursor-not-allowed pointer-events-none"
                                            : "cursor-pointer"
                                    }`}
                                >
                                    {y}
                                </button>
                            );
                        })}
                    </div>
                )}
            </div>

            {/* Calendar Footer: Today, Clear & Close Actions (shrink-0 stays pinned) */}
            {(showTodayButton || (showClearButton && clearable && normalizedValue)) && (
                <div
                    className={`shrink-0 ${activeScale.footerPad} flex items-center justify-between gap-2 ${
                        theme.footer || activeVariant.footer
                    } ${footerClassName}`.trim()}
                >
                    <div className="flex items-center gap-1">
                        {showTodayButton && (
                            <button
                                type="button"
                                disabled={isTodayDisabled}
                                onClick={handleTodayClick}
                                className={`${activeScale.footerBtn} rounded-md font-semibold transition-colors ${
                                    activeAccent.actionText
                                } ${
                                    isTodayDisabled
                                        ? "opacity-40 cursor-not-allowed pointer-events-none"
                                        : "cursor-pointer"
                                }`}
                            >
                                Today
                            </button>
                        )}
                    </div>

                    <div className="flex items-center gap-1.5">
                        {showClearButton &&
                            clearable &&
                            !required &&
                            normalizedValue && (
                                <button
                                    type="button"
                                    onClick={handleClear}
                                    className={`${activeScale.footerBtn} rounded-md font-medium text-gray-500 dark:text-gray-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors cursor-pointer`}
                                >
                                    Clear
                                </button>
                            )}
                        <button
                            type="button"
                            onClick={() => {
                                setOpen(false);
                                setViewMode("days");
                                triggerRef.current?.focus({ preventScroll: true });
                            }}
                            className={`${activeScale.footerBtn} rounded-md font-medium text-gray-600 dark:text-gray-300 hover:bg-gray-200/70 dark:hover:bg-gray-700 transition-colors cursor-pointer`}
                        >
                            Done
                        </button>
                    </div>
                </div>
            )}
        </div>
    ) : null;

    const describedByIds =
        [
            activeError ? errorId : null,
            !activeError && (helperText || description) ? helperId : null,
        ]
            .filter(Boolean)
            .join(" ") || undefined;

    return (
        <div
            ref={containerRef}
            data-custom-field="datepicker"
            className={`w-full max-w-full min-w-0 flex flex-col ${className}`.trim()}
            {...rest}
        >
            {label && (
                <label
                    htmlFor={inputId}
                    onClick={() => {
                        if (!disabled && !readOnly) {
                            triggerRef.current?.focus();
                        }
                    }}
                    className={
                        labelClassName ||
                        "block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5"
                    }
                >
                    {String(label).replace(/\s*\*$/, "")}
                    {(required || String(label).trim().endsWith("*")) && (
                        <span className="text-red-500 ml-1">*</span>
                    )}
                </label>
            )}

            {description && (
                <p className="text-xs text-gray-500 dark:text-gray-400 mb-1.5">
                    {description}
                </p>
            )}

            <div className="relative w-full max-w-full min-w-0">
                {/* Synchronized form input for FormData serialization and native required constraint validation */}
                {(name || required) && (
                    <input
                        tabIndex={-1}
                        aria-hidden="true"
                        name={name}
                        value={normalizedValue}
                        required={required}
                        disabled={disabled}
                        onChange={() => {}}
                        onInvalid={(e) => {
                            e.preventDefault();
                            const cleanLbl = String(label || name || "Date")
                                .replace(/\s*\*$/, "")
                                .trim();
                            setValidationError(`${cleanLbl} is required`);
                            triggerRef.current?.focus();
                        }}
                        className="sr-only pointer-events-none absolute inset-x-0 bottom-0 h-px w-full opacity-0"
                    />
                )}

                {/* Leading Calendar Icon */}
                <div
                    className={`absolute inset-y-0 left-0 ${
                        activeSize.iconWrap
                    } flex items-center pointer-events-none transition-colors ${
                        open
                            ? activeAccent.iconActive
                            : "text-gray-400 dark:text-gray-500"
                    }`}
                >
                    {typeof IconComponent === "function" ? (
                        <IconComponent size={activeSize.iconSize} />
                    ) : (
                        IconComponent
                    )}
                </div>

                {/* Accessible Interactive Trigger Button */}
                <button
                    ref={(node) => {
                        triggerRef.current = node;
                        if (typeof forwardedRef === "function") {
                            forwardedRef(node);
                        } else if (forwardedRef) {
                            forwardedRef.current = node;
                        }
                    }}
                    id={inputId}
                    type="button"
                    disabled={disabled}
                    onClick={toggleCalendar}
                    onKeyDown={handleTriggerKeyDown}
                    onFocus={onFocus}
                    onBlur={onBlur}
                    aria-haspopup="dialog"
                    aria-expanded={open}
                    aria-controls={open ? dialogId : undefined}
                    aria-invalid={Boolean(activeError)}
                    aria-required={required || undefined}
                    aria-describedby={describedByIds}
                    className={`w-full max-w-full min-w-0 text-left border transition-all duration-150 flex items-center justify-between focus:outline-hidden ${
                        activeSize.trigger
                    } ${theme.trigger || activeVariant.trigger} ${
                        activeError
                            ? "border-red-400 dark:border-red-700 text-red-900 dark:text-red-200 focus:border-red-500 focus:ring-2 focus:ring-red-200 dark:focus:ring-red-900/30"
                            : open
                            ? activeAccent.openRing
                            : activeAccent.focusRing
                    } ${
                        disabled || readOnly
                            ? "bg-gray-100 dark:bg-gray-800/80 text-gray-500 dark:text-gray-400 cursor-not-allowed opacity-70"
                            : "cursor-pointer"
                    } ${triggerClassName}`.trim()}
                >
                    <span
                        className={`truncate block min-w-0 flex-1 ${
                            formattedDisplay
                                ? "text-gray-900 dark:text-gray-100"
                                : "text-gray-400 dark:text-gray-500"
                        }`}
                    >
                        {formattedDisplay || placeholder}
                    </span>
                </button>

                {/* Clear Selected Date Button */}
                {clearable &&
                    normalizedValue &&
                    !disabled &&
                    !readOnly && (
                        <button
                            type="button"
                            onClick={handleClear}
                            aria-label={`Clear ${label || "date"}`}
                            className={`absolute inset-y-0 right-0 ${activeSize.clearWrap} flex items-center text-gray-400 dark:text-gray-500 hover:text-gray-600 dark:hover:text-gray-300 cursor-pointer`}
                        >
                            <span className="w-4 h-4 flex items-center justify-center rounded-full hover:bg-gray-100 dark:hover:bg-gray-700 text-xs font-semibold">
                                ×
                            </span>
                        </button>
                    )}

                {/* Portaled Calendar Dialog */}
                {typeof document !== "undefined" &&
                    createPortal(calendarPopup, document.body)}
            </div>

            {activeError && <FormFieldError id={errorId} message={activeError} />}

            {!activeError && helperText && (
                <p
                    id={helperId}
                    className="text-xs text-gray-500 dark:text-gray-400 mt-1.5"
                >
                    {helperText}
                </p>
            )}
        </div>
    );
});

export default DatePicker;
