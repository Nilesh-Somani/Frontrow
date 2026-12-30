import { useEffect, useRef, useState, useId, useCallback, forwardRef } from "react";
import { createPortal } from "react-dom";
import FormFieldError from "../ui/FormFieldError";
import { notifyOverlayOpened, notifyOverlayClosed } from "../utils/overlayCoordinator";

const SEARCH_THRESHOLD = 20;

/**
 * Scrolls an option into view inside the dropdown list without scrolling the window/document.
 */
function scrollOptionIntoList(listEl, optionEl) {
    if (!listEl || !optionEl) return;
    try {
        const listRect = listEl.getBoundingClientRect();
        const optRect = optionEl.getBoundingClientRect();

        if (optRect.top < listRect.top) {
            listEl.scrollTop -= (listRect.top - optRect.top);
        } else if (optRect.bottom > listRect.bottom) {
            listEl.scrollTop += (optRect.bottom - listRect.bottom);
        }
    } catch {
        optionEl.scrollIntoView?.({ block: "nearest" });
    }
}

/**
 * Cohesive Theme Variants for Unified Custom Dropdown
 */
const VARIANTS = {
    form: {
        trigger: "bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-700 text-gray-900 dark:text-gray-100 shadow-2xs hover:border-purple-400 dark:hover:border-purple-500 focus:border-purple-600 focus:ring-2 focus:ring-purple-100 dark:focus:ring-purple-900/40",
        chevron: "text-gray-400 dark:text-gray-500 text-xs ml-2",
        popup: "bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-800 dark:text-gray-200 shadow-xl ring-1 ring-black/5 dark:ring-white/10",
        list: "py-1 max-h-64 overflow-y-auto",
        item: "text-gray-700 dark:text-gray-300 hover:bg-purple-50 dark:hover:bg-purple-950/40 hover:text-purple-700 dark:hover:text-purple-300 px-3.5 py-2 text-sm",
        selected: "bg-purple-50 dark:bg-purple-950/60 font-semibold text-purple-700 dark:text-purple-300",
        hover: "bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300",
        search: "border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100 placeholder-gray-400 dark:placeholder-gray-500 focus:ring-1 focus:ring-purple-500 focus:border-purple-500",
        searchWrapper: "border-b border-gray-100 dark:border-gray-700 bg-gray-50/80 dark:bg-gray-750 p-2",
        check: "text-purple-600 dark:text-purple-400",
    },
    filter: {
        trigger: "bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-700 text-gray-700 dark:text-gray-200 shadow-2xs hover:border-gray-400 dark:hover:border-gray-600 focus:border-purple-500 focus:ring-2 focus:ring-purple-100 dark:focus:ring-purple-900/40 font-medium",
        chevron: "text-gray-500 dark:text-gray-400 text-xs ml-2",
        popup: "bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-800 dark:text-gray-200 shadow-xl ring-1 ring-black/5 dark:ring-white/10",
        list: "py-1 max-h-60 overflow-y-auto",
        item: "text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700/60 hover:text-gray-900 dark:hover:text-white px-3.5 py-2 text-sm",
        selected: "bg-purple-50 dark:bg-purple-950/60 font-semibold text-purple-700 dark:text-purple-300",
        hover: "bg-gray-50 dark:bg-gray-700/60 text-gray-900 dark:text-white",
        search: "border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100 placeholder-gray-400 dark:placeholder-gray-500 focus:ring-1 focus:ring-purple-500 focus:border-purple-500",
        searchWrapper: "border-b border-gray-100 dark:border-gray-700 bg-gray-50/80 dark:bg-gray-750 p-2",
        check: "text-purple-600 dark:text-purple-400",
    },
    admin: {
        trigger: "bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-700 text-gray-800 dark:text-gray-200 shadow-2xs hover:border-purple-400 dark:hover:border-purple-500 focus:border-purple-600 focus:ring-2 focus:ring-purple-100 dark:focus:ring-purple-900/40 text-xs sm:text-sm py-1.5 px-3",
        chevron: "text-gray-400 dark:text-gray-500 text-xs ml-1.5",
        popup: "bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-800 dark:text-gray-200 shadow-lg ring-1 ring-black/5 dark:ring-white/10",
        list: "py-1 max-h-56 overflow-y-auto",
        item: "text-gray-700 dark:text-gray-300 hover:bg-purple-50 dark:hover:bg-purple-950/40 hover:text-purple-700 dark:hover:text-purple-300 px-3 py-1.5 text-xs sm:text-sm",
        selected: "bg-purple-100 dark:bg-purple-900/60 font-semibold text-purple-800 dark:text-purple-200",
        hover: "bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300",
        search: "border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100 text-xs placeholder-gray-400 dark:placeholder-gray-500 focus:ring-1 focus:ring-purple-500 focus:border-purple-500",
        searchWrapper: "border-b border-gray-100 dark:border-gray-700 bg-gray-50/80 dark:bg-gray-750 p-1.5",
        check: "text-purple-600 dark:text-purple-400",
    },
    footer: {
        trigger: "bg-teal-800/90 dark:bg-gray-900 hover:bg-teal-700/90 dark:hover:bg-gray-800 text-white border border-teal-600/80 dark:border-gray-700 shadow-2xs focus:ring-2 focus:ring-teal-400 font-medium text-xs sm:text-sm h-9 px-3",
        chevron: "text-teal-300 dark:text-gray-400 text-xs ml-2",
        popup: "bg-teal-900 dark:bg-gray-900 border border-teal-600/90 dark:border-gray-700 text-white shadow-2xl rounded-lg py-1 ring-1 ring-black/20",
        list: "py-1 max-h-60 overflow-y-auto",
        item: "text-teal-100 dark:text-gray-300 hover:text-white hover:bg-teal-700/80 dark:hover:bg-gray-800 text-xs sm:text-sm px-3 py-1.5 cursor-pointer",
        selected: "bg-teal-700 dark:bg-gray-800 text-white font-medium",
        hover: "bg-teal-700/60 dark:bg-gray-800/60 text-white",
        search: "border-teal-600 dark:border-gray-700 bg-teal-800 dark:bg-gray-800 text-white placeholder-teal-300 dark:placeholder-gray-400 focus:ring-teal-400",
        searchWrapper: "border-b border-teal-700 dark:border-gray-800 bg-teal-900/90 dark:bg-gray-900 p-2",
        check: "text-teal-300 dark:text-teal-400",
    },
    hero: {
        trigger: "bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-800 dark:text-gray-200 shadow-2xs hover:border-purple-400 dark:hover:border-purple-500 focus:border-purple-500 focus:ring-2 focus:ring-purple-100 dark:focus:ring-purple-900/40 py-2.5 px-3.5",
        chevron: "text-gray-400 dark:text-gray-500 text-xs ml-2",
        popup: "bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-900 dark:text-gray-100 shadow-2xl ring-1 ring-black/5 dark:ring-white/10 rounded-xl",
        list: "py-1 max-h-64 overflow-y-auto",
        item: "text-gray-700 dark:text-gray-300 hover:bg-purple-50 dark:hover:bg-purple-950/40 hover:text-purple-700 dark:hover:text-purple-300 px-3.5 py-2.5 text-sm",
        selected: "bg-purple-50 dark:bg-purple-950/60 font-semibold text-purple-700 dark:text-purple-300",
        hover: "bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300",
        search: "border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100 placeholder-gray-400 dark:placeholder-gray-500 focus:ring-1 focus:ring-purple-500 focus:border-purple-500",
        searchWrapper: "border-b border-gray-100 dark:border-gray-700 bg-gray-50/80 dark:bg-gray-750 p-2",
        check: "text-purple-600 dark:text-purple-400",
    },
    ticket: {
        trigger: "bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-700 text-gray-900 dark:text-gray-100 shadow-2xs hover:border-purple-500 focus:ring-2 focus:ring-purple-100 dark:focus:ring-purple-900/40 py-2.5 px-3.5",
        chevron: "text-gray-400 dark:text-gray-500 text-xs ml-2",
        popup: "bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-900 dark:text-gray-100 shadow-xl ring-1 ring-black/5 dark:ring-white/10 rounded-xl",
        list: "py-1 max-h-60 overflow-y-auto",
        item: "text-gray-800 dark:text-gray-200 hover:bg-purple-50 dark:hover:bg-purple-950/40 hover:text-purple-700 dark:hover:text-purple-300 px-3.5 py-2.5 text-sm",
        selected: "bg-purple-50 dark:bg-purple-950/60 font-semibold text-purple-700 dark:text-purple-300",
        hover: "bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300",
        search: "border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100 placeholder-gray-400 dark:placeholder-gray-500 focus:ring-1 focus:ring-purple-500 focus:border-purple-500",
        searchWrapper: "border-b border-gray-100 dark:border-gray-700 bg-gray-50/80 dark:bg-gray-750 p-2",
        check: "text-purple-600 dark:text-purple-400",
    },
};

