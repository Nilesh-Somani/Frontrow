import { useState, useRef, useEffect, useId, useCallback } from "react";
import { createPortal } from "react-dom";
import { notifyOverlayOpened, notifyOverlayClosed } from "../utils/overlayCoordinator";

const VIEWPORT_PADDING = 8;
const GAP = 8;

let modalityInitialized = false;

function initInputModalityTracking() {
    if (modalityInitialized || typeof document === "undefined") return;
    modalityInitialized = true;

    const root = document.documentElement;
    if (!root.getAttribute("data-input-modality")) {
        root.setAttribute("data-input-modality", "pointer");
    }

    const onKeyDown = (e) => {
        if (e.key === "Tab" || e.key.startsWith("Arrow") || e.key === "Enter" || e.key === " ") {
            root.setAttribute("data-input-modality", "keyboard");
        }
    };
    const onPointer = () => {
        root.setAttribute("data-input-modality", "pointer");
    };

    document.addEventListener("keydown", onKeyDown, true);
    document.addEventListener("pointerdown", onPointer, true);
    document.addEventListener("touchstart", onPointer, { capture: true, passive: true });
}

function canHoverWithFinePointer() {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
        return true;
    }
    try {
        return window.matchMedia("(hover: hover) and (pointer: fine)").matches;
    } catch {
        return true;
    }
}

function isKeyboardModalityActive() {
    if (typeof document === "undefined") return false;
    return document.documentElement.getAttribute("data-input-modality") === "keyboard";
}

/**
 * Caller-theming design system variants.
 * Applies coherent styles across container, background, text, border, shadow, and arrow.
 */
const THEME_VARIANTS = {
    default: {
        popup: "bg-gray-900 dark:bg-gray-800 text-white border border-gray-700/80 dark:border-gray-700 shadow-xl",
        arrow: "bg-gray-900 dark:bg-gray-800 border-gray-700/80 dark:border-gray-700",
    },
    dark: {
        popup: "bg-gray-900 dark:bg-gray-800 text-white border border-gray-700/80 dark:border-gray-700 shadow-xl",
        arrow: "bg-gray-900 dark:bg-gray-800 border-gray-700/80 dark:border-gray-700",
    },
    light: {
        popup: "bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 border border-gray-200 dark:border-gray-700 shadow-xl ring-1 ring-black/5 dark:ring-white/10",
        arrow: "bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700",
    },
    navbar: {
        popup: "bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 border border-purple-100 dark:border-purple-900/60 shadow-xl ring-1 ring-purple-900/10 dark:ring-purple-500/20",
        arrow: "bg-white dark:bg-gray-800 border-purple-100 dark:border-purple-900/60",
    },
    footer: {
        popup: "bg-teal-900 dark:bg-gray-900 text-teal-100 dark:text-gray-200 border border-teal-600/80 dark:border-gray-700 shadow-2xl ring-1 ring-black/20",
        arrow: "bg-teal-900 dark:bg-gray-900 border-teal-600/80 dark:border-gray-700",
    },
    admin: {
        popup: "bg-slate-900 text-slate-100 border border-purple-500/40 shadow-xl ring-1 ring-purple-500/20",
        arrow: "bg-slate-900 border-purple-500/40",
    },
    settings: {
        popup: "bg-gray-800 text-gray-100 border border-gray-700 shadow-xl",
        arrow: "bg-gray-800 border-gray-700",
    },
    event: {
        popup: "bg-purple-950 text-purple-100 border border-purple-700/70 shadow-xl",
        arrow: "bg-purple-950 border-purple-700/70",
    },
};

/**
 * Computes viewport-aware tooltip coordinates and arrow offset with automatic edge flipping.
 */
