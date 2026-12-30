import { useEffect, useId, useRef } from "react";
import { createPortal } from "react-dom";
import Tooltip from "./Tooltip";

// Shared stacked modal registry and scroll containment manager
const modalStack = [];
let openModalsCount = 0;
let originalOverflow = "";
let originalPaddingRight = "";
let lastTouchY = 0;
let lastTouchX = 0;

function pushModal(id) {
    if (!id) return modalStack.length;
    if (!modalStack.includes(id)) {
        modalStack.push(id);
    }
    return modalStack.indexOf(id);
}

function removeModal(id) {
    const idx = modalStack.indexOf(id);
    if (idx !== -1) {
        modalStack.splice(idx, 1);
    }
}

function isTopmostModal(id) {
    return modalStack.length > 0 && modalStack[modalStack.length - 1] === id;
}

function canElementScrollY(el, deltaY) {
    if (!el || deltaY === 0) return false;
    if (el.scrollHeight <= el.clientHeight + 1) return false;
    if (deltaY < 0) return el.scrollTop > 0;
    return el.scrollTop + el.clientHeight < el.scrollHeight - 1;
}

function canElementScrollX(el, deltaX) {
    if (!el || deltaX === 0) return false;
    if (el.scrollWidth <= el.clientWidth + 1) return false;
    if (deltaX < 0) return el.scrollLeft > 0;
    return el.scrollLeft + el.clientWidth < el.scrollWidth - 1;
}

function isScrollableOverflow(val) {
    return val === "auto" || val === "scroll" || val === "overlay";
}

/**
 * Determines whether a wheel/touch scroll gesture at `target` should be permitted
 * without leaking to background page scroll.
 */
function shouldAllowModalScroll(target, deltaY, deltaX = 0) {
    if (typeof Element === "undefined" || !(target instanceof Element)) {
        return false;
    }

    // Exempt portaled overlays (dropdowns, datepickers, multiselects, etc.)
    const portalRoot = target.closest('[data-dialog-portal="true"]');
    if (portalRoot) {
        let cur = target;
        while (cur && cur !== portalRoot.parentElement) {
            if (Math.abs(deltaX) > Math.abs(deltaY) && canElementScrollX(cur, deltaX)) {
                return true;
            }
            if (deltaY !== 0 && canElementScrollY(cur, deltaY)) {
                return true;
            }
            if (cur === portalRoot) break;
            cur = cur.parentElement;
        }
        return true;
    }

    const modalScrollRoot = target.closest('[data-modal-scroll="true"]');
    if (!modalScrollRoot) {
        return false;
    }

    // Walk up from target to modalScrollRoot checking nested scrollables
    // (textarea, .console-log, .table-wrap, or any computed scrollable container)
    let cursor = target;
    while (cursor) {
        const isExplicitNested = cursor.matches("textarea, .console-log, .table-wrap");
        const isScrollContainer = cursor === modalScrollRoot || isExplicitNested;
        let overflowY = "";
        let overflowX = "";

        if (!isScrollContainer && typeof window !== "undefined" && typeof window.getComputedStyle === "function") {
            const style = window.getComputedStyle(cursor);
            overflowY = style.overflowY;
            overflowX = style.overflowX;
        }

        if (
            isScrollContainer ||
            isScrollableOverflow(overflowY) ||
            isScrollableOverflow(overflowX)
        ) {
            if (Math.abs(deltaX) > 0 && canElementScrollX(cursor, deltaX)) {
                return true;
            }
            if (Math.abs(deltaY) > 0 && canElementScrollY(cursor, deltaY)) {
                return true;
            }
        }

        if (cursor === modalScrollRoot) break;
        cursor = cursor.parentElement;
    }

    return false;
}

function handleTouchStartContainment(e) {
    if (e.touches && e.touches.length === 1) {
        lastTouchY = e.touches[0].clientY;
        lastTouchX = e.touches[0].clientX;
    }
}

function handleWheelContainment(e) {
    if (e.ctrlKey) return;
    if (!shouldAllowModalScroll(e.target, e.deltaY, e.deltaX)) {
        e.preventDefault();
    }
}

function handleTouchMoveContainment(e) {
    if (!e.touches || e.touches.length !== 1) return;
    const touch = e.touches[0];
    const deltaY = lastTouchY - touch.clientY;
    const deltaX = lastTouchX - touch.clientX;
    lastTouchY = touch.clientY;
    lastTouchX = touch.clientX;

    if (!shouldAllowModalScroll(e.target, deltaY, deltaX)) {
        e.preventDefault();
    }
}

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
        document.addEventListener("wheel", handleWheelContainment, { passive: false });
        document.addEventListener("touchstart", handleTouchStartContainment, { passive: true });
        document.addEventListener("touchmove", handleTouchMoveContainment, { passive: false });
    }
    openModalsCount++;
}

function unlockScroll() {
    if (typeof document === "undefined") return;
    openModalsCount = Math.max(0, openModalsCount - 1);
    if (openModalsCount === 0) {
        document.body.style.overflow = originalOverflow;
        document.body.style.paddingRight = originalPaddingRight;
        document.removeEventListener("wheel", handleWheelContainment);
        document.removeEventListener("touchstart", handleTouchStartContainment);
        document.removeEventListener("touchmove", handleTouchMoveContainment);
    }
}

