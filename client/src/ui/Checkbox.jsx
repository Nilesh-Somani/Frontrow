import { useState, useId, forwardRef } from "react";
import FormFieldError from "./FormFieldError";

/**
 * Global Customizable & Accessible Checkbox Component
 *
 * Replaces native browser checkboxes with a fully custom, theme-aware vector
 * checkbox control. Supports both controlled (`checked`/`onChange`) and
 * uncontrolled (`defaultChecked`) modes, plus custom required-field validation.
 */
const Checkbox = forwardRef(function Checkbox(
    {
        label,
        description,
        checked,
        defaultChecked = false,
        onChange,
        onInvalid,
        disabled = false,
        required = false,
        requiredMessage = "",
        error = "",
        accent = "purple", // "purple" | "teal"
        value,
        id,
        name,
        className = "",
        labelClassName = "",
    },
    ref
) {
    const generatedId = useId();
    const inputId = id || (name ? `checkbox-${name}-${generatedId}` : `checkbox-${generatedId}`);
    const errorId = `${inputId}-error`;

    const isControlled = checked !== undefined;
    const [internalChecked, setInternalChecked] = useState(Boolean(defaultChecked));
    const [validationError, setValidationError] = useState("");

    const isChecked = isControlled ? Boolean(checked) : internalChecked;
    const activeError = error || validationError;

    const checkedStyle =
        accent === "teal"
            ? "bg-teal-600 border-teal-600 text-white"
            : "bg-purple-600 border-purple-600 text-white";

    const ringStyle =
        accent === "teal"
            ? "peer-focus-visible:ring-teal-400"
            : "peer-focus-visible:ring-purple-400";

    const handleChange = (e) => {
        if (disabled) return;
        const nextChecked = e.target.checked;
        if (!isControlled) {
            setInternalChecked(nextChecked);
        }
        if (validationError) {
            setValidationError("");
        }
        onChange?.(nextChecked, e);
    };

    const handleInvalid = (e) => {
        e.preventDefault();
        setValidationError(
            requiredMessage || `${label || name || "This selection"} is required`
        );
        onInvalid?.(e);
    };

    return (
        <div data-custom-field="checkbox" className={className}>
            <label
                htmlFor={inputId}
                className={`inline-flex items-start gap-2.5 select-none ${
                    disabled ? "cursor-not-allowed opacity-60" : "cursor-pointer"
                }`}
            >
                <div className="relative flex items-center justify-center mt-0.5 shrink-0">
                    <input
                        ref={ref}
                        id={inputId}
                        name={name}
                        value={value}
                        type="checkbox"
                        checked={isChecked}
                        disabled={disabled}
                        required={required}
                        onChange={handleChange}
                        onInvalid={handleInvalid}
                        aria-invalid={Boolean(activeError)}
                        aria-describedby={activeError ? errorId : undefined}
                        className="sr-only peer"
                    />
                    <div
                        className={`
                            w-4 h-4 rounded border transition-all duration-150 flex items-center justify-center
                            peer-focus-visible:ring-2 ${ringStyle} peer-focus-visible:ring-offset-1 dark:peer-focus-visible:ring-offset-gray-900
                            ${
                                isChecked
                                    ? checkedStyle
                                    : activeError
                                    ? "bg-white dark:bg-gray-800 border-red-400 dark:border-red-600"
                                    : "bg-white dark:bg-gray-800 border-gray-300 dark:border-gray-600 hover:border-purple-400 dark:hover:border-purple-500"
                            }
                        `.trim()}
                    >
                        {isChecked && (
                            <svg
                                className="w-3 h-3 stroke-current stroke-[2.5] fill-none"
                                viewBox="0 0 24 24"
                                aria-hidden="true"
                            >
                                <polyline points="20 6 9 17 4 12" />
                            </svg>
                        )}
                    </div>
                </div>

                {(label || description) && (
                    <div className="text-sm">
                        {label && (
                            <span
                                className={
                                    labelClassName ||
                                    `font-medium ${
                                        isChecked
                                            ? "text-gray-900 dark:text-gray-100"
                                            : "text-gray-700 dark:text-gray-300"
                                    }`
                                }
                            >
                                {label}
                                {required && (
                                    <span className="text-red-500 ml-1">*</span>
                                )}
                            </span>
                        )}
                        {description && (
                            <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                                {description}
                            </p>
                        )}
                    </div>
                )}
            </label>

            {activeError && <FormFieldError id={errorId} message={activeError} />}
        </div>
    );
});

export default Checkbox;
