import {
    useState,
    useRef,
    useEffect,
    useId,
    useCallback,
    useMemo,
    forwardRef,
} from "react";
import { createPortal } from "react-dom";
import { TimeIcon } from "../components/Icon";
import FormFieldError from "./FormFieldError";
import { notifyOverlayOpened, notifyOverlayClosed } from "../utils/overlayCoordinator";
import {
    computeAdaptivePopoverMetrics,
    parseTimeValue,
    formatTime24,
    formatTimeDisplay,
} from "../utils/dateUtils";

const VIEWPORT_PADDING = 8;
const POPUP_GAP = 6;
const POPUP_WIDTH = 288;

const HOURS_12 = Array.from({ length: 12 }, (_, i) => i + 1); // 1..12
const MINUTES_STEP_5 = Array.from({ length: 12 }, (_, i) => i * 5); // 0, 5, 10 .. 55
const DEFAULT_TIME_PRESETS = [
    { label: "09:00 AM", value: "09:00" },
    { label: "10:00 AM", value: "10:00" },
    { label: "12:00 PM", value: "12:00" },
    { label: "02:00 PM", value: "14:00" },
    { label: "06:00 PM", value: "18:00" },
    { label: "08:00 PM", value: "20:00" },
];

function getViewableViewport() {
    if (typeof window === "undefined") return { width: 1024, height: 768 };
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
 * Global Customizable & Viewport-Adaptive TimePicker Component
 *
 * Replaces all native `<input type="time">` controls across the application
 * with a portal-rendered, theme-aware, viewport-adaptive time selection dialog.
 */
const TimePicker = forwardRef(function TimePicker(
    {
        label,
        description,
        helperText = "",
        error = "",
        value,
        defaultValue = "",
        onChange,
        min,
        max,
        isTimeValid,
        disabled = false,
        readOnly = false,
        required = false,
        clearable = true,
        use24Hour = false,
        showPresets = true,
        placeholder = "Select time",
        size = "md", // "sm" | "md" | "lg"
        accent = "purple", // "purple" | "teal"
        direction = "auto",
        align = "auto",
        className = "",
        labelClassName = "",
        triggerClassName = "",
        popupClassName = "",
        id,
        name,
        ...rest
    },
    forwardedRef
) {
    const generatedId = useId();
    const inputId = id || (name ? `time-${name}` : `timepicker-${generatedId}`);
    const dialogId = `${inputId}-dialog`;
    const errorId = `${inputId}-error`;
    const helperId = `${inputId}-helper`;

    const isControlled = value !== undefined;
    const [internalValue, setInternalValue] = useState(defaultValue ?? "");
    const [validationError, setValidationError] = useState("");
    const [open, setOpen] = useState(false);

    const rawValue = isControlled ? (value ?? "") : internalValue;
    const parsedCurrent = useMemo(() => parseTimeValue(rawValue), [rawValue]);
    const normalizedValue = useMemo(
        () =>
            parsedCurrent
                ? formatTime24(parsedCurrent.hours24, parsedCurrent.minutes)
                : "",
        [parsedCurrent]
    );

    const activeError = error || validationError;
    const activeSize = SIZE_STYLES[size] || SIZE_STYLES.md;

    const containerRef = useRef(null);
    const triggerRef = useRef(null);
    const popupRef = useRef(null);

    const [floatingCoords, setFloatingCoords] = useState({
        top: "auto",
        bottom: "auto",
        left: 16,
        width: POPUP_WIDTH,
        maxHeight: 340,
        placement: "bottom",
        scaleMode: "regular",
        isReady: false,
    });

    const checkTimeAllowed = useCallback(
        (candidateTime24) => {
            const parsed = parseTimeValue(candidateTime24);
            if (!parsed) return false;
            const candidateMins = parsed.hours24 * 60 + parsed.minutes;

            if (min) {
                const parsedMin = parseTimeValue(min);
                if (parsedMin && candidateMins < parsedMin.hours24 * 60 + parsedMin.minutes) {
                    return false;
                }
            }
            if (max) {
                const parsedMax = parseTimeValue(max);
                if (parsedMax && candidateMins > parsedMax.hours24 * 60 + parsedMax.minutes) {
                    return false;
                }
            }
            if (typeof isTimeValid === "function") {
                return Boolean(isTimeValid(candidateTime24));
            }
            return true;
        },
        [min, max, isTimeValid]
    );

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
            hasPresets: showPresets,
            viewportPadding: VIEWPORT_PADDING,
            gap: POPUP_GAP,
        });

        setFloatingCoords(metrics);
    }, [direction, align, showPresets]);

    useEffect(() => {
        if (!open) return;
        updatePosition();

        const handleScrollOrResize = () => updatePosition();
        window.addEventListener("resize", handleScrollOrResize);
        window.addEventListener("scroll", handleScrollOrResize, true);
        window.visualViewport?.addEventListener("resize", handleScrollOrResize);
        window.visualViewport?.addEventListener("scroll", handleScrollOrResize);

        return () => {
            window.removeEventListener("resize", handleScrollOrResize);
            window.removeEventListener("scroll", handleScrollOrResize, true);
            window.visualViewport?.removeEventListener("resize", handleScrollOrResize);
            window.visualViewport?.removeEventListener("scroll", handleScrollOrResize);
        };
    }, [open, updatePosition]);

    const closePicker = useCallback(() => {
        setOpen(false);
    }, []);

    useEffect(() => {
        if (open) {
            notifyOverlayOpened(dialogId, closePicker);
        } else {
            notifyOverlayClosed(dialogId);
        }
        return () => notifyOverlayClosed(dialogId);
    }, [open, dialogId, closePicker]);

    useEffect(() => {
        if (!open) return;

        const focusTimer = setTimeout(() => {
            const firstFocusable = popupRef.current?.querySelector(
                "button:not([disabled]), [tabindex]:not([tabindex='-1'])"
            );
            if (firstFocusable) {
                firstFocusable.focus({ preventScroll: true });
            } else {
                popupRef.current?.focus({ preventScroll: true });
            }
        }, 0);

        const handlePointerDown = (e) => {
            const inTrigger = containerRef.current?.contains(e.target);
            const inPopup = popupRef.current?.contains(e.target);
            if (!inTrigger && !inPopup) {
                closePicker();
            }
        };

        const handleKeyDown = (e) => {
            if (e.key === "Escape") {
                e.preventDefault();
                closePicker();
                triggerRef.current?.focus({ preventScroll: true });
            }
        };

        document.addEventListener("pointerdown", handlePointerDown, true);
        document.addEventListener("keydown", handleKeyDown, true);
        return () => {
            clearTimeout(focusTimer);
            document.removeEventListener("pointerdown", handlePointerDown, true);
            document.removeEventListener("keydown", handleKeyDown, true);
        };
    }, [open, closePicker]);

    const emitChange = useCallback(
        (nextTime24, originalEvent) => {
            if (!isControlled) {
                setInternalValue(nextTime24);
            }
            if (nextTime24) {
                setValidationError("");
            }
            const syntheticEvent = {
                ...(originalEvent || {}),
                type: "change",
                target: {
                    value: nextTime24,
                    name: name || "",
                    id: inputId,
                },
                currentTarget: {
                    value: nextTime24,
                    name: name || "",
                    id: inputId,
                },
            };
            onChange?.(nextTime24, syntheticEvent);
        },
        [isControlled, name, inputId, onChange]
    );

    const handleSelectTime = (candidate24, e, shouldClose = false) => {
        if (!checkTimeAllowed(candidate24)) return;
        emitChange(candidate24, e);
        if (shouldClose) {
            setOpen(false);
            triggerRef.current?.focus({ preventScroll: true });
        }
    };

    const activeHours24 = parsedCurrent ? parsedCurrent.hours24 : 10;
    const activeMinutes = parsedCurrent ? parsedCurrent.minutes : 0;
    const activePeriod = activeHours24 >= 12 ? "PM" : "AM";
    const activeHour12 = activeHours24 % 12 || 12;

    const handleHour12Click = (h12, e) => {
        let nextH24 = h12 % 12;
        if (activePeriod === "PM") nextH24 += 12;
        const candidate = formatTime24(nextH24, activeMinutes);
        handleSelectTime(candidate, e, false);
    };

    const handleMinuteClick = (m, e) => {
        const candidate = formatTime24(activeHours24, m);
        handleSelectTime(candidate, e, false);
    };

    const handlePeriodClick = (period, e) => {
        let nextH24 = activeHour12 % 12;
        if (period === "PM") nextH24 += 12;
        const candidate = formatTime24(nextH24, activeMinutes);
        handleSelectTime(candidate, e, false);
    };

    const formattedDisplay = useMemo(
        () => (normalizedValue ? formatTimeDisplay(normalizedValue, use24Hour) : ""),
        [normalizedValue, use24Hour]
    );

    const selectedClass =
        accent === "teal"
            ? "bg-teal-600 dark:bg-teal-500 text-white font-semibold shadow-2xs"
            : "bg-purple-600 dark:bg-purple-500 text-white font-semibold shadow-2xs";

    const hoverClass =
        accent === "teal"
            ? "hover:bg-teal-50 dark:hover:bg-teal-950/50 hover:text-teal-700 dark:hover:text-teal-300"
            : "hover:bg-purple-50 dark:hover:bg-purple-950/50 hover:text-purple-700 dark:hover:text-purple-300";

    const popupStyle = floatingCoords.isReady
        ? {
              position: "fixed",
              zIndex: 180,
              top: floatingCoords.top !== "auto" ? `${floatingCoords.top}px` : "auto",
              bottom:
                  floatingCoords.bottom !== "auto"
                      ? `${floatingCoords.bottom}px`
                      : "auto",
              left: `${floatingCoords.left}px`,
              width: `${Math.min(floatingCoords.width, POPUP_WIDTH)}px`,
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
              display: "flex",
              flexDirection: "column",
          };

    const timePopup = open ? (
        <div
            ref={popupRef}
            id={dialogId}
            role="dialog"
            tabIndex={-1}
            aria-modal="false"
            aria-label={label ? `Choose ${label}` : "Choose time"}
            data-dialog-portal="true"
            style={popupStyle}
            className={`rounded-xl overflow-hidden select-none bg-white dark:bg-gray-850 border border-gray-200 dark:border-gray-700 text-gray-900 dark:text-gray-100 shadow-2xl ring-1 ring-black/5 dark:ring-white/10 ${popupClassName}`.trim()}
        >
            {/* Header */}
            <div className="shrink-0 px-3 py-2 border-b border-gray-100 dark:border-gray-750 bg-gray-50/70 dark:bg-gray-800/80 flex items-center justify-between">
                <span className="text-xs font-semibold text-gray-700 dark:text-gray-200">
                    {formattedDisplay || "Select Time"}
                </span>
                <span className="text-[11px] text-gray-400 dark:text-gray-500 font-mono">
                    {normalizedValue || "--:--"}
                </span>
            </div>

            {/* Quick Presets */}
            {showPresets && (
                <div className="shrink-0 px-2.5 py-1.5 border-b border-gray-100 dark:border-gray-750 flex flex-wrap gap-1 bg-gray-50/30 dark:bg-gray-800/30">
                    {DEFAULT_TIME_PRESETS.map((preset) => {
                        const allowed = checkTimeAllowed(preset.value);
                        const isSel = normalizedValue === preset.value;
                        return (
                            <button
                                key={preset.value}
                                type="button"
                                disabled={!allowed}
                                onClick={(e) => handleSelectTime(preset.value, e, true)}
                                className={`px-2 py-0.5 text-[10px] font-medium rounded-md border transition-colors ${
                                    isSel
                                        ? "bg-purple-100 dark:bg-purple-950/70 text-purple-700 dark:text-purple-300 border-purple-300 dark:border-purple-700"
                                        : "border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700"
                                } ${
                                    !allowed
                                        ? "opacity-35 cursor-not-allowed pointer-events-none"
                                        : "cursor-pointer"
                                }`}
                            >
                                {preset.label}
                            </button>
                        );
                    })}
                </div>
            )}

            {/* Hour / Minute / AM-PM Columns */}
            <div className="min-h-0 flex-1 grid grid-cols-3 divide-x divide-gray-100 dark:divide-gray-750 overflow-hidden">
                {/* Hours Column */}
                <div className="flex flex-col min-h-0">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-center py-1 text-gray-400 dark:text-gray-500 border-b border-gray-100 dark:border-gray-750">
                        Hour
                    </div>
                    <div className="overflow-y-auto p-1.5 space-y-0.5 max-h-48">
                        {HOURS_12.map((h12) => {
                            let h24 = h12 % 12;
                            if (activePeriod === "PM") h24 += 12;
                            const candidate = formatTime24(h24, activeMinutes);
                            const allowed = checkTimeAllowed(candidate);
                            const isSel = parsedCurrent && activeHour12 === h12;
                            return (
                                <button
                                    key={h12}
                                    type="button"
                                    disabled={!allowed}
                                    onClick={(e) => handleHour12Click(h12, e)}
                                    className={`w-full py-1.5 rounded-md text-xs text-center transition-colors ${
                                        isSel
                                            ? selectedClass
                                            : `text-gray-700 dark:text-gray-200 ${hoverClass}`
                                    } ${
                                        !allowed
                                            ? "opacity-35 cursor-not-allowed pointer-events-none"
                                            : "cursor-pointer"
                                    }`}
                                >
                                    {String(h12).padStart(2, "0")}
                                </button>
                            );
                        })}
                    </div>
                </div>

                {/* Minutes Column */}
                <div className="flex flex-col min-h-0">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-center py-1 text-gray-400 dark:text-gray-500 border-b border-gray-100 dark:border-gray-750">
                        Min
                    </div>
                    <div className="overflow-y-auto p-1.5 space-y-0.5 max-h-48">
                        {MINUTES_STEP_5.map((m) => {
                            const candidate = formatTime24(activeHours24, m);
                            const allowed = checkTimeAllowed(candidate);
                            const isSel = parsedCurrent && activeMinutes === m;
                            return (
                                <button
                                    key={m}
                                    type="button"
                                    disabled={!allowed}
                                    onClick={(e) => handleMinuteClick(m, e)}
                                    className={`w-full py-1.5 rounded-md text-xs text-center transition-colors ${
                                        isSel
                                            ? selectedClass
                                            : `text-gray-700 dark:text-gray-200 ${hoverClass}`
                                    } ${
                                        !allowed
                                            ? "opacity-35 cursor-not-allowed pointer-events-none"
                                            : "cursor-pointer"
                                    }`}
                                >
                                    {String(m).padStart(2, "0")}
                                </button>
                            );
                        })}
                    </div>
                </div>

                {/* AM / PM Period Column */}
                <div className="flex flex-col min-h-0">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-center py-1 text-gray-400 dark:text-gray-500 border-b border-gray-100 dark:border-gray-750">
                        Period
                    </div>
                    <div className="p-1.5 space-y-1.5 flex flex-col justify-start">
                        {["AM", "PM"].map((period) => {
                            let h24 = activeHour12 % 12;
                            if (period === "PM") h24 += 12;
                            const candidate = formatTime24(h24, activeMinutes);
                            const allowed = checkTimeAllowed(candidate);
                            const isSel = parsedCurrent && activePeriod === period;
                            return (
                                <button
                                    key={period}
                                    type="button"
                                    disabled={!allowed}
                                    onClick={(e) => handlePeriodClick(period, e)}
                                    className={`w-full py-2.5 rounded-lg text-xs font-semibold text-center transition-colors ${
                                        isSel
                                            ? selectedClass
                                            : `text-gray-700 dark:text-gray-200 bg-gray-50 dark:bg-gray-800 ${hoverClass}`
                                    } ${
                                        !allowed
                                            ? "opacity-35 cursor-not-allowed pointer-events-none"
                                            : "cursor-pointer"
                                    }`}
                                >
                                    {period}
                                </button>
                            );
                        })}
                    </div>
                </div>
            </div>

            {/* Footer */}
            <div className="shrink-0 px-3 py-2 border-t border-gray-100 dark:border-gray-750 bg-gray-50/60 dark:bg-gray-800/60 flex items-center justify-between text-xs">
                <button
                    type="button"
                    onClick={(e) => {
                        const now = new Date();
                        const roundedMin = Math.ceil(now.getMinutes() / 5) * 5;
                        const candidate = formatTime24(
                            roundedMin === 60 ? (now.getHours() + 1) % 24 : now.getHours(),
                            roundedMin === 60 ? 0 : roundedMin
                        );
                        handleSelectTime(candidate, e, true);
                    }}
                    className="px-2 py-1 rounded-md font-semibold text-purple-600 dark:text-purple-400 hover:bg-purple-50 dark:hover:bg-purple-950/40 transition-colors cursor-pointer"
                >
                    Now
                </button>

                <div className="flex items-center gap-1.5">
                    {clearable && !required && normalizedValue && (
                        <button
                            type="button"
                            onClick={(e) => {
                                e.stopPropagation();
                                emitChange("", e);
                                setOpen(false);
                                triggerRef.current?.focus({ preventScroll: true });
                            }}
                            className="px-2 py-1 rounded-md font-medium text-gray-500 dark:text-gray-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors cursor-pointer"
                        >
                            Clear
                        </button>
                    )}
                    <button
                        type="button"
                        onClick={() => {
                            setOpen(false);
                            triggerRef.current?.focus({ preventScroll: true });
                        }}
                        className="px-2.5 py-1 rounded-md font-medium text-gray-700 dark:text-gray-200 hover:bg-gray-200/70 dark:hover:bg-gray-700 transition-colors cursor-pointer"
                    >
                        Done
                    </button>
                </div>
            </div>
        </div>
    ) : null;

    return (
        <div
            ref={containerRef}
            data-custom-field="timepicker"
            className={`w-full max-w-full min-w-0 flex flex-col ${className}`.trim()}
            {...rest}
        >
            {label && (
                <label
                    htmlFor={inputId}
                    onClick={() => !disabled && !readOnly && triggerRef.current?.focus()}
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
                            const cleanLbl = String(label || name || "Time")
                                .replace(/\s*\*$/, "")
                                .trim();
                            setValidationError(`${cleanLbl} is required`);
                            triggerRef.current?.focus();
                        }}
                        className="sr-only pointer-events-none absolute inset-x-0 bottom-0 h-px w-full opacity-0"
                    />
                )}

                <div
                    className={`absolute inset-y-0 left-0 ${
                        activeSize.iconWrap
                    } flex items-center pointer-events-none transition-colors ${
                        open
                            ? "text-purple-600 dark:text-purple-400"
                            : "text-gray-400 dark:text-gray-500"
                    }`}
                >
                    <TimeIcon size={activeSize.iconSize} />
                </div>

                <button
                    ref={(node) => {
                        triggerRef.current = node;
                        if (typeof forwardedRef === "function") forwardedRef(node);
                        else if (forwardedRef) forwardedRef.current = node;
                    }}
                    id={inputId}
                    type="button"
                    disabled={disabled}
                    onClick={() => !disabled && !readOnly && setOpen((prev) => !prev)}
                    onKeyDown={(e) => {
                        if (disabled || readOnly) return;
                        if (
                            e.key === "Enter" ||
                            e.key === " " ||
                            e.key === "ArrowDown"
                        ) {
                            e.preventDefault();
                            setOpen(true);
                        } else if (e.key === "Escape" && open) {
                            e.preventDefault();
                            setOpen(false);
                        }
                    }}
                    aria-haspopup="dialog"
                    aria-expanded={open}
                    aria-controls={open ? dialogId : undefined}
                    aria-invalid={Boolean(activeError)}
                    aria-required={required || undefined}
                    aria-describedby={
                        activeError
                            ? errorId
                            : helperText
                            ? helperId
                            : undefined
                    }
                    className={`w-full max-w-full min-w-0 text-left border transition-all duration-150 flex items-center justify-between bg-white dark:bg-gray-900 shadow-2xs focus:outline-hidden ${
                        activeSize.trigger
                    } ${
                        activeError
                            ? "border-red-400 dark:border-red-700 text-red-900 dark:text-red-200 focus:border-red-500 focus:ring-2 focus:ring-red-200 dark:focus:ring-red-900/30"
                            : open
                            ? "border-purple-600 dark:border-purple-400 ring-2 ring-purple-100 dark:ring-purple-900/40"
                            : "border-gray-300 dark:border-gray-700 hover:border-purple-400 dark:hover:border-purple-500 focus:border-purple-600 dark:focus:border-purple-400 focus:ring-2 focus:ring-purple-100 dark:focus:ring-purple-900/40"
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

                {clearable && normalizedValue && !disabled && !readOnly && (
                    <button
                        type="button"
                        onClick={(e) => {
                            e.stopPropagation();
                            emitChange("", e);
                        }}
                        aria-label={`Clear ${label || "time"}`}
                        className={`absolute inset-y-0 right-0 ${activeSize.clearWrap} flex items-center text-gray-400 dark:text-gray-500 hover:text-gray-600 dark:hover:text-gray-300 cursor-pointer`}
                    >
                        <span className="w-4 h-4 flex items-center justify-center rounded-full hover:bg-gray-100 dark:hover:bg-gray-700 text-xs font-semibold">
                            ×
                        </span>
                    </button>
                )}

                {typeof document !== "undefined" &&
                    createPortal(timePopup, document.body)}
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

export default TimePicker;
