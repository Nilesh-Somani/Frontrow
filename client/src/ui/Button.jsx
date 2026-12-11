import React from "react";

const VARIANT_CLASSES = {
    primary:
        "bg-linear-to-r from-purple-600 to-pink-600 hover:from-purple-700 hover:to-pink-700 text-white shadow-xs focus:ring-purple-500",
    indigo:
        "bg-linear-to-r from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700 text-white shadow-xs focus:ring-purple-500",
    secondary:
        "bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600 text-gray-800 dark:text-gray-100 border border-gray-300 dark:border-gray-600 focus:ring-gray-400",
    outline:
        "border-2 border-purple-600 text-purple-600 dark:text-purple-400 hover:bg-purple-600 hover:text-white focus:ring-purple-500",
    danger:
        "bg-red-600 hover:bg-red-700 text-white shadow-xs focus:ring-red-500",
    ghost:
        "bg-transparent hover:bg-gray-100 dark:hover:bg-gray-800 text-gray-700 dark:text-gray-300 focus:ring-gray-400",
};

const SIZE_CLASSES = {
    sm: "px-3 py-1.5 text-xs gap-1.5",
    md: "px-5 py-2.5 text-sm gap-2",
    lg: "px-6 py-3 text-base gap-2",
};

/**
 * Reusable accessible button with built-in button-level loading state and spinner.
 * Disables interaction automatically while `loading` is true.
 */
export default function Button({
    children,
    variant = "primary",
    size = "md",
    type = "button",
    loading = false,
    loadingText,
    disabled = false,
    fullWidth = false,
    leftIcon = null,
    rightIcon = null,
    className = "",
    onClick,
    ...rest
}) {
    const isDisabled = Boolean(disabled || loading);
    const variantCls = VARIANT_CLASSES[variant] || VARIANT_CLASSES.primary;
    const sizeCls = SIZE_CLASSES[size] || SIZE_CLASSES.md;

    return (
        <button
            type={type}
            onClick={onClick}
            disabled={isDisabled}
            aria-busy={loading ? "true" : undefined}
            className={`inline-flex items-center justify-center rounded-lg font-medium transition-all focus:outline-none focus:ring-2 focus:ring-offset-2 ${variantCls} ${sizeCls} ${
                fullWidth ? "w-full" : ""
            } ${isDisabled ? "opacity-60 cursor-not-allowed" : "cursor-pointer"} ${className}`}
            {...rest}
        >
            {loading ? (
                <svg
                    aria-hidden="true"
                    className="h-4 w-4 animate-spin shrink-0 text-current"
                    viewBox="0 0 24 24"
                    fill="none"
                >
                    <circle
                        className="opacity-25"
                        cx="12"
                        cy="12"
                        r="10"
                        stroke="currentColor"
                        strokeWidth="4"
                    />
                    <path
                        className="opacity-75"
                        fill="currentColor"
                        d="M4 12a8 8 0 018-8v3a5 5 0 00-5 5H4z"
                    />
                </svg>
            ) : (
                leftIcon && <span className="shrink-0 inline-flex items-center">{leftIcon}</span>
            )}

            <span>{loading ? (loadingText || children) : children}</span>

            {!loading && rightIcon && (
                <span className="shrink-0 inline-flex items-center">{rightIcon}</span>
            )}
        </button>
    );
}
