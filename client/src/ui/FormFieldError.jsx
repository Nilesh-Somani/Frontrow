import { InfoIcon } from "../components/Icon";

/**
 * Custom Themed Form Field Validation Notification Component
 *
 * Replaces uncustomizable native browser validation bubbles ("Please fill out this field")
 * with an accessible (`role="alert"`, `aria-live="assertive"`), theme-synchronized
 * inline notification banner that adapts to Light and Dark themes.
 */
export default function FormFieldError({
    id,
    message,
    className = "",
}) {
    if (!message) return null;

    return (
        <div
            id={id}
            role="alert"
            aria-live="assertive"
            className={`mt-1.5 flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-red-50/90 dark:bg-red-950/45 border border-red-200 dark:border-red-800/70 text-red-700 dark:text-red-300 text-xs font-medium shadow-2xs transition-all duration-150 ${className}`.trim()}
        >
            <span className="shrink-0 text-red-500 dark:text-red-400 flex items-center" aria-hidden="true">
                <InfoIcon size={14} />
            </span>
            <span className="leading-snug">{message}</span>
        </div>
    );
}