function computeTooltipPosition(triggerRect, tooltipRect, placement = "top") {
    const viewportWidth = window.innerWidth || document.documentElement.clientWidth;
    const viewportHeight = window.innerHeight || document.documentElement.clientHeight;

    let targetPlacement = placement;

    // Collision detection & automatic flipping
    if (targetPlacement === "top") {
        const spaceAbove = triggerRect.top;
        const requiredAbove = tooltipRect.height + GAP + VIEWPORT_PADDING;
        if (spaceAbove < requiredAbove) {
            const spaceBelow = viewportHeight - triggerRect.bottom;
            if (spaceBelow >= requiredAbove) {
                targetPlacement = "bottom";
            }
        }
    } else if (targetPlacement === "bottom") {
        const spaceBelow = viewportHeight - triggerRect.bottom;
        const requiredBelow = tooltipRect.height + GAP + VIEWPORT_PADDING;
        if (spaceBelow < requiredBelow) {
            const spaceAbove = triggerRect.top;
            if (spaceAbove >= requiredBelow) {
                targetPlacement = "top";
            }
        }
    } else if (targetPlacement === "left") {
        const spaceLeft = triggerRect.left;
        const requiredLeft = tooltipRect.width + GAP + VIEWPORT_PADDING;
        if (spaceLeft < requiredLeft) {
            targetPlacement = "right";
        }
    } else if (targetPlacement === "right") {
        const spaceRight = viewportWidth - triggerRect.right;
        const requiredRight = tooltipRect.width + GAP + VIEWPORT_PADDING;
        if (spaceRight < requiredRight) {
            targetPlacement = "left";
        }
    }

    let rawTop = 0;
    let rawLeft = 0;

    if (targetPlacement === "top") {
        rawTop = triggerRect.top - tooltipRect.height - GAP;
        rawLeft = triggerRect.left + (triggerRect.width - tooltipRect.width) / 2;
    } else if (targetPlacement === "bottom") {
        rawTop = triggerRect.bottom + GAP;
        rawLeft = triggerRect.left + (triggerRect.width - tooltipRect.width) / 2;
    } else if (targetPlacement === "left") {
        rawLeft = triggerRect.left - tooltipRect.width - GAP;
        rawTop = triggerRect.top + (triggerRect.height - tooltipRect.height) / 2;
    } else if (targetPlacement === "right") {
        rawLeft = triggerRect.right + GAP;
        rawTop = triggerRect.top + (triggerRect.height - tooltipRect.height) / 2;
    }

    // Clamp to remain strictly within viewport
    const clampedLeft = Math.max(
        VIEWPORT_PADDING,
        Math.min(rawLeft, viewportWidth - tooltipRect.width - VIEWPORT_PADDING)
    );
    const clampedTop = Math.max(
        VIEWPORT_PADDING,
        Math.min(rawTop, viewportHeight - tooltipRect.height - VIEWPORT_PADDING)
    );

    // Arrow tracking relative to the tooltip popup
    let arrowOffset = 0;
    if (targetPlacement === "top" || targetPlacement === "bottom") {
        const triggerCenter = triggerRect.left + triggerRect.width / 2;
        const relOffset = triggerCenter - clampedLeft;
        arrowOffset = Math.max(10, Math.min(relOffset, tooltipRect.width - 10));
    } else {
        const triggerCenter = triggerRect.top + triggerRect.height / 2;
        const relOffset = triggerCenter - clampedTop;
        arrowOffset = Math.max(8, Math.min(relOffset, tooltipRect.height - 8));
    }

    return {
        top: Math.round(clampedTop),
        left: Math.round(clampedLeft),
        actualPlacement: targetPlacement,
        arrowOffset: Math.round(arrowOffset),
        isCalculated: true,
    };
}