/**
 * Standardizes option array and deduplicates redundant "All" entries.
 */
function normalizeAndDeduplicateOptions(rawOptions) {
    if (!Array.isArray(rawOptions)) return [];

    const normalized = rawOptions.map((opt) => {
        if (typeof opt === "object" && opt !== null) {
            return {
                value: opt.value,
                label: opt.label !== undefined ? String(opt.label) : String(opt.value ?? ""),
                disabled: Boolean(opt.disabled),
            };
        }
        return {
            value: opt,
            label: String(opt),
            disabled: false,
        };
    });

    // Guard against duplicate "All" options
    const result = [];
    let seenAll = false;

    for (const opt of normalized) {
        const valStr = String(opt.value ?? "").toLowerCase().trim();
        const lblStr = opt.label.toLowerCase().trim();
        const isAllOption =
            valStr === "" ||
            valStr === "all" ||
            lblStr === "all" ||
            lblStr.startsWith("all ");

        if (isAllOption && (valStr === "" || valStr === "all")) {
            if (!seenAll) {
                seenAll = true;
                result.push(opt);
            }
        } else {
            result.push(opt);
        }
    }

    return result;
}

function getNextEnabledIndex(items, currentIndex, step) {
    if (!items || items.length === 0) return -1;
    const len = items.length;
    let next = currentIndex;
    for (let i = 0; i < len; i++) {
        next = (next + step + len) % len;
        if (!items[next]?.disabled) {
            return next;
        }
    }
    return -1;
}

