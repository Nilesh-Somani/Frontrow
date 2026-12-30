import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { parseSectionFromPath } from "../utils/routeUtils";
import { getScrollBehavior } from "../utils/scroll";

/**
 * Global navigation-aware scrolling manager.
 * - Normal navigation: instantly scrolls to PAGE TOP (0, 0).
 * - Explicit section navigation (e.g. /settings/section/security or /about-project/section/faq):
 *   waits for the target section to exist in the DOM, then scrolls smoothly into view.
 */
export default function ScrollManager() {
    const { pathname, hash } = useLocation();

    useEffect(() => {
        // Enforce manual scroll restoration so browser does not retain old scroll positions
        if ("scrollRestoration" in window.history) {
            window.history.scrollRestoration = "manual";
        }

        const section = parseSectionFromPath(pathname) || (hash ? hash.replace(/^#/, "") : null);

        if (!section) {
            // Normal navigation: ALWAYS scroll to top immediately
            window.scrollTo({ top: 0, left: 0, behavior: "instant" });
            document.documentElement.scrollTop = 0;
            document.body.scrollTop = 0;
            return;
        }

        // Explicit section requested: find target element in DOM
        const findAndScrollToElement = () => {
            const el =
                document.getElementById(section) ||
                document.querySelector(`[data-section="${section}"]`) ||
                document.querySelector(`[name="${section}"]`);

            if (el) {
                el.scrollIntoView({ behavior: getScrollBehavior("smooth"), block: "start" });
                return true;
            }
            return false;
        };

        // Try immediately
        if (findAndScrollToElement()) {
            return;
        }

        // If not in DOM yet (e.g. async data rendering), observe DOM mutations
        const observer = new MutationObserver(() => {
            if (findAndScrollToElement()) {
                observer.disconnect();
            }
        });

        observer.observe(document.body, {
            childList: true,
            subtree: true,
        });

        // Safety timeout to avoid observer running indefinitely
        const timer = setTimeout(() => {
            observer.disconnect();
        }, 2000);

        return () => {
            observer.disconnect();
            clearTimeout(timer);
        };
    }, [pathname, hash]);

    return null;
}