/**
 * Shared, fully responsive, viewport-bounded Modal component.
 *
 * Guarantees:
 * 1. Viewport-bounded: never exceeds screen bounds (100dvh aware).
 * 2. Centered: remains centered within current visible viewport.
 * 3. 3-zone layout: Sticky header, scrollable body (internal overflow), sticky footer.
 * 4. Stacked modal queue (`modalStack`) with background scroll & wheel/touchmove containment.
 * 5. Keyboard accessibility: Escape key (topmost only, honoring defaultPrevented) & Tab trap.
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
    const modalId = useId();
    const overlayRef = useRef(null);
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

    // Register modal in module-level stack so Escape/Tab/z-index isolate to topmost modal
    useEffect(() => {
        if (!isOpen) return;
        const idx = pushModal(modalId);
        if (overlayRef.current) {
            overlayRef.current.style.zIndex = String(110 + Math.max(0, idx) * 2);
        }
        return () => {
            removeModal(modalId);
        };
    }, [isOpen, modalId]);

    // Save trigger element to restore focus when modal closes
    useEffect(() => {
        if (isOpen) {
            triggerElementRef.current = document.activeElement;
        } else if (
            triggerElementRef.current &&
            triggerElementRef.current.isConnected !== false &&
            typeof triggerElementRef.current.focus === "function"
        ) {
            triggerElementRef.current.focus();
            triggerElementRef.current = null;
        }
    }, [isOpen]);

    // Handle body scroll locking and wheel/touchmove containment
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
            if (!modalRef.current || !isTopmostModal(modalId)) return;

            // Never steal focus if an element inside the modal is ALREADY focused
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
                "input:not([disabled]):not([type='hidden']):not(.sr-only), textarea:not([disabled]), select:not([disabled])"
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
                'button:not([disabled]), [href], input:not([disabled]):not(.sr-only), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
            );
            const nonClose = Array.from(focusables).find(
                (el) => !el.matches("[data-modal-close='true'], [aria-label*='Close' i]")
            );
            if (nonClose && typeof nonClose.focus === "function") {
                nonClose.focus();
                return;
            }

            if (focusables[0] && typeof focusables[0].focus === "function") {
                focusables[0].focus();
            }
        }, 40);

        return () => {
            clearTimeout(focusTimer);
        };
    }, [isOpen, modalId]);

    // Handle Escape key and Tab focus trap strictly for the topmost modal
    useEffect(() => {
        if (!isOpen) return;

        const handleKeyDown = (e) => {
            if (!isTopmostModal(modalId)) return;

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
                // Respect inner dropdowns/pickers/tooltips that already handled Escape
                if (e.defaultPrevented) return;

                e.preventDefault();
                onCloseRef.current?.();
                return;
            }

            // 2. Focus trap inside topmost modal: ONLY intercept Tab and Shift+Tab
            if (e.key === "Tab" && modalRef.current) {
                const focusable = modalRef.current.querySelectorAll(
                    'button:not([disabled]), [href], input:not([disabled]):not(.sr-only), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
                );

                if (focusable.length === 0) {
                    e.preventDefault();
                    return;
                }

                const first = focusable[0];
                const last = focusable[focusable.length - 1];

                if (e.shiftKey) {
                    if (document.activeElement === first || !modalRef.current.contains(document.activeElement)) {
                        e.preventDefault();
                        last.focus();
                    }
                } else {
                    if (document.activeElement === last || !modalRef.current.contains(document.activeElement)) {
                        e.preventDefault();
                        first.focus();
                    }
                }
                return;
            }

            if (isEditable) {
                return;
            }
        };

        window.addEventListener("keydown", handleKeyDown);

        return () => {
            window.removeEventListener("keydown", handleKeyDown);
        };
    }, [isOpen, modalId]);

    if (!isOpen || typeof document === "undefined") return null;

    const handleOverlayClick = (e) => {
        if (closeOnOverlayClick && !loading && e.target === e.currentTarget) {
            onCloseRef.current?.();
        }
    };

    const modalMarkup = (
        <div
            ref={overlayRef}
            style={{ zIndex: 110 }}
            className={`fixed inset-0 flex items-center justify-center p-3 sm:p-4 md:p-6 bg-black/60 backdrop-blur-xs overflow-y-auto overscroll-contain transition-opacity duration-200 ${overlayClassName}`}
            onClick={handleOverlayClick}
            role="dialog"
            aria-modal="true"
            aria-labelledby={title ? ariaLabelledBy : undefined}
            aria-describedby={ariaDescribedBy}
            data-modal-id={modalId}
        >
            <div
                ref={modalRef}
                className={`relative w-full ${maxWidth} max-h-[calc(100dvh-1.5rem)] sm:max-h-[calc(100dvh-2rem)] md:max-h-[calc(100dvh-3rem)] bg-white dark:bg-gray-850 rounded-2xl shadow-2xl border border-gray-100 dark:border-gray-750 flex flex-col my-auto overflow-hidden transition-all transform scale-100 text-gray-900 dark:text-gray-100 ${className}`}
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
                <div
                    data-modal-body="true"
                    data-modal-scroll="true"
                    className={`flex-1 min-h-0 overflow-y-auto px-5 sm:px-6 py-4 overscroll-contain text-gray-700 dark:text-gray-200 ${bodyClassName}`}
                >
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
