import { useId } from "react";

const TOGGLE_SIZES = {
    sm: {
        track: "h-5 w-9 p-0.5",
        thumb: "h-4 w-4",
        checkedTranslate: "translate-x-4",
    },
    md: {
        track: "h-6 w-11 p-0.5",
        thumb: "h-5 w-5",
        checkedTranslate: "translate-x-5",
    },
};

export default function Toggle({
    label,
    description,
    checked = false,
    onChange,
    disabled = false,
    size = "md",
    ariaLabel,
    id,
    className = "",
}) {
    const generatedId = useId();
    const hasText = Boolean(label || description);
    const switchId = id || (hasText ? generatedId : undefined);
    const sizeStyles = TOGGLE_SIZES[size] || TOGGLE_SIZES.md;
    const isChecked = Boolean(checked);

    const buttonClasses = [
        "relative inline-flex box-border shrink-0 items-center rounded-full transition-colors duration-200 ease-in-out",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-500 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-gray-900",
        sizeStyles.track,
        isChecked
            ? `bg-purple-600${disabled ? "" : " hover:bg-purple-700"}`
            : "bg-gray-300 dark:bg-gray-600",
        disabled ? "opacity-50 cursor-not-allowed" : "cursor-pointer",
        !hasText ? className : "",
    ]
        .filter(Boolean)
        .join(" ");

    const thumbClasses = [
        "pointer-events-none inline-block rounded-full bg-white shadow-sm ring-0 transition-transform duration-200 ease-in-out",
        sizeStyles.thumb,
        isChecked ? sizeStyles.checkedTranslate : "translate-x-0",
    ].join(" ");

    const switchButton = (
        <button
            id={switchId}
            type="button"
            role="switch"
            aria-checked={isChecked}
            aria-label={ariaLabel || (typeof label === "string" ? label : undefined)}
            disabled={disabled}
            onClick={() => {
                if (!disabled) {
                    onChange?.(!isChecked);
                }
            }}
            className={buttonClasses}
        >
            <span aria-hidden="true" className={thumbClasses} />
        </button>
    );

    if (!hasText) {
        return switchButton;
    }

    return (
        <div
            className={`flex items-center justify-between gap-4 w-full ${className}`.trim()}
        >
            <div className="min-w-0 flex-1">
                {label && (
                    <label
                        htmlFor={switchId}
                        className={`block text-sm font-medium text-gray-900 dark:text-gray-100 ${
                            disabled ? "cursor-not-allowed opacity-70" : "cursor-pointer"
                        }`}
                    >
                        {label}
                    </label>
                )}
                {description && (
                    <p className="text-sm text-gray-500 dark:text-gray-400">
                        {description}
                    </p>
                )}
            </div>

            {switchButton}
        </div>
    );
}
