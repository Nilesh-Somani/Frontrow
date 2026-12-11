import React, { useCallback, useContext, useMemo, useState } from "react";
import OverlayLoaderContext from "./overlayLoaderContextValue";

/**
 * Provides imperative and promise-scoped global blocking overlay state across the app.
 * Multiple nested `showOverlay` calls are reference-counted so the overlay stays up
 * until every tracked operation completes.
 */
export function OverlayLoaderProvider({ children }) {
    const [activeCount, setActiveCount] = useState(0);
    const [message, setMessage] = useState("Loading...");
    const [subMessage, setSubMessage] = useState("");

    const showOverlay = useCallback((nextMessage = "Loading...", nextSubMessage = "") => {
        if (nextMessage) setMessage(nextMessage);
        setSubMessage(nextSubMessage || "");
        setActiveCount((prev) => prev + 1);
    }, []);

    const hideOverlay = useCallback(() => {
        setActiveCount((prev) => Math.max(0, prev - 1));
    }, []);

    const withOverlayLoader = useCallback(
        async (task, nextMessage = "Processing...", nextSubMessage = "") => {
            showOverlay(nextMessage, nextSubMessage);
            try {
                return await task();
            } finally {
                hideOverlay();
            }
        },
        [showOverlay, hideOverlay]
    );

    const value = useMemo(
        () => ({
            isOverlayLoading: activeCount > 0,
            message,
            subMessage,
            showOverlay,
            hideOverlay,
            withOverlayLoader,
        }),
        [activeCount, message, subMessage, showOverlay, hideOverlay, withOverlayLoader]
    );

    return (
        <OverlayLoaderContext.Provider value={value}>
            {children}
        </OverlayLoaderContext.Provider>
    );
}

/**
 * Hook for controlling the global blocking overlay loader from any component.
 */
// eslint-disable-next-line react-refresh/only-export-components
export function useOverlayLoader() {
    return useContext(OverlayLoaderContext);
}