function getFirstEnabledIndex(items) {
    if (!items || items.length === 0) return -1;
    return items.findIndex((o) => !o.disabled);
}

function getLastEnabledIndex(items) {
    if (!items || items.length === 0) return -1;
    for (let i = items.length - 1; i >= 0; i--) {
        if (!items[i]?.disabled) return i;
    }
    return -1;
}

/**
 * Shared Reusable Dropdown Component
 *
 * Features:
 * - Portal-based popup: renders into document.body via createPortal, escaping
 *   ALL ancestor overflow/clip/transform/stacking-context constraints.
 * - position:fixed anchoring with real-time viewport collision detection.
 * - Recalculates on open, scroll, resize, and zoom.
 * - Full visual inheritance via cohesive variants and caller overrides.
 * - Searchable large dataset mode (auto-activates at >= 20 options).
 * - Keyboard navigation (Arrows, Enter, Escape, Space, Tab, Home, End).
 * - Native form field integration (label, description, required, error, icon).
 * - Deduplication preventing duplicate "All" options.
 * - Caller theming fully passed into portal (no reliance on CSS inheritance).
 */
const Dropdown = forwardRef(function Dropdown(
    {
        value,
        options = [],
        onChange,
        placeholder = "Select",
        width = "w-full",
        disabled = false,

        // Variant: "form" | "filter" | "admin" | "footer" | "hero" | "ticket"
        variant = "form",

        // Form field props
        label,
        description,
        required = false,
        error = "",
        id,
        name,
        icon: Icon = null,

        // Caller styling overrides (Caller CSS wins over variant defaults)
        className = "",
        triggerClassName = "",
        headerClassName = "",
        popupClassName = "",
        panelClassName = "",
        listClassName = "",
        itemClassName = "",
        selectedClassName = "",
        hoverClassName = "",
        activeClassName = "",
        chevronClassName = "",
        disabledClassName = "",
        emptyStateClassName = "",
        searchClassName = "",
        searchWrapperClassName = "",

        // Positioning
        direction = "auto", // "auto" | "top" | "bottom"
        align = "auto",     // "auto" | "start" | "center" | "end"

        // Searchable prop for large datasets (defaults to "auto" with threshold 20)
        searchable = "auto",
        searchPlaceholder = "Search...",

        // Legacy theme object (backward compatibility)
        theme = {},
        ...rest
    },
    forwardedRef
) {
    const [open, setOpen] = useState(false);
    const [searchTerm, setSearchTerm] = useState("");
    const [validationError, setValidationError] = useState("");
    const [floatingCoords, setFloatingCoords] = useState({
        top: "auto",
        bottom: "auto",
        left: "auto",
        right: "auto",
        width: 0,
        minWidth: 0,
        maxWidth: 480,
        maxHeight: 320,
        placement: "bottom",
        isReady: false,
    });
    const [highlightedIndex, setHighlightedIndex] = useState(-1);

    const containerRef = useRef(null);
    const buttonRef = useRef(null);
    const popupRef = useRef(null);
    const listRef = useRef(null);
    const searchInputRef = useRef(null);
    const optionRefs = useRef([]);
    const listboxId = useId();
    const generatedId = useId();
    const selectId = id || (name ? `select-${name}` : `dropdown-${generatedId}`);
    const errorId = `${selectId}-error`;
    const descriptionId = `${selectId}-desc`;
    const overlayId = `dropdown-${generatedId}`;

    const isEmptyValue = value === "" || value === null || value === undefined;
    const activeError = error || validationError;
    const isValueSelected = (optVal) =>
        optVal === value || (isEmptyValue && (optVal === "" || optVal === "all"));

    // Active variant preset (fallback to form)
    const currentVariant = VARIANTS[variant] || VARIANTS.form;

    // Structural base classes
    const defaultTriggerBase = "w-full flex items-center justify-between text-sm rounded-lg transition-colors focus:outline-hidden";
    const defaultPopupBase = "rounded-xl shadow-xl overflow-hidden focus:outline-hidden ring-1 ring-black/5";
    const defaultListBase = "py-1 overflow-y-auto focus:outline-hidden";
    const defaultItemBase = "w-full text-left px-3.5 py-2 text-sm transition-colors flex items-center justify-between cursor-pointer";
    const defaultDisabledSkin = "opacity-40 cursor-not-allowed pointer-events-none";

    // Merge styles: Caller overrides win
    const userTrigger = triggerClassName || headerClassName || theme.button;
    const finalTriggerClass = userTrigger
        ? `${defaultTriggerBase} ${userTrigger}`
        : `${defaultTriggerBase} ${currentVariant.trigger} px-3.5 py-2.5`;

    const userPopup = popupClassName || panelClassName || theme.panel;
    const finalPopupClass = userPopup
        ? `${defaultPopupBase} ${userPopup}`
        : `${defaultPopupBase} ${currentVariant.popup}`;

    const finalPopupListClass = listClassName || currentVariant.list || defaultListBase;

    const userItem = itemClassName || theme.item;
    const finalItemClass = userItem
        ? `${defaultItemBase} ${userItem}`
        : `${defaultItemBase} ${currentVariant.item}`;

    const finalSelectedClass = selectedClassName || theme.itemActive || currentVariant.selected;
    const finalHoverClass = activeClassName || hoverClassName || currentVariant.hover || currentVariant.selected;
    const finalDisabledClass = disabledClassName || defaultDisabledSkin;
    const finalChevronClass = chevronClassName || currentVariant.chevron;
    const finalSearchClass = searchClassName || currentVariant.search;
    const finalSearchWrapperClass = searchWrapperClassName || currentVariant.searchWrapper;
    const finalCheckClass = currentVariant.check || "text-purple-600";

    // Normalize and deduplicate options
    const cleanOptions = normalizeAndDeduplicateOptions(options);

    // Auto-searchable detection with manual override support (SEARCH_THRESHOLD = 20)
    const isSearchable = searchable === true || (searchable === "auto" && cleanOptions.length >= SEARCH_THRESHOLD);

    /**
     * Viewport-aware collision detection.
     * Computes position:fixed coordinates for the portal popup
     * anchored to the trigger button's current bounding rect.
     * Handles:
     *   - dropup vs dropdown (vertical flip)
     *   - right-edge horizontal overflow (horizontal flip)
     *   - left/right/top/bottom viewport padding guard
     *   - maxHeight clamped to available space
     *   - minWidth at least as wide as trigger
     */
    const updatePosition = useCallback(() => {
        if (!buttonRef.current) return;
        const rect = buttonRef.current.getBoundingClientRect();
        const viewportHeight = window.innerHeight || document.documentElement.clientHeight;
        const viewportWidth = window.innerWidth || document.documentElement.clientWidth;

        const VIEWPORT_PADDING = 8;
        const GAP = 4;
        const MIN_HEIGHT = 120;
        const MAX_PREF_HEIGHT = 320;

        const spaceBelow = viewportHeight - rect.bottom - VIEWPORT_PADDING - GAP;
        const spaceAbove = rect.top - VIEWPORT_PADDING - GAP;

        let placement = "bottom";
        if (direction === "top") {
            placement = "top";
        } else if (direction === "bottom") {
            placement = "bottom";
        } else {
            // Auto: prefer bottom, flip up if cramped below and more room above
            if (spaceBelow < 200 && spaceAbove > spaceBelow) {
                placement = "top";
            } else {
                placement = "bottom";
            }
        }

        const availableHeight = placement === "top" ? spaceAbove : spaceBelow;
        const maxHeight = Math.min(MAX_PREF_HEIGHT, Math.max(MIN_HEIGHT, availableHeight));

        const triggerWidth = rect.width;
        const minWidth = Math.max(triggerWidth, 140);
        const maxWidth = Math.min(viewportWidth - 2 * VIEWPORT_PADDING, 480);
        const popupWidth = Math.max(minWidth, Math.min(maxWidth, triggerWidth));

        let left = "auto";
        let right = "auto";

        if (align === "end") {
            // Align popup right edge to trigger right edge
            const rightDist = viewportWidth - rect.right;
            right = Math.max(VIEWPORT_PADDING, Math.min(rightDist, viewportWidth - popupWidth - VIEWPORT_PADDING));
        } else if (align === "center") {
            const centerLeft = rect.left + (triggerWidth - popupWidth) / 2;
            left = Math.max(VIEWPORT_PADDING, Math.min(centerLeft, viewportWidth - popupWidth - VIEWPORT_PADDING));
        } else {
            // Start or auto: prefer left-aligned, flip if it would overflow right edge
            const wouldOverflowRight = rect.left + popupWidth > viewportWidth - VIEWPORT_PADDING;
            if (wouldOverflowRight && rect.right - popupWidth >= VIEWPORT_PADDING) {
                const rightDist = viewportWidth - rect.right;
                right = Math.max(VIEWPORT_PADDING, Math.min(rightDist, viewportWidth - popupWidth - VIEWPORT_PADDING));
            } else {
                left = Math.max(VIEWPORT_PADDING, Math.min(rect.left, viewportWidth - popupWidth - VIEWPORT_PADDING));
            }
        }

        let top = "auto";
        let bottom = "auto";

        if (placement === "bottom") {
            top = Math.round(rect.bottom + GAP);
        } else {
            // For dropup: position from viewport bottom so popup grows upward
            bottom = Math.round(viewportHeight - rect.top + GAP);
        }

        setFloatingCoords({
            top,
            bottom,
            left: left !== "auto" ? Math.round(left) : "auto",
            right: right !== "auto" ? Math.round(right) : "auto",
            width: Math.round(popupWidth),
            minWidth: Math.round(minWidth),
            maxWidth: Math.round(maxWidth),
            maxHeight: Math.round(maxHeight),
            placement,
            isReady: true,
        });
    }, [direction, align]);

    // Clear internal validation error once a valid value is selected
    useEffect(() => {
        if (!isEmptyValue && validationError) {
            setValidationError("");
        }
    }, [isEmptyValue, validationError]);

    const closeMenu = useCallback(() => {
        setOpen(false);
        setHighlightedIndex(-1);
        setSearchTerm("");
    }, []);

    // Automatically scroll highlighted option into view internally without window scroll
    useEffect(() => {
        if (open && highlightedIndex >= 0 && optionRefs.current[highlightedIndex] && listRef.current) {
            scrollOptionIntoList(listRef.current, optionRefs.current[highlightedIndex]);
        }
    }, [open, highlightedIndex]);

    const openMenuWithHighlight = (initialIndex) => {
        if (disabled) return;
        updatePosition();
        setSearchTerm("");
        setOpen(true);
        setHighlightedIndex(initialIndex);
        if (isSearchable) {
            setTimeout(() => searchInputRef.current?.focus(), 50);
        }
    };

    const toggleOpen = () => {
        if (disabled) return;
        if (!open) {
            const firstEnabled = getFirstEnabledIndex(cleanOptions);
            const selIdx = cleanOptions.findIndex((o) => isValueSelected(o.value));
            const targetIdx = (selIdx >= 0 && !cleanOptions[selIdx]?.disabled) ? selIdx : firstEnabled;
            openMenuWithHighlight(targetIdx >= 0 ? targetIdx : 0);
        } else {
            closeMenu();
        }
    };

    // Coordinate mutual exclusion with other floating overlays
    useEffect(() => {
        if (open) {
            notifyOverlayOpened(overlayId, closeMenu);
        } else {
            notifyOverlayClosed(overlayId);
        }
        return () => notifyOverlayClosed(overlayId);
    }, [open, overlayId, closeMenu]);

    // Filter options based on search term
    const filteredOptions = cleanOptions.filter((opt) => {
        if (!searchTerm) return true;
        const term = searchTerm.toLowerCase();
        const lbl = String(opt.label || "").toLowerCase();
        const val = String(opt.value ?? "").toLowerCase();
        return lbl.includes(term) || val.includes(term);
    });

    const displayedOptions = filteredOptions.slice(0, 100);

    // Recalculate position on window/visualViewport resize or scroll when open
    useEffect(() => {
        if (!open) return;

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

    // Close on outside pointerdown and capture-phase Escape
    useEffect(() => {
        if (!open) return;

        const handleClickOutside = (e) => {
            const inContainer = containerRef.current?.contains(e.target);
            const inPopup = popupRef.current?.contains(e.target);
            if (!inContainer && !inPopup) {
                closeMenu();
            }
        };

        const handleKeyDown = (e) => {
            if (e.key === "Escape") {
                e.preventDefault();
                closeMenu();
                buttonRef.current?.focus({ preventScroll: true });
            }
        };

        document.addEventListener("pointerdown", handleClickOutside, true);
        document.addEventListener("keydown", handleKeyDown, true);
        return () => {
            document.removeEventListener("pointerdown", handleClickOutside, true);
            document.removeEventListener("keydown", handleKeyDown, true);
        };
    }, [open, closeMenu]);

    // Keyboard navigation handler (shared between trigger button and search input)
    const handleTriggerKeyDown = (e) => {
        if (disabled) return;
        const isFromSearchInput = e.target === searchInputRef.current;

        if (e.key === "ArrowDown") {
            e.preventDefault();
            if (!open) {
                const firstEnabled = getFirstEnabledIndex(cleanOptions);
                const selIdx = cleanOptions.findIndex((o) => isValueSelected(o.value));
                const targetIdx = (selIdx >= 0 && !cleanOptions[selIdx]?.disabled) ? selIdx : firstEnabled;
                openMenuWithHighlight(targetIdx >= 0 ? targetIdx : 0);
            } else {
                const nextIndex = getNextEnabledIndex(displayedOptions, highlightedIndex, 1);
                if (nextIndex !== -1) setHighlightedIndex(nextIndex);
            }
        } else if (e.key === "ArrowUp") {
            e.preventDefault();
            if (!open) {
                const lastEnabled = getLastEnabledIndex(cleanOptions);
                openMenuWithHighlight(lastEnabled >= 0 ? lastEnabled : 0);
            } else {
                const prevIndex = getNextEnabledIndex(displayedOptions, highlightedIndex, -1);
                if (prevIndex !== -1) setHighlightedIndex(prevIndex);
            }
        } else if (e.key === "Home" && !isFromSearchInput) {
            if (open) {
                e.preventDefault();
                const first = getFirstEnabledIndex(displayedOptions);
                if (first !== -1) setHighlightedIndex(first);
            }
        } else if (e.key === "End" && !isFromSearchInput) {
            if (open) {
                e.preventDefault();
                const last = getLastEnabledIndex(displayedOptions);
                if (last !== -1) setHighlightedIndex(last);
            }
        } else if (e.key === "Enter" || (e.key === " " && !isFromSearchInput)) {
            if (open && highlightedIndex >= 0 && displayedOptions[highlightedIndex]) {
                e.preventDefault();
                const opt = displayedOptions[highlightedIndex];
                if (!opt.disabled) {
                    if (opt.value !== "" && opt.value !== null && opt.value !== undefined) {
                        setValidationError("");
                    }
                    onChange?.(opt.value, opt);
                    closeMenu();
                    buttonRef.current?.focus({ preventScroll: true });
                }
            } else if (!open) {
                e.preventDefault();
                toggleOpen();
            }
        } else if (e.key === "Escape") {
            if (open) {
                e.preventDefault();
                closeMenu();
                buttonRef.current?.focus({ preventScroll: true });
            }
        } else if (e.key === "Tab") {
            if (open) {
                closeMenu();
            }
        }
    };

    // Find selected option
    const selectedOption = cleanOptions.find((o) => isValueSelected(o.value));
    const selectedLabel = selectedOption?.label || placeholder;
    const activeDescendantId =
        open && highlightedIndex >= 0 && displayedOptions[highlightedIndex]
            ? `${listboxId}-option-${highlightedIndex}`
            : undefined;
    const describedByIds =
        [
            activeError ? errorId : null,
            !activeError && description ? descriptionId : null,
        ]
            .filter(Boolean)
            .join(" ") || undefined;

    /**
     * Build the portal popup inline styles from floatingCoords.
     * Uses position:fixed to escape ALL ancestor overflow/clip/transform constraints.
     * z-index 180 layers portaled menus strictly above stacked modals (110+) and below tooltips (200).
     */
    const popupInlineStyle = floatingCoords.isReady
        ? {
              position: "fixed",
              zIndex: 180,
              top: floatingCoords.top !== "auto" ? floatingCoords.top : "auto",
              bottom: floatingCoords.bottom !== "auto" ? floatingCoords.bottom : "auto",
              left: floatingCoords.left !== "auto" ? floatingCoords.left : "auto",
              right: floatingCoords.right !== "auto" ? floatingCoords.right : "auto",
              width: floatingCoords.width,
              minWidth: floatingCoords.minWidth,
              maxWidth: floatingCoords.maxWidth,
              maxHeight: floatingCoords.maxHeight,
              display: "flex",
              flexDirection: "column",
          }
        : { visibility: "hidden", position: "fixed", zIndex: 180, display: "flex", flexDirection: "column" };

    // Portal popup markup — fully self-contained with explicit styles/classes
    // (does NOT rely on CSS inheritance since it's outside the caller DOM tree)
    const popupMarkup = open ? (
        <div
            ref={popupRef}
            data-dialog-portal="true"
            className={finalPopupClass}
            style={popupInlineStyle}
            role="presentation"
        >
            {isSearchable && (
                <div className={finalSearchWrapperClass}>
                    <input
                        ref={searchInputRef}
                        type="text"
                        value={searchTerm}
                        onChange={(e) => {
                            const term = e.target.value;
                            setSearchTerm(term);
                            const filtered = cleanOptions.filter((opt) => {
                                if (!term) return true;
                                const lower = term.toLowerCase();
                                const lbl = String(opt.label || "").toLowerCase();
                                const val = String(opt.value ?? "").toLowerCase();
                                return lbl.includes(lower) || val.includes(lower);
                            }).slice(0, 100);
                            const firstEnabled = getFirstEnabledIndex(filtered);
                            setHighlightedIndex(firstEnabled >= 0 ? firstEnabled : -1);
                        }}
                        placeholder={searchPlaceholder}
                        aria-activedescendant={activeDescendantId}
                        className={`w-full px-2.5 py-1.5 text-xs rounded-md focus:outline-hidden ${finalSearchClass}`}
                        onClick={(e) => e.stopPropagation()}
                        onKeyDown={handleTriggerKeyDown}
                    />
                </div>
            )}
            <ul
                ref={listRef}
                id={listboxId}
                role="listbox"
                tabIndex={-1}
                className={`${finalPopupListClass} min-h-0 flex-auto`}
                style={{ overflowY: "auto" }}
            >
                {displayedOptions.length === 0 ? (
                    <li className={emptyStateClassName || "px-3.5 py-3 text-sm text-gray-400 text-center"}>
                        {searchTerm ? "No matching options found" : "No options"}
                    </li>
                ) : (
                    displayedOptions.map((opt, index) => {
                        const isSelected = isValueSelected(opt.value);
                        const isHighlighted = highlightedIndex === index;

                        return (
                            <li
                                key={opt.value ?? index}
                                id={`${listboxId}-option-${index}`}
                                role="option"
                                aria-selected={isSelected}
                                aria-disabled={opt.disabled}
                            >
                                <button
                                    ref={(el) => {
                                        optionRefs.current[index] = el;
                                    }}
                                    type="button"
                                    disabled={opt.disabled}
                                    onClick={() => {
                                        if (opt.disabled) return;
                                        if (opt.value !== "" && opt.value !== null && opt.value !== undefined) {
                                            setValidationError("");
                                        }
                                        onChange?.(opt.value, opt);
                                        closeMenu();
                                        buttonRef.current?.focus({ preventScroll: true });
                                    }}
                                    onMouseEnter={() => setHighlightedIndex(index)}
                                    className={`
                                        ${finalItemClass}
                                        ${isSelected ? finalSelectedClass : ""}
                                        ${isHighlighted && !isSelected ? finalHoverClass : ""}
                                        ${isHighlighted && isSelected ? finalHoverClass : ""}
                                        ${opt.disabled ? finalDisabledClass : ""}
                                    `.trim()}
                                >
                                    <span className="truncate">{opt.label}</span>
                                    {isSelected && (
                                        <span className={`text-xs shrink-0 ml-2 font-bold ${finalCheckClass}`} aria-hidden="true">✓</span>
                                    )}
                                </button>
                            </li>
                        );
                    })
                )}
            </ul>
        </div>
    ) : null;

    return (
        <div data-custom-field="dropdown" className={`flex flex-col ${width} ${className}`.trim()} {...rest}>
            {label && (
                <label
                    htmlFor={selectId}
                    className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5"
                >
                    {String(label).replace(/\s*\*$/, "")}
                    {(required || String(label).trim().endsWith("*")) && (
                        <span className="text-red-500 ml-1">*</span>
                    )}
                </label>
            )}

            {description && (
                <p id={descriptionId} className="text-xs text-gray-500 dark:text-gray-400 mb-1.5">{description}</p>
            )}

            <div ref={containerRef} className="relative w-full">
                {(name || required) && (
                    <input
                        tabIndex={-1}
                        aria-hidden="true"
                        name={name}
                        value={isEmptyValue ? "" : String(value)}
                        required={required}
                        disabled={disabled}
                        onChange={() => {}}
                        onInvalid={(e) => {
                            e.preventDefault();
                            const cleanLbl = String(label || name || placeholder || "Selection")
                                .replace(/\s*\*$/, "")
                                .trim();
                            setValidationError(`${cleanLbl} is required`);
                        }}
                        className="sr-only pointer-events-none absolute inset-x-0 bottom-0 h-px w-full opacity-0"
                    />
                )}
                <button
                    ref={(node) => {
                        buttonRef.current = node;
                        if (typeof forwardedRef === "function") forwardedRef(node);
                        else if (forwardedRef) forwardedRef.current = node;
                    }}
                    id={selectId}
                    name={name}
                    type="button"
                    disabled={disabled}
                    onClick={toggleOpen}
                    onKeyDown={handleTriggerKeyDown}
                    aria-haspopup="listbox"
                    aria-expanded={open}
                    aria-controls={open ? listboxId : undefined}
                    aria-activedescendant={activeDescendantId}
                    aria-invalid={Boolean(activeError)}
                    aria-required={required || undefined}
                    aria-describedby={describedByIds}
                    className={`
                        ${finalTriggerClass}
                        ${Icon ? "pl-10" : ""}
                        ${activeError ? "border-red-400 dark:border-red-700 focus:border-red-500 focus:ring-red-100" : ""}
                        ${disabled ? "opacity-50 cursor-not-allowed" : ""}
                    `.trim()}
                >
                    {Icon && (
                        <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-gray-400">
                            {typeof Icon === "function" ? <Icon size={16} /> : Icon}
                        </div>
                    )}
                    <span className="truncate text-left flex-1">{selectedLabel}</span>
                    <span
                        className={`transition-transform duration-200 shrink-0 ${open ? "rotate-180" : ""} ${finalChevronClass}`.trim()}
                        aria-hidden="true"
                    >
                        ▼
                    </span>
                </button>

                {/* Portal: renders popup outside DOM hierarchy into document.body */}
                {typeof document !== "undefined" && createPortal(popupMarkup, document.body)}
            </div>

            {activeError && <FormFieldError id={errorId} message={activeError} />}
        </div>
    );
});

export default Dropdown;