import React from "react";

/**
 * Full-screen global blocking overlay loader rendered during navigation route loads
 * or critical async operations triggered via `useOverlayLoader`.
 */
export default function OverlayLoader({
    open = false,
    visible,
    message = "Loading...",
    subMessage = "",
    blur = true,
    className = "",
}) {
    const isVisible = typeof visible === "boolean" ? visible : Boolean(open);
    if (!isVisible) return null;

    return (
        <div
            role="status"
            aria-live="polite"
            aria-busy="true"
            data-testid="global-overlay-loader"
            className={`fixed inset-0 z-[9999] flex items-center justify-center bg-gray-950/45 ${
                blur ? "backdrop-blur-xs" : ""
            } select-none ${className}`}
        >
            <div className="flex flex-col items-center gap-3.5 rounded-2xl border border-white/15 bg-white/95 dark:bg-gray-900/95 px-8 py-6 shadow-2xl text-center max-w-xs w-[calc(100%-2rem)]">
                <div className="relative h-12 w-12 flex items-center justify-center">
                    <span
                        aria-hidden="true"
                        className="absolute inset-0 rounded-full border-4 border-purple-200 dark:border-purple-900/60"
                    />
                    <span
                        aria-hidden="true"
                        className="absolute inset-0 rounded-full border-4 border-transparent border-t-purple-600 border-r-indigo-600 animate-spin"
                    />
                    <span
                        aria-hidden="true"
                        className="h-2.5 w-2.5 rounded-full bg-linear-to-r from-purple-600 to-pink-600 animate-pulse"
                    />
                </div>

                <div className="space-y-1">
                    <p className="text-sm font-semibold text-gray-900 dark:text-gray-100">
                        {message}
                    </p>
                    {subMessage && (
                        <p className="text-xs text-gray-500 dark:text-gray-400">
                            {subMessage}
                        </p>
                    )}
                </div>
            </div>
        </div>
    );
}