function TooltipArrow({ showArrow, coords, activeTheme, arrowClassName = "" }) {
    if (!showArrow) return null;

    const { actualPlacement, arrowOffset } = coords;
    let arrowStyle = {};
    let borderClass = "";

    if (actualPlacement === "top") {
        arrowStyle = { left: `${arrowOffset}px`, transform: "translateX(-50%) rotate(45deg)" };
        borderClass = "border-r border-b -bottom-1";
    } else if (actualPlacement === "bottom") {
        arrowStyle = { left: `${arrowOffset}px`, transform: "translateX(-50%) rotate(45deg)" };
        borderClass = "border-l border-t -top-1";
    } else if (actualPlacement === "left") {
        arrowStyle = { top: `${arrowOffset}px`, transform: "translateY(-50%) rotate(45deg)" };
        borderClass = "border-t border-r -right-1";
    } else if (actualPlacement === "right") {
        arrowStyle = { top: `${arrowOffset}px`, transform: "translateY(-50%) rotate(45deg)" };
        borderClass = "border-b border-l -left-1";
    }

    return (
        <div
            aria-hidden="true"
            style={arrowStyle}
            className={`absolute w-2 h-2 ${borderClass} ${activeTheme.arrow} pointer-events-none transition-transform ${arrowClassName}`}
        />
    );
}

function TooltipPortalPopup({
    tooltipRef,
    tooltipId,
    coords,
    activeTheme,
    content,
    showArrow = true,
    className = "",
    contentClassName = "",
    arrowClassName = "",
}) {
    if (typeof document === "undefined") return null;

    return createPortal(
        <div
            ref={tooltipRef}
            id={tooltipId}
            role="tooltip"
            style={{
                position: "fixed",
                top: `${coords.top}px`,
                left: `${coords.left}px`,
                opacity: coords.isCalculated ? 1 : 0,
                pointerEvents: "none",
                zIndex: 200,
                whiteSpace: "normal",
                overflowWrap: "anywhere",
            }}
            className={`max-w-xs sm:max-w-sm rounded-lg px-2.5 py-1.5 text-xs font-medium transition-opacity duration-150 select-none whitespace-normal ${activeTheme.popup} ${className}`}
        >
            <div className={`relative z-10 ${contentClassName}`}>{content}</div>
            <TooltipArrow
                showArrow={showArrow}
                coords={coords}
                activeTheme={activeTheme}
                arrowClassName={arrowClassName}
            />
        </div>,
        document.body
    );
}

/**
 * Shared, viewport-aware, accessible Custom Tooltip component.
 *
 * Guarantees:
 * 1. Portal-safe: rendered into document.body to prevent clipping by overflow:hidden, cards, Navbar, Footer, or Modals.
 * 2. Viewport-aware: automatically detects top/bottom/left/right collisions, flips when necessary, and clamps within screen bounds.
 * 3. Themed to caller: supports standard variants (navbar, footer, admin, settings, event, light, dark) plus custom class overrides.
 * 4. Accessible: supports keyboard focus/blur, Escape key dismissal, role="tooltip", and aria-describedby binding.
 * 5. Input-modality gated: pairs `(hover: hover) and (pointer: fine)` with `html[data-input-modality]` so touch taps never leave stuck tooltips.
 */
