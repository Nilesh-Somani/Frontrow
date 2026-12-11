import { useState, useId, forwardRef } from "react";
import FormFieldError from "./FormFieldError";
import { resolveFieldValidationMessage } from "../utils/formValidation";

/**
 * Global Customizable & Accessible Textarea Component
 *
 * Replaces native browser validation popups with custom themed `<FormFieldError />`
 * notifications and supports both controlled (`value`/`onChange`) and uncontrolled
 * (`defaultValue`/`name`) form flows.
 */
const Textarea = forwardRef(function Textarea(
    {
        label,
        description,
        value,
        defaultValue = "",
        onChange,
        onInvalid,
        onBlur,
        placeholder = "",
        rows = 4,
        disabled = false,
        readOnly = false,
        required = false,
        requiredMessage = "",
        minLength,
        maxLength,
        error = "",
        helperText = "",
        accent = "purple", // "purple" | "teal"
        className = "",
        labelClassName = "",
        textareaClassName = "",
        id,
        name,
        ...rest
    },
    ref
) {
    const generatedId = useId();
    const textareaId = id || (name ? `textarea-${name}` : `textarea-${generatedId}`);
    const errorId = `${textareaId}-error`;
    const helperId = `${textareaId}-helper`;

    const isControlled = value !== undefined;
    const [internalValue, setInternalValue] = useState(defaultValue ?? "");
    const [validationError, setValidationError] = useState("");

    const currentValue = isControlled ? (value ?? "") : internalValue;
    const activeError = error || validationError;

    const accentClass =
        accent === "teal"
            ? "border-gray-300 dark:border-gray-700 hover:border-teal-400 dark:hover:border-teal-500 focus:border-teal-600 dark:focus:border-teal-400 focus:ring-2 focus:ring-teal-100 dark:focus:ring-teal-900/40"
            : "border-gray-300 dark:border-gray-700 hover:border-purple-400 dark:hover:border-purple-500 focus:border-purple-600 dark:focus:border-purple-500 focus:ring-2 focus:ring-purple-100 dark:focus:ring-purple-900/40";

    const handleChange = (e) => {
        if (readOnly || disabled) return;
        const nextVal = e.target.value;
        if (!isControlled) {
            setInternalValue(nextVal);
        }
        if (validationError) {
            setValidationError("");
        }
        onChange?.(nextVal, e);
    };

    const handleInvalid = (e) => {
        e.preventDefault();
        const msg = resolveFieldValidationMessage({
            value: currentValue,
            label,
            name,
            type: "textarea",
            required,
            minLength,
            maxLength,
            customMessage: requiredMessage,
            validityTarget: e.target,
        });
        setValidationError(msg || `${label || name || "This field"} is required`);
        onInvalid?.(e);
    };

    const handleBlur = (e) => {
        if (validationError) {
            const msg = resolveFieldValidationMessage({
                value: currentValue,
                label,
                name,
                type: "textarea",
                required,
                minLength,
                maxLength,
                customMessage: requiredMessage,
                validityTarget: e.target,
            });
            setValidationError(msg);
        }
        onBlur?.(e);
    };

    return (
        <div
            data-custom-field="textarea"
            className={`w-full max-w-full min-w-0 ${className}`.trim()}
        >
            {label && (
                <label
                    htmlFor={textareaId}
                    className={
                        labelClassName ||
                        "block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5"
                    }
                >
                    {String(label).replace(/\s*\*$/, "")}
                    {(required || String(label).trim().endsWith("*")) && (
                        <span className="text-red-500 ml-1">*</span>
                    )}
                </label>
            )}

            {description && (
                <p className="text-xs text-gray-500 dark:text-gray-400 mb-1.5">
                    {description}
                </p>
            )}

            <textarea
                ref={ref}
                id={textareaId}
                name={name}
                rows={rows}
                value={currentValue}
                placeholder={placeholder}
                disabled={disabled}
                readOnly={readOnly}
                required={required}
                minLength={minLength}
                maxLength={maxLength}
                onChange={handleChange}
                onInvalid={handleInvalid}
                onBlur={handleBlur}
                aria-invalid={Boolean(activeError)}
                aria-required={required || undefined}
                aria-describedby={
                    activeError
                        ? errorId
                        : helperText
                        ? helperId
                        : undefined
                }
                className={`
                    w-full max-w-full min-w-0 rounded-lg border text-sm transition-all duration-150 px-3.5 py-2.5 bg-white dark:bg-gray-900 focus:outline-hidden resize-none
                    ${
                        activeError
                            ? "border-red-400 dark:border-red-700 text-red-900 dark:text-red-200 placeholder-red-300 dark:placeholder-red-700 focus:border-red-500 focus:ring-2 focus:ring-red-200 dark:focus:ring-red-950/50"
                            : `text-gray-900 dark:text-gray-100 placeholder-gray-400 dark:placeholder-gray-500 ${accentClass}`
                    }
                    ${
                        disabled || readOnly
                            ? "bg-gray-100 dark:bg-gray-800 text-gray-500 dark:text-gray-400 cursor-not-allowed opacity-75"
                            : ""
                    }
                    ${textareaClassName}
                `.trim()}
                {...rest}
            />

            {activeError && <FormFieldError id={errorId} message={activeError} />}

            {!activeError && helperText && (
                <p
                    id={helperId}
                    className="text-xs text-gray-500 dark:text-gray-400 mt-1.5"
                >
                    {helperText}
                </p>
            )}
        </div>
    );
});

export default Textarea;
