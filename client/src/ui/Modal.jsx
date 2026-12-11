import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import Tooltip from "./Tooltip";

// Shared body scroll lock manager to support stacked modals cleanly
let openModalsCount = 0;
let originalOverflow = "";
let originalPaddingRight = "";

function lockScroll() {
    if (typeof document === "undefined") return;
    if (openModalsCount === 0) {
        originalOverflow = document.body.style.overflow;
        originalPaddingRight = document.body.style.paddingRight;
        const scrollbarWidth = window.innerWidth - document.documentElement.clientWidth;
        if (scrollbarWidth > 0) {
            document.body.style.paddingRight = `${scrollbarWidth}px`;
        }
        document.body.style.overflow = "hidden";
    }
    openModalsCount++;
}

function unlockScroll() {
    if (typeof document === "undefined") return;
    openModalsCount = Math.max(0, openModalsCount - 1);
    if (openModalsCount === 0) {
        document.body.style.overflow = originalOverflow;
        document.body.style.paddingRight = originalPaddingRight;
    }
}

/**
 * Shared, fully responsive, viewport-bounded Modal component.
 *
 * Guarantees:
 * 1. Viewport-bounded: never exceeds screen bounds (100dvh aware).
 * 2. Centered: remains centered within current visible viewport.
 * 3. 3-zone layout: Sticky header, scrollable body (internal overflow), sticky footer.
 * 4. Background scroll lock with clean restoration.
 * 5. Keyboard accessibility: Escape key to close, Tab focus trapping, activeElement restoration.
 * 6. Mobile-ready: Safe padding, touch-scrollable, responsive widths.
 */