export default function Tooltip({
    children,
    content,
    placement = "top", // 'top' | 'bottom' | 'left' | 'right'
    variant = "default", // 'default' | 'dark' | 'light' | 'navbar' | 'footer' | 'admin' | 'settings' | 'event'
    showArrow = true,
    disabled = false,
    delay = 60,
    className = "",
    contentClassName = "",
    arrowClassName = "",
    wrapperClassName = "",
    id,
}) {
    const [isOpen, setIsOpen] = useState(false);
    const [coords, setCoords] = useState({
        top: 0,
        left: 0,
        actualPlacement: placement,
        arrowOffset: 0,
        isCalculated: false,
    });

    const triggerRef = useRef(null);
    const tooltipRef = useRef(null);
    const showTimerRef = useRef(null);
    const generatedId = useId();
    const tooltipId = id || `tooltip-${generatedId}`;

    const activeTheme = THEME_VARIANTS[variant] || THEME_VARIANTS.default;

    useEffect(() => {
        initInputModalityTracking();
    }, []);

    const hideTooltip = useCallback(() => {
        clearTimeout(showTimerRef.current);
        setIsOpen(false);
        setCoords((prev) => (prev.isCalculated ? { ...prev, isCalculated: false } : prev));
    }, []);

    const showTooltip = useCallback(() => {
        if (disabled || !content) return;
        clearTimeout(showTimerRef.current);
        if (delay > 0) {
            showTimerRef.current = setTimeout(() => setIsOpen(true), delay);
        } else {
            setIsOpen(true);
        }
    }, [disabled, content, delay]);

    const handlePointerEnter = useCallback(
        (e) => {
            if (e?.pointerType === "touch" || !canHoverWithFinePointer()) return;
            showTooltip();
        },
        [showTooltip]
    );

    const handleMouseEnter = useCallback(() => {
        if (!canHoverWithFinePointer()) return;
        showTooltip();
    }, [showTooltip]);

    const handleFocusCapture = useCallback(() => {
        if (!isKeyboardModalityActive()) return;
        showTooltip();
    }, [showTooltip]);

    const calculatePosition = useCallback(() => {
        if (!triggerRef.current || !tooltipRef.current) return;
        const triggerRect = triggerRef.current.getBoundingClientRect();
        const tooltipRect = tooltipRef.current.getBoundingClientRect();
        setCoords(computeTooltipPosition(triggerRect, tooltipRect, placement));
    }, [placement]);

    useEffect(() => {
        if (isOpen) {
            notifyOverlayOpened(tooltipId, hideTooltip);
        } else {
            notifyOverlayClosed(tooltipId);
        }
        return () => notifyOverlayClosed(tooltipId);
    }, [isOpen, tooltipId, hideTooltip]);

    // Recalculate position whenever open or when window scrolls/resizes, and dismiss on pointerdown/Escape
    useEffect(() => {
        if (!isOpen) return;

        calculatePosition();

        const handleScrollOrResize = () => calculatePosition();
        window.addEventListener("scroll", handleScrollOrResize, true);
        window.addEventListener("resize", handleScrollOrResize);
        window.visualViewport?.addEventListener("resize", handleScrollOrResize);

        const handleKeyDown = (e) => {
            if (e.key === "Escape") {
                e.preventDefault();
                hideTooltip();
            }
        };
        const handlePointerDown = () => {
            hideTooltip();
        };

        window.addEventListener("keydown", handleKeyDown, true);
        document.addEventListener("pointerdown", handlePointerDown, true);

        return () => {
            window.removeEventListener("scroll", handleScrollOrResize, true);
            window.removeEventListener("resize", handleScrollOrResize);
            window.visualViewport?.removeEventListener("resize", handleScrollOrResize);
            window.removeEventListener("keydown", handleKeyDown, true);
            document.removeEventListener("pointerdown", handlePointerDown, true);
        };
    }, [isOpen, calculatePosition, hideTooltip]);

    useEffect(() => () => clearTimeout(showTimerRef.current), []);

    if (!content || disabled) {
        return children;
    }

    return (
        <span
            ref={triggerRef}
            onPointerEnter={handlePointerEnter}
            onPointerLeave={hideTooltip}
            onMouseEnter={handleMouseEnter}
            onMouseLeave={hideTooltip}
            onFocusCapture={handleFocusCapture}
            onBlurCapture={hideTooltip}
            aria-describedby={isOpen ? tooltipId : undefined}
            className={wrapperClassName ? (wrapperClassName.includes("flex") || wrapperClassName.includes("block") || wrapperClassName.includes("inline") ? wrapperClassName : `inline-flex items-center ${wrapperClassName}`) : "inline-flex items-center"}
        >
            {children}
            {isOpen && (
                <TooltipPortalPopup
                    tooltipRef={tooltipRef}
                    tooltipId={tooltipId}
                    coords={coords}
                    activeTheme={activeTheme}
                    content={content}
                    showArrow={showArrow}
                    className={className}
                    contentClassName={contentClassName}
                    arrowClassName={arrowClassName}
                />
            )}
        </span>
    );
}

