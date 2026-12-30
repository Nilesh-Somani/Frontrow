import { useEffect } from "react";
import { Link, Outlet, useLocation } from "react-router-dom";
import ErrorBoundary from "../components/ErrorBoundary";
import { BrandIcon } from "../components/Icon";
import { getRouteDefaultTitle } from "../utils/routeTitles";
import { formatPageTitle } from "../hooks/usePageTitle";

/**
 * Dedicated distraction-free layout shell for `/auth` and `/auth/:mode` routes.
 * Omits the full marketing Navbar and Footer while preserving brand navigation,
 * dark mode styling, page title sync, and route error isolation.
 */
export default function AuthLayout() {
    const { pathname } = useLocation();

    useEffect(() => {
        const defaultTitle = getRouteDefaultTitle(pathname);
        document.title = formatPageTitle(defaultTitle);
    }, [pathname]);

    return (
        <div className="min-h-screen min-h-[100dvh] flex flex-col bg-gray-50 dark:bg-gray-900 text-gray-900 dark:text-gray-100 w-full max-w-full min-w-0 transition-colors">
            <a
                href="#main-content"
                className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[250] focus:px-4 focus:py-2 focus:rounded-lg focus:bg-purple-600 focus:text-white focus:font-semibold focus:shadow-lg focus:outline-none"
            >
                Skip to content
            </a>
            <header className="w-full border-b border-gray-200 dark:border-gray-800 bg-white/85 dark:bg-gray-900/85 backdrop-blur-md">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-14 flex items-center justify-between gap-4">
                    <Link
                        to="/"
                        className="inline-flex items-center gap-2 font-bold text-lg text-gray-900 dark:text-white hover:opacity-90 transition"
                    >
                        <span className="w-8 h-8 rounded-lg bg-linear-to-r from-purple-600 to-pink-600 text-white flex items-center justify-center shadow-xs">
                            <BrandIcon size={16} />
                        </span>
                        <span>Frontrow</span>
                    </Link>

                    <nav className="flex items-center gap-4 text-sm text-gray-600 dark:text-gray-400">
                        <Link to="/events" className="hover:text-purple-600 dark:hover:text-purple-400 transition">
                            Browse Events
                        </Link>
                        <Link to="/about-project/section/faq" className="hover:text-purple-600 dark:hover:text-purple-400 transition">
                            Help
                        </Link>
                    </nav>
                </div>
            </header>

            <main id="main-content" tabIndex={-1} className="flex-1 flex flex-col w-full max-w-full min-w-0 focus:outline-none">
                <ErrorBoundary>
                    <Outlet />
                </ErrorBoundary>
            </main>

            <footer className="py-4 px-4 border-t border-gray-200 dark:border-gray-800 text-center text-xs text-gray-500 dark:text-gray-400">
                <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-center gap-x-4 gap-y-1">
                    <span>© {new Date().getFullYear()} Frontrow</span>
                    <Link to="/privacy" className="hover:text-purple-600 dark:hover:text-purple-400 transition">
                        Privacy
                    </Link>
                    <Link to="/terms" className="hover:text-purple-600 dark:hover:text-purple-400 transition">
                        Terms
                    </Link>
                    <Link to="/about-project" className="hover:text-purple-600 dark:hover:text-purple-400 transition">
                        About
                    </Link>
                </div>
            </footer>
        </div>
    );
}