export default function Modal({
    isOpen = false,
    onClose,
    title,
    subtitle,
    children,
    footer,
    customHeader,
    maxWidth = "max-w-md", // 'max-w-sm' | 'max-w-md' | 'max-w-lg' | 'max-w-xl' | 'max-w-2xl'
    closeOnOverlayClick = true,
    closeOnEscape = true,
    showCloseButton = true,
    loading = false,
    preventScroll = true,
    className = "",
    overlayClassName = "",
    headerClassName = "",
    bodyClassName = "",
    footerClassName = "",
    ariaLabelledBy = "modal-title",
    ariaDescribedBy,
}) {
    const modalRef = useRef(null);
    const triggerElementRef = useRef(null);
    const hasAutoFocusedRef = useRef(false);

    // Keep stable refs for callbacks and dynamic flags to prevent re-triggering effects on parent re-renders
    const onCloseRef = useRef(onClose);
    useEffect(() => {
        onCloseRef.current = onClose;
    }, [onClose]);

    const loadingRef = useRef(loading);
    useEffect(() => {
        loadingRef.current = loading;
    }, [loading]);

    const closeOnEscapeRef = useRef(closeOnEscape);
    useEffect(() => {
        closeOnEscapeRef.current = closeOnEscape;
    }, [closeOnEscape]);

    // Save trigger element to restore focus when modal closes
    useEffect(() => {
        if (isOpen) {
            triggerElementRef.current = document.activeElement;
        } else if (triggerElementRef.current && typeof triggerElementRef.current.focus === "function") {
            triggerElementRef.current.focus();
            triggerElementRef.current = null;
        }
    }, [isOpen]);

    // Handle body scroll locking
    useEffect(() => {
        if (!isOpen) return;

        if (preventScroll) {
            lockScroll();
        }

        return () => {
            if (preventScroll) {
                unlockScroll();
            }
        };
    }, [isOpen, preventScroll]);

    // Handle initial autofocus ONLY once on modal open, prioritizing content inputs over close button
    useEffect(() => {
        if (!isOpen) {
            hasAutoFocusedRef.current = false;
            return;
        }

        if (hasAutoFocusedRef.current) return;
        hasAutoFocusedRef.current = true;

        const focusTimer = setTimeout(() => {
            if (!modalRef.current) return;

            // Never steal focus if an element inside the modal is ALREADY focused
            // (e.g. user clicked an input or input mounted with autoFocus)
            if (
                document.activeElement &&
                modalRef.current.contains(document.activeElement) &&
                document.activeElement !== document.body
            ) {
                return;
            }

            // Priority 1: Explicitly requested autofocus element
            const explicit = modalRef.current.querySelector("[data-autofocus='true'], [autofocus]");
            if (explicit && typeof explicit.focus === "function") {
                explicit.focus();
                return;
            }

            // Priority 2: Form controls / inputs in modal content/body
            const contentInput = modalRef.current.querySelector(
                "input:not([disabled]):not([type='hidden']), textarea:not([disabled]), select:not([disabled])"
            );
            if (contentInput && typeof contentInput.focus === "function") {
                contentInput.focus();
                return;
            }

            // Priority 3: Primary submit button
            const submitBtn = modalRef.current.querySelector("button[type='submit']:not([disabled])");
            if (submitBtn && typeof submitBtn.focus === "function") {
                submitBtn.focus();
                return;
            }

            // Priority 4: Action button in modal body or footer
            const actionBtn = modalRef.current.querySelector(
                "[data-modal-body] button:not([disabled]), [data-modal-footer] button:not([disabled])"
            );
            if (actionBtn && typeof actionBtn.focus === "function") {
                actionBtn.focus();
                return;
            }

            // Priority 5: Any focusable element, preferring NON-close buttons
            const focusables = modalRef.current.querySelectorAll(
                'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
            );
            const nonClose = Array.from(focusables).find(
                (el) => !el.matches("[data-modal-close='true'], [aria-label*='Close' i]")
            );
            if (nonClose && typeof nonClose.focus === "function") {
                nonClose.focus();
                return;
            }

            // Fallback: If only Close button or no other element exists, focus the first focusable
            if (focusables[0] && typeof focusables[0].focus === "function") {
                focusables[0].focus();
            }
        }, 40);

        return () => {
            clearTimeout(focusTimer);
        };
    }, [isOpen]);

    // Handle Escape key and Tab focus trap
    useEffect(() => {
        if (!isOpen) return;

        const handleKeyDown = (e) => {
            // Check if the event originated from an editable field
            const target = e.target;
            const isEditable = Boolean(
                target && (
                    target.tagName === "INPUT" ||
                    target.tagName === "TEXTAREA" ||
                    target.tagName === "SELECT" ||
                    target.isContentEditable ||
                    (typeof target.getAttribute === "function" && target.getAttribute("contenteditable") === "true") ||
                    (typeof target.getAttribute === "function" && target.getAttribute("role") === "searchbox") ||
                    (typeof target.getAttribute === "function" && target.getAttribute("role") === "textbox")
                )
            );

            // 1. Escape key handling
            if (e.key === "Escape") {
                if (!closeOnEscapeRef.current || loadingRef.current) return;
                // If a child component (e.g. dropdown within modal) already handled Escape, respect it
                if (e.defaultPrevented) return;

                e.preventDefault();
                onCloseRef.current?.();
                return;
            }

            // 2. Focus trap inside modal: ONLY intercept Tab and Shift+Tab
            if (e.key === "Tab" && modalRef.current) {
                const focusable = modalRef.current.querySelectorAll(
                    'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
                );

                if (focusable.length === 0) {
                    e.preventDefault();
                    return;
                }

                const first = focusable[0];
                const last = focusable[focusable.length - 1];

                if (e.shiftKey) {
                    if (document.activeElement === first) {
                        e.preventDefault();
                        last.focus();
                    }
                } else {
                    if (document.activeElement === last) {
                        e.preventDefault();
                        first.focus();
                    }
                }
                return;
            }

            // 3. Normal typing protection:
            // Under NO circumstance should normal character keys (letters, numbers, symbols, spaces, backspace)
            // be intercepted, interpreted as shortcuts, or cause focus to shift to the Close button or other popup controls.
            if (isEditable) {
                return;
            }
        };

        window.addEventListener("keydown", handleKeyDown);

        return () => {
            window.removeEventListener("keydown", handleKeyDown);
        };
    }, [isOpen]);

    if (!isOpen || typeof document === "undefined") return null;

    const handleOverlayClick = (e) => {
        if (closeOnOverlayClick && !loading && e.target === e.currentTarget) {
            onCloseRef.current?.();
        }
    };

    const modalMarkup = (
        <div
            className={`fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 md:p-6 bg-black/60 backdrop-blur-xs overflow-y-auto overscroll-contain transition-opacity duration-200 ${overlayClassName}`}
            onClick={handleOverlayClick}
            role="dialog"
            aria-modal="true"
            aria-labelledby={title ? ariaLabelledBy : undefined}
            aria-describedby={ariaDescribedBy}
        >
            <div
                ref={modalRef}
                className={`relative w-full ${maxWidth} max-h-[calc(100dvh-1.5rem)] sm:max-h-[calc(100dvh-2rem)] md:max-h-[calc(100dvh-3rem)] bg-white dark:bg-gray-850 rounded-2xl shadow-2xl border border-gray-100 dark:border-gray-750 flex flex-col my-auto overflow-hidden transition-all transform scale-100 text-gray-900 dark:text-gray-100 ${className}`}
                onClick={(e) => e.stopPropagation()}
            >
                {/* 1. Header: Fixed/Sticky at top of modal */}
                {customHeader ? (
                    customHeader
                ) : (title || showCloseButton) ? (
                    <div className={`shrink-0 px-5 sm:px-6 pt-5 pb-4 border-b border-gray-100 dark:border-gray-750 flex items-center justify-between gap-3 bg-white dark:bg-gray-850 z-10 ${headerClassName}`}>
                        <div className="min-w-0 flex-1">
                            {title && (
                                <h3 id={ariaLabelledBy} className="text-base sm:text-lg font-bold text-gray-900 dark:text-gray-100 leading-snug truncate">
                                    {title}
                                </h3>
                            )}
                            {subtitle && (
                                <p className="mt-1 text-xs text-gray-500 dark:text-gray-400 leading-relaxed line-clamp-2">
                                    {subtitle}
                                </p>
                            )}
                        </div>
                        {showCloseButton && !loading && (
                            <Tooltip content="Close dialog" variant="default" placement="left">
                                <button
                                    type="button"
                                    onClick={() => onCloseRef.current?.()}
                                    className="shrink-0 p-1.5 text-gray-400 dark:text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-750 rounded-lg transition-colors cursor-pointer"
                                    aria-label="Close dialog"
                                    data-modal-close="true"
                                >
                                    <svg className="w-5 h-5" viewBox="0 0 20 20" fill="currentColor">
                                        <path fillRule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clipRule="evenodd" />
                                    </svg>
                                </button>
                            </Tooltip>
                        )}
                    </div>
                ) : null}

                {/* 2. Body: Scrollable internal content area */}
                <div data-modal-body="true" className={`flex-1 min-h-0 overflow-y-auto px-5 sm:px-6 py-4 overscroll-contain text-gray-700 dark:text-gray-200 ${bodyClassName}`}>
                    {children}
                </div>

                {/* 3. Footer: Fixed/Sticky at bottom of modal */}
                {footer && (
                    <div data-modal-footer="true" className={`shrink-0 px-5 sm:px-6 py-3.5 bg-gray-50/80 dark:bg-gray-800/80 border-t border-gray-100 dark:border-gray-750 flex items-center z-10 ${footerClassName}`}>
                        {footer}
                    </div>
                )}
            </div>
        </div>
    );

    return createPortal(modalMarkup, document.body);
}