function inferGlobalVariant(el) {
    const explicit = el?.getAttribute?.("data-tooltip-variant");
    if (explicit && THEME_VARIANTS[explicit]) return explicit;
    if (el?.closest?.("footer")) return "footer";
    if (el?.closest?.("header")) return "navbar";
    if (typeof window !== "undefined") {
        const path = window.location.pathname || "";
        if (path.startsWith("/admin") || path.startsWith("/analytics")) return "admin";
        if (path.startsWith("/settings")) return "settings";
        if (path.startsWith("/events")) return "event";
    }
    return "default";
}

function promoteNativeTitleAttribute(el) {
    if (!el || typeof el.getAttribute !== "function") return null;
    const tag = el.tagName?.toUpperCase();
    if (tag === "IFRAME") return null;

    const nativeTitle = el.getAttribute("title");
    if (nativeTitle && nativeTitle.trim()) {
        el.setAttribute("data-tooltip", nativeTitle.trim());
        if (!el.getAttribute("aria-label")) {
            el.setAttribute("aria-label", nativeTitle.trim());
        }
        el.removeAttribute("title");
    }

    const dataTooltip = el.getAttribute("data-tooltip");
    return dataTooltip && dataTooltip.trim() ? dataTooltip.trim() : null;
}

/**
 * GlobalTooltip: Mounted once at app root.
 * Intercepts any `[data-tooltip]` or residual native `[title]` attributes across HTML & SVG nodes,
 * suppressing OS default tooltips and rendering the themed Frontrow portal Tooltip globally.
 */
