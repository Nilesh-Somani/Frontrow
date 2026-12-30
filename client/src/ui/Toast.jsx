import { useEffect } from "react";

export default function Toast({ message, type = "success", onClose }) {
    useEffect(() => {
        if (!message) return;

        const timer = setTimeout(() => {
            onClose?.();
        }, 2600);

        return () => clearTimeout(timer);
    }, [message, onClose]);

    if (!message) return null;

    const styles = {
        success: "border-green-200 dark:border-green-900 bg-green-50 dark:bg-green-950/80 text-green-700 dark:text-green-300",
        error: "border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/80 text-red-700 dark:text-red-300",
        info: "border-purple-200 dark:border-purple-900 bg-purple-50 dark:bg-purple-950/80 text-purple-700 dark:text-purple-300",
    };

    return (
        <div
            role="status"
            aria-live="polite"
            className="fixed bottom-5 right-4 sm:right-5 z-[210] max-w-[calc(100vw-2rem)] sm:max-w-sm w-full"
        >
            <div className={`border rounded-xl px-4 py-3 shadow-lg ${styles[type] || styles.info}`}>
                <p className="text-sm font-medium">{message}</p>
            </div>
        </div>
    );
}
