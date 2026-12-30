import { useState, useRef, useEffect, useCallback, useId } from "react";
import { createPortal } from "react-dom";
import FormFieldError from "./FormFieldError";
import { notifyOverlayOpened, notifyOverlayClosed } from "../utils/overlayCoordinator";

export default function MultiSelect({
    label,
    helperText = "",
    options = [],
    value = [], // Array of selected values
    onChange,
    placeholder = "Select options...",
    disabled = false,
    required = false,
    error = "",
    hasError = false,
    className = "",
    searchable = "auto", // true | false | "auto"
    searchPlaceholder = "Search...",
    filterOption = null,
    renderOption = null,
    renderTag = null,
    dropdownFooter = null,
    emptyContent = null,
    maxDropdownHeight = 280,
}) {
    const [isOpen, setIsOpen] = useState(false);
    const [search, setSearch] = useState("");
    const [validationError, setValidationError] = useState("");
    const [floatingCoords, setFloatingCoords] = useState({
        top: "auto",
        bottom: "auto",
        left: "auto",
        width: 0,
        maxHeight: maxDropdownHeight,
        isReady: false,
    });

    const containerRef = useRef(null);
    const triggerRef = useRef(null);
    const popupRef = useRef(null);
    const searchInputRef = useRef(null);
    const listboxId = useId();
    const controlId = useId();
    const triggerId = `multiselect-${controlId}`;
    const labelId = `multiselect-label-${controlId}`;
    const overlayId = `multiselect-${controlId}`;
    const effectiveValidationError = Array.isArray(value) && value.length > 0 ? "" : validationError;
    const activeError = error || effectiveValidationError;

    const isSearchable =
        searchable === true || (searchable === "auto" && options.length > 6);

    const updatePosition = useCallback(() => {
        if (!triggerRef.current) return;
        const rect = triggerRef.current.getBoundingClientRect();
        const viewportHeight =
            window.innerHeight || document.documentElement.clientHeight;
        const viewportWidth =
            window.innerWidth || document.documentElement.clientWidth;

        const VIEWPORT_PADDING = 8;
        const GAP = 6;
        const MIN_HEIGHT = 140;

        const spaceBelow = viewportHeight - rect.bottom - VIEWPORT_PADDING - GAP;
        const spaceAbove = rect.top - VIEWPORT_PADDING - GAP;
        const openAbove = spaceBelow < 200 && spaceAbove > spaceBelow;

        const availableHeight = openAbove ? spaceAbove : spaceBelow;
        const maxHeight = Math.min(
            maxDropdownHeight,
            Math.max(MIN_HEIGHT, availableHeight)
        );

        const maxWidth = viewportWidth - 2 * VIEWPORT_PADDING;
        const width = Math.min(Math.max(rect.width, 220), maxWidth);
        const left = Math.max(
            VIEWPORT_PADDING,
            Math.min(rect.left, viewportWidth - width - VIEWPORT_PADDING)
        );

        setFloatingCoords({
            top: openAbove ? "auto" : Math.round(rect.bottom + GAP),
            bottom: openAbove
                ? Math.round(viewportHeight - rect.top + GAP)
                : "auto",
            left: Math.round(left),
            width: Math.round(width),
            maxHeight: Math.round(maxHeight),
            isReady: true,
        });
    }, [maxDropdownHeight]);

    const closeMenu = useCallback(() => {
        setIsOpen(false);
        setSearch("");
    }, []);

    const openMenu = useCallback(() => {
        if (disabled) return;
        updatePosition();
        setIsOpen(true);
        if (isSearchable) {
            setTimeout(() => searchInputRef.current?.focus({ preventScroll: true }), 30);
        }
    }, [disabled, isSearchable, updatePosition]);

    useEffect(() => {
        if (isOpen) {
            notifyOverlayOpened(overlayId, closeMenu);
        } else {
            notifyOverlayClosed(overlayId);
        }
        return () => notifyOverlayClosed(overlayId);
    }, [isOpen, overlayId, closeMenu]);

    useEffect(() => {
        if (!isOpen) return;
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
    }, [isOpen, updatePosition]);

    useEffect(() => {
        if (!isOpen) return;
        const handlePointerDown = (e) => {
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
                triggerRef.current?.focus({ preventScroll: true });
            }
        };
        document.addEventListener("pointerdown", handlePointerDown, true);
        document.addEventListener("keydown", handleKeyDown, true);
        return () => {
            document.removeEventListener("pointerdown", handlePointerDown, true);
            document.removeEventListener("keydown", handleKeyDown, true);
        };
    }, [isOpen, closeMenu]);

    const toggleOption = (val) => {
        const exists = value.includes(val);
        const updated = exists ? value.filter((v) => v !== val) : [...value, val];
        if (updated.length > 0 && validationError) {
            setValidationError("");
        }
        onChange?.(updated);
    };

    const removeOption = (val, e) => {
        e.stopPropagation();
        onChange?.(value.filter((v) => v !== val));
    };

    const filteredOptions = options.filter((opt) => {
        if (!search.trim()) return true;
        if (typeof filterOption === "function") {
            return filterOption(opt, search);
        }
        const optLabel = typeof opt === "object" ? opt.label : String(opt);
        return String(optLabel || "")
            .toLowerCase()
            .includes(search.trim().toLowerCase());
    });

    const showInvalid = Boolean(activeError) || Boolean(hasError);

    const popupStyle = floatingCoords.isReady
        ? {
              position: "fixed",
              zIndex: 180,
              top: floatingCoords.top !== "auto" ? floatingCoords.top : "auto",
              bottom:
                  floatingCoords.bottom !== "auto"
                      ? floatingCoords.bottom
                      : "auto",
              left: floatingCoords.left,
              width: floatingCoords.width,
              maxHeight: floatingCoords.maxHeight,
              display: "flex",
              flexDirection: "column",
          }
        : {
              visibility: "hidden",
              position: "fixed",
              zIndex: 180,
              display: "flex",
              flexDirection: "column",
          };

    const resolvedEmpty =
        typeof emptyContent === "function"
            ? emptyContent({ search, close: closeMenu })
            : emptyContent;

    const resolvedFooter =
        typeof dropdownFooter === "function"
            ? dropdownFooter({ search, close: closeMenu })
            : dropdownFooter;

    const popupMarkup =
        isOpen && !disabled ? (
            <div
                ref={popupRef}
                data-dialog-portal="true"
                style={popupStyle}
                className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl shadow-xl ring-1 ring-black/5 dark:ring-white/10 overflow-hidden"
            >
                {isSearchable && (
                    <div className="p-2.5 border-b border-gray-100 dark:border-gray-700 bg-gray-50/80 dark:bg-gray-800/90 shrink-0">
                        <input
                            ref={searchInputRef}
                            type="text"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder={searchPlaceholder}
                            className="w-full px-3 py-1.5 text-sm border border-gray-200 dark:border-gray-700 rounded-lg bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100 placeholder-gray-400 dark:placeholder-gray-500 focus:outline-none focus:border-purple-500 focus:ring-1 focus:ring-purple-500"
                            onClick={(e) => e.stopPropagation()}
                        />
                    </div>
                )}

                <div
                    id={listboxId}
                    role="listbox"
                    aria-multiselectable="true"
                    className="py-1 overflow-y-auto min-h-0 flex-auto"
                >
                    {filteredOptions.length === 0 ? (
                        resolvedEmpty || (
                            <div className="px-3.5 py-4 text-xs text-gray-500 dark:text-gray-400 text-center">
                                No options found
                            </div>
                        )
                    ) : (
                        filteredOptions.map((option) => {
                            const optVal =
                                typeof option === "object" ? option.value : option;
                            const optLabel =
                                typeof option === "object" ? option.label : option;
                            const isChecked = value.includes(optVal);

                            return (
                                <button
                                    key={String(optVal)}
                                    type="button"
                                    role="option"
                                    aria-selected={isChecked}
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        toggleOption(optVal);
                                    }}
                                    className={`w-full text-left flex items-center gap-2.5 px-3.5 py-2 text-sm cursor-pointer transition-colors ${
                                        isChecked
                                            ? "bg-purple-50 dark:bg-purple-950/40 text-purple-900 dark:text-purple-200 font-medium"
                                            : "text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700/50"
                                    }`}
                                >
                                    <span
                                        aria-hidden="true"
                                        className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 transition-colors ${
                                            isChecked
                                                ? "bg-purple-600 border-purple-600 text-white"
                                                : "bg-white dark:bg-gray-800 border-gray-300 dark:border-gray-600"
                                        }`}
                                    >
                                        {isChecked && (
                                            <svg
                                                className="w-3 h-3 stroke-current stroke-[2.5] fill-none"
                                                viewBox="0 0 24 24"
                                            >
                                                <polyline points="20 6 9 17 4 12" />
                                            </svg>
                                        )}
                                    </span>
                                    <span className="flex-1 min-w-0">
                                        {typeof renderOption === "function" ? (
                                            renderOption(option, { isSelected: isChecked })
                                        ) : (
                                            <span>{optLabel}</span>
                                        )}
                                    </span>
                                </button>
                            );
                        })
                    )}
                </div>

                {resolvedFooter && (
                    <div className="border-t border-gray-100 dark:border-gray-700 bg-gray-50/90 dark:bg-gray-800/95 px-3 py-2 shrink-0">
                        {resolvedFooter}
                    </div>
                )}
            </div>
        ) : null;

    return (
        <div
            ref={containerRef}
            data-custom-field="multiselect"
            className={`relative w-full ${className}`}
        >
            {required && (
                <input
                    tabIndex={-1}
                    aria-hidden="true"
                    value={Array.isArray(value) && value.length > 0 ? String(value.length) : ""}
                    required={required}
                    disabled={disabled}
                    onChange={() => {}}
                    onInvalid={(e) => {
                        e.preventDefault();
                        const cleanLbl = String(label || "Selection")
                            .replace(/\s*\*$/, "")
                            .trim();
                        setValidationError(`${cleanLbl} is required`);
                    }}
                    className="sr-only pointer-events-none absolute inset-x-0 bottom-0 h-px w-full opacity-0"
                />
            )}
            {label && (
                <label
                    id={labelId}
                    htmlFor={triggerId}
                    className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5"
                >
                    {label}
                    {required && <span className="text-red-500 ml-1">*</span>}
                </label>
            )}

            <div
                className={`
                    w-full min-h-[44px] px-3 py-1.5 rounded-lg border text-sm flex flex-wrap items-center gap-1.5
                    transition-all duration-150 bg-white dark:bg-gray-800
                    ${
                        showInvalid
                            ? "border-red-400 dark:border-red-600 focus-within:ring-2 focus-within:ring-red-200 dark:focus-within:ring-red-900/30"
                            : isOpen
                            ? "border-purple-600 dark:border-purple-400 ring-2 ring-purple-100 dark:ring-purple-900/30"
                            : "border-gray-300 dark:border-gray-600 hover:border-purple-400 dark:hover:border-purple-500"
                    }
                    ${
                        disabled
                            ? "bg-gray-100 dark:bg-gray-900 cursor-not-allowed opacity-75"
                            : ""
                    }
                `}
            >
                {value.map((val) => {
                    const opt = options.find(
                        (o) => (typeof o === "object" ? o.value : o) === val
                    );
                    const displayLabel = opt
                        ? typeof opt === "object"
                            ? opt.label
                            : opt
                        : val;

                    return (
                        <span
                            key={String(val)}
                            className="inline-flex items-center gap-1.5 bg-purple-50 dark:bg-purple-950/50 text-purple-800 dark:text-purple-200 text-xs font-medium px-2.5 py-1 rounded-full border border-purple-200 dark:border-purple-700"
                        >
                            {typeof renderTag === "function"
                                ? renderTag(opt, val)
                                : displayLabel}
                            {!disabled && (
                                <button
                                    type="button"
                                    onClick={(e) => removeOption(val, e)}
                                    aria-label={`Remove ${displayLabel}`}
                                    className="text-purple-500 dark:text-purple-300 hover:text-purple-900 dark:hover:text-white cursor-pointer rounded-full leading-none font-bold px-0.5"
                                >
                                    ×
                                </button>
                            )}
                        </span>
                    );
                })}

                <button
                    ref={triggerRef}
                    id={triggerId}
                    type="button"
                    role="combobox"
                    disabled={disabled}
                    aria-expanded={isOpen}
                    aria-controls={isOpen ? listboxId : undefined}
                    aria-haspopup="listbox"
                    aria-invalid={showInvalid}
                    aria-labelledby={label ? labelId : undefined}
                    aria-label={!label ? placeholder : undefined}
                    onClick={() => (isOpen ? closeMenu() : openMenu())}
                    onKeyDown={(e) => {
                        if (disabled) return;
                        if (e.key === "ArrowDown") {
                            e.preventDefault();
                            if (!isOpen) openMenu();
                        }
                    }}
                    className={`flex-1 min-w-[2rem] flex items-center justify-between text-left focus:outline-none py-0.5 ${
                        disabled ? "cursor-not-allowed" : "cursor-pointer"
                    }`}
                >
                    {value.length === 0 ? (
                        <span className="text-gray-400 dark:text-gray-500 text-sm select-none">
                            {placeholder}
                        </span>
                    ) : (
                        <span className="sr-only">
                            {value.length} selected, toggle options
                        </span>
                    )}

                    <span className="ml-auto flex items-center text-gray-400 dark:text-gray-500 pl-2 shrink-0">
                        <svg
                            className={`w-4 h-4 transition-transform duration-200 ${
                                isOpen ? "rotate-180" : ""
                            }`}
                            viewBox="0 0 20 20"
                            fill="currentColor"
                            aria-hidden="true"
                        >
                            <path
                                fillRule="evenodd"
                                d="M5.293 7.293a1 1 0 011.414 0L10 10.586l3.293-3.293a1 1 0 111.414 1.414l-4 4a1 1 0 01-1.414 0l-4-4a1 1 0 010-1.414z"
                                clipRule="evenodd"
                            />
                        </svg>
                    </span>
                </button>
            </div>

            {helperText && (
                <p className="mt-1.5 text-xs text-gray-500 dark:text-gray-400">
                    {helperText}
                </p>
            )}

            {typeof document !== "undefined" && createPortal(popupMarkup, document.body)}

            {activeError && <FormFieldError message={activeError} />}
        </div>
    );
}
