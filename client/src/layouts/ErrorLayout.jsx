import { useEffect } from "react";
import {
    Link,
    Outlet,
    isRouteErrorResponse,
    useLocation,
    useNavigate,
    useRouteError,
} from "react-router-dom";
import ErrorBoundary from "../components/ErrorBoundary";
import { BrandIcon } from "../components/Icon";
import { Button } from "../ui";
import { getRouteDefaultTitle } from "../utils/routeTitles";
import { formatPageTitle } from "../hooks/usePageTitle";

/**
 * Shared chrome-free shell for 404 (`*`) and React Router route-level error boundaries.
 * Renders either child route content (`<Outlet />`) or a structured route error view.
 */
export default function ErrorLayout({ routeError = null }) {
    const { pathname } = useLocation();
    const navigate = useNavigate();

    useEffect(() => {
        if (routeError) {
            document.title = formatPageTitle("Something Went Wrong");
            return;
        }
        const defaultTitle = getRouteDefaultTitle(pathname);
        document.title = formatPageTitle(defaultTitle);
    }, [pathname, routeError]);

    const statusCode = isRouteErrorResponse(routeError) ? routeError.status : 500;
    const errorTitle = isRouteErrorResponse(routeError)
        ? routeError.statusText || `Error ${routeError.status}`
        : "Unexpected Application Error";
    const errorMessage = isRouteErrorResponse(routeError)
        ? (typeof routeError.data === "string" ? routeError.data : routeError.data?.message) ||
          "The requested route could not be loaded."
        : routeError?.message || "An unexpected error occurred while loading this page.";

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

                    <div className="flex items-center gap-3 text-sm">
                        <Link
                            to="/events"
                            className="text-gray-600 dark:text-gray-400 hover:text-purple-600 dark:hover:text-purple-400 transition"
                        >
                            Events
                        </Link>
                        <Link
                            to="/about-project"
                            className="text-gray-600 dark:text-gray-400 hover:text-purple-600 dark:hover:text-purple-400 transition"
                        >
                            About
                        </Link>
                    </div>
                </div>
            </header>

            <main id="main-content" tabIndex={-1} className="flex-1 flex flex-col w-full max-w-full min-w-0 focus:outline-none">
                {routeError ? (
                    <div className="flex-1 flex items-center justify-center px-4 py-16">
                        <div className="max-w-lg w-full rounded-2xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 p-8 shadow-sm text-center space-y-4">
                            <p className="text-5xl font-bold text-purple-600 dark:text-purple-400">
                                {statusCode}
                            </p>
                            <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-100">
                                {errorTitle}
                            </h1>
                            <p className="text-sm text-gray-600 dark:text-gray-400">
                                {errorMessage}
                            </p>
                            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                                <Button onClick={() => navigate("/", { replace: true })}>
                                    Go to Home
                                </Button>
                                <Button
                                    variant="secondary"
                                    onClick={() => window.location.reload()}
                                >
                                    Reload Page
                                </Button>
                            </div>
                        </div>
                    </div>
                ) : (
                    <ErrorBoundary>
                        <Outlet />
                    </ErrorBoundary>
                )}
            </main>

            <footer className="py-4 px-4 border-t border-gray-200 dark:border-gray-800 text-center text-xs text-gray-500 dark:text-gray-400">
                <span>Frontrow Support & Diagnostics · </span>
                <Link to="/about-project/section/faq" className="text-purple-600 dark:text-purple-400 hover:underline">
                    View FAQ & Support
                </Link>
            </footer>
        </div>
    );
}

/**
 * React Router `errorElement` wrapper so `useRouteError()` is only called within
 * an active router error boundary context.
 */
export function RouteErrorBoundary() {
    const error = useRouteError();
    return <ErrorLayout routeError={error} />;
}
