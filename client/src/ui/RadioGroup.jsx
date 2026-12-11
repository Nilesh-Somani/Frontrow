import { useState, useId } from "react";
import FormFieldError from "./FormFieldError";

/**
 * Global Customizable & Accessible RadioGroup Component
 *
 * Replaces native browser radio buttons with custom themed vector indicators
 * and card selectors. Suppresses native browser validation bubbles in favor
 * of custom `<FormFieldError />` notifications.
 */
export default function RadioGroup({
    label,
    name,
    value,
    onChange,
    options = [],
    disabled = false,
    required = false,
    requiredMessage = "",
    error = "",
    layout = "vertical", // 'vertical' | 'horizontal' | 'cards'
    className = "",
}) {
    const generatedId = useId();
    const errorId = `radiogroup-${name || generatedId}-error`;
    const [validationError, setValidationError] = useState("");
    const activeError = error || validationError;

    const handleSelect = (optVal) => {
        if (validationError) setValidationError("");
        onChange?.(optVal);
    };

    const handleInvalid = (e) => {
        e.preventDefault();
        setValidationError(
            requiredMessage || `${label || name || "Selection"} is required`
        );
    };

    return (
        <fieldset data-custom-field="radiogroup" className={`w-full ${className}`}>
            {label && (
                <legend className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                    {label}
                    {required && <span className="text-red-500 ml-1">*</span>}
                </legend>
            )}

            <div
                className={`
                    ${layout === "horizontal" ? "flex flex-wrap gap-4" : ""}
                    ${layout === "cards" ? "grid grid-cols-1 sm:grid-cols-2 gap-3" : ""}
                    ${layout === "vertical" ? "space-y-2.5" : ""}
                `.trim()}
            >
                {options.map((option) => {
                    const optVal = typeof option === "object" ? option.value : option;
                    const optLabel = typeof option === "object" ? option.label : option;
                    const optDesc = typeof option === "object" ? option.description : null;
                    const optIcon = typeof option === "object" ? option.icon : null;
                    const isSelected = value === optVal;
                    const isOptionDisabled =
                        disabled || (typeof option === "object" && option.disabled);

                    if (layout === "cards") {
                        return (
                            <label
                                key={String(optVal)}
                                className={`
                                    relative flex items-center p-3.5 rounded-lg border cursor-pointer transition-all duration-150
                                    ${
                                        isSelected
                                            ? "border-purple-600 dark:border-purple-500 bg-purple-50/50 dark:bg-purple-950/30 ring-1 ring-purple-600 dark:ring-purple-500"
                                            : "border-gray-200 dark:border-gray-700 hover:border-gray-300 dark:hover:border-gray-600 bg-white dark:bg-gray-800"
                                    }
                                    ${
                                        isOptionDisabled
                                            ? "opacity-60 cursor-not-allowed bg-gray-50 dark:bg-gray-800/50"
                                            : ""
                                    }
                                `.trim()}
                            >
                                <input
                                    type="radio"
                                    name={name}
                                    value={optVal}
                                    checked={isSelected}
                                    disabled={isOptionDisabled}
                                    required={required}
                                    onChange={() => handleSelect(optVal)}
                                    onInvalid={handleInvalid}
                                    className="sr-only peer"
                                />

                                {optIcon && (
                                    <div
                                        className={`mr-3 p-2 rounded-lg ${
                                            isSelected
                                                ? "bg-purple-600 text-white"
                                                : "bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300"
                                        }`}
                                    >
                                        {typeof optIcon === "function"
                                            ? optIcon({ size: 18 })
                                            : optIcon}
                                    </div>
                                )}

                                <div className="flex-1 min-w-0">
                                    <div className="text-sm font-medium text-gray-900 dark:text-gray-100">
                                        {optLabel}
                                    </div>
                                    {optDesc && (
                                        <div className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                                            {optDesc}
                                        </div>
                                    )}
                                </div>

                                <div
                                    className={`
                                        w-4 h-4 rounded-full border flex items-center justify-center ml-2 shrink-0
                                        ${
                                            isSelected
                                                ? "border-purple-600 dark:border-purple-400"
                                                : "border-gray-300 dark:border-gray-600"
                                        }
                                    `.trim()}
                                >
                                    {isSelected && (
                                        <div className="w-2 h-2 rounded-full bg-purple-600" />
                                    )}
                                </div>
                            </label>
                        );
                    }

                    return (
                        <label
                            key={String(optVal)}
                            className={`inline-flex items-center gap-2.5 select-none ${
                                isOptionDisabled
                                    ? "opacity-60 cursor-not-allowed"
                                    : "cursor-pointer"
                            }`}
                        >
                            <input
                                type="radio"
                                name={name}
                                value={optVal}
                                checked={isSelected}
                                disabled={isOptionDisabled}
                                required={required}
                                onChange={() => handleSelect(optVal)}
                                onInvalid={handleInvalid}
                                className="sr-only peer"
                            />
                            <div
                                className={`
                                    w-4 h-4 rounded-full border transition-all duration-150 flex items-center justify-center
                                    peer-focus-visible:ring-2 peer-focus-visible:ring-purple-400 peer-focus-visible:ring-offset-1 dark:peer-focus-visible:ring-offset-gray-900
                                    ${
                                        isSelected
                                            ? "border-purple-600 dark:border-purple-400"
                                            : "border-gray-300 dark:border-gray-600 hover:border-gray-400 dark:hover:border-gray-500"
                                    }
                                `.trim()}
                            >
                                {isSelected && (
                                    <div className="w-2 h-2 rounded-full bg-purple-600" />
                                )}
                            </div>
                            <span
                                className={`text-sm ${
                                    isSelected
                                        ? "text-gray-900 dark:text-gray-100 font-medium"
                                        : "text-gray-700 dark:text-gray-300"
                                }`}
                            >
                                {optLabel}
                            </span>
                        </label>
                    );
                })}
            </div>

            {activeError && <FormFieldError id={errorId} message={activeError} />}
        </fieldset>
    );
}