export function GlobalTooltip({ delay = 60 }) {
    const [activeTarget, setActiveTarget] = useState(null);
    const [tooltipState, setTooltipState] = useState({
        content: "",
        variant: "default",
        placement: "top",
    });
    const [coords, setCoords] = useState({
        top: 0,
        left: 0,
        actualPlacement: "top",
        arrowOffset: 0,
        isCalculated: false,
    });

    const tooltipRef = useRef(null);
    const timerRef = useRef(null);
    const activeTargetRef = useRef(null);
    const generatedId = useId();
    const tooltipId = `global-tooltip-${generatedId}`;

    const clearActive = useCallback(() => {
        clearTimeout(timerRef.current);
        if (activeTargetRef.current?.getAttribute?.("aria-describedby") === tooltipId) {
            activeTargetRef.current.removeAttribute("aria-describedby");
        }
        activeTargetRef.current = null;
        setActiveTarget(null);
        setCoords((prev) => ({ ...prev, isCalculated: false }));
        notifyOverlayClosed(tooltipId);
    }, [tooltipId]);

    const activateElement = useCallback(
        (targetEl) => {
            if (!targetEl || !(targetEl instanceof Element)) return;

            let cursor = targetEl;
            let foundEl = null;
            let foundText = null;
            while (cursor && cursor !== document.body && cursor !== document.documentElement) {
                const text = promoteNativeTitleAttribute(cursor);
                if (text) {
                    foundEl = cursor;
                    foundText = text;
                    break;
                }
                cursor = cursor.parentElement;
            }

            if (!foundEl || !foundText) return;
            if (activeTargetRef.current === foundEl) return;

            clearTimeout(timerRef.current);
            activeTargetRef.current = foundEl;

            const placement = foundEl.getAttribute("data-tooltip-placement") || "top";
            const variant = inferGlobalVariant(foundEl);

            timerRef.current = setTimeout(() => {
                if (activeTargetRef.current !== foundEl || !foundEl.isConnected) return;
                notifyOverlayOpened(tooltipId, clearActive);
                foundEl.setAttribute("aria-describedby", tooltipId);
                setTooltipState({ content: foundText, variant, placement });
                setActiveTarget(foundEl);
            }, delay);
        },
        [delay, tooltipId, clearActive]
    );

    useEffect(() => {
        if (typeof document === "undefined") return;

        initInputModalityTracking();

        const sweepTitles = (root = document) => {
            if (!root?.querySelectorAll) return;
            root.querySelectorAll("[title]:not(iframe)").forEach((el) => {
                promoteNativeTitleAttribute(el);
            });
        };
        sweepTitles(document);

        const observer = new MutationObserver((mutations) => {
            for (const m of mutations) {
                if (m.type === "attributes" && m.attributeName === "title" && m.target instanceof Element) {
                    promoteNativeTitleAttribute(m.target);
                } else if (m.type === "childList") {
                    m.addedNodes.forEach((node) => {
                        if (node instanceof Element) {
                            promoteNativeTitleAttribute(node);
                            sweepTitles(node);
                        }
                    });
                }
            }
        });

        observer.observe(document.body, {
            subtree: true,
            childList: true,
            attributes: true,
            attributeFilter: ["title"],
        });

        const handleMouseOver = (e) => {
            if (!canHoverWithFinePointer()) return;
            const el = e.target instanceof Element ? e.target : null;
            if (!el) return;
            const match = el.closest("[data-tooltip], [title]:not(iframe)");
            if (!match) {
                if (activeTargetRef.current && !activeTargetRef.current.contains(el)) {
                    clearActive();
                }
                return;
            }
            activateElement(match);
        };

        const handleMouseOut = (e) => {
            if (!activeTargetRef.current) return;
            const related = e.relatedTarget instanceof Element ? e.relatedTarget : null;
            if (!related || !activeTargetRef.current.contains(related)) {
                clearActive();
            }
        };

        const handleFocusIn = (e) => {
            if (!isKeyboardModalityActive()) return;
            const el = e.target instanceof Element ? e.target : null;
            if (!el) return;
            const match = el.closest("[data-tooltip], [title]:not(iframe)");
            if (match) activateElement(match);
        };

        const handleFocusOut = () => {
            clearActive();
        };

        const handlePointerDown = () => {
            if (activeTargetRef.current) {
                clearActive();
            }
        };

        const handleKeyDown = (e) => {
            if (e.key === "Escape" && activeTargetRef.current) {
                e.preventDefault();
                clearActive();
            }
        };

        document.addEventListener("mouseover", handleMouseOver, true);
        document.addEventListener("mouseout", handleMouseOut, true);
        document.addEventListener("focusin", handleFocusIn, true);
        document.addEventListener("focusout", handleFocusOut, true);
        document.addEventListener("pointerdown", handlePointerDown, true);
        window.addEventListener("keydown", handleKeyDown, true);

        return () => {
            observer.disconnect();
            clearTimeout(timerRef.current);
            notifyOverlayClosed(tooltipId);
            document.removeEventListener("mouseover", handleMouseOver, true);
            document.removeEventListener("mouseout", handleMouseOut, true);
            document.removeEventListener("focusin", handleFocusIn, true);
            document.removeEventListener("focusout", handleFocusOut, true);
            document.removeEventListener("pointerdown", handlePointerDown, true);
            window.removeEventListener("keydown", handleKeyDown, true);
        };
    }, [activateElement, clearActive, tooltipId]);

    useEffect(() => {
        if (!activeTarget || !tooltipRef.current) return;

        const updatePos = () => {
            if (!activeTarget.isConnected || !tooltipRef.current) {
                clearActive();
                return;
            }
            const triggerRect = activeTarget.getBoundingClientRect();
            const tooltipRect = tooltipRef.current.getBoundingClientRect();
            setCoords(computeTooltipPosition(triggerRect, tooltipRect, tooltipState.placement));
        };

        updatePos();
        window.addEventListener("scroll", updatePos, true);
        window.addEventListener("resize", updatePos);
        window.visualViewport?.addEventListener("resize", updatePos);
        return () => {
            window.removeEventListener("scroll", updatePos, true);
            window.removeEventListener("resize", updatePos);
            window.visualViewport?.removeEventListener("resize", updatePos);
        };
    }, [activeTarget, tooltipState, clearActive]);

    if (!activeTarget || !tooltipState.content) return null;

    const activeTheme = THEME_VARIANTS[tooltipState.variant] || THEME_VARIANTS.default;

    return (
        <TooltipPortalPopup
            tooltipRef={tooltipRef}
            tooltipId={tooltipId}
            coords={coords}
            activeTheme={activeTheme}
            content={tooltipState.content}
            showArrow
        />
    );
}
