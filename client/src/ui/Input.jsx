import { useState, useId, useRef, forwardRef } from "react";
import FormFieldError from "./FormFieldError";
import { resolveFieldValidationMessage } from "../utils/formValidation";

const SIZE_CLASSES = Object.freeze({
    sm: {
        base: "py-1.5 text-xs rounded-lg",
        padLeft: "pl-3",
        padLeftIcon: "pl-8",
        padRight: "pr-3",
        padRightStepper: "pr-16",
        iconSize: 15,
    },
    md: {
        base: "py-2.5 text-sm rounded-lg",
        padLeft: "pl-3.5",
        padLeftIcon: "pl-10",
        padRight: "pr-3.5",
        padRightStepper: "pr-18",
        iconSize: 18,
    },
    lg: {
        base: "py-3 text-sm sm:text-base rounded-lg",
        padLeft: "pl-4",
        padLeftIcon: "pl-11",
        padRight: "pr-4",
        padRightStepper: "pr-20",
        iconSize: 19,
    },
});

const ACCENT_CLASSES = Object.freeze({
    purple: "border-gray-300 dark:border-gray-700 hover:border-purple-400 dark:hover:border-purple-500 focus:border-purple-600 dark:focus:border-purple-400 focus:ring-2 focus:ring-purple-100 dark:focus:ring-purple-900/40",
    teal: "border-gray-300 dark:border-gray-700 hover:border-teal-400 dark:hover:border-teal-500 focus:border-teal-600 dark:focus:border-teal-400 focus:ring-2 focus:ring-teal-100 dark:focus:ring-teal-900/40",
});

/**
 * Global Customizable & Accessible Input Component
 *
 * Features:
 * 1. **Zero Native Validation Popups**: Intercepts `onInvalid` (`e.preventDefault()`) and
 *    renders a project-themed `<FormFieldError />` notification instead of the browser's
 *    uncustomizable "Please fill out this field" bubble.
 * 2. **Custom Number Stepper Controls**: When `type="number"`, replaces native browser
 *    spin arrows with themed `-` / `+` stepper buttons respecting `min`, `max`, and `step`.
 * 3. **Controlled & Uncontrolled Support**: Works with both `value`/`onChange` state and
 *    uncontrolled `defaultValue`/`name` `FormData` forms.
 * 4. **Flexible `onChange` Signature**: Emits `onChange(nextValue, event)` so handlers
 *    expecting either `(val)` or `(val, event)` work seamlessly.
 */
const Input = forwardRef(function Input(
    {
        label,
        description,
        value,
        defaultValue = "",
        onChange,
        onInvalid,
        onBlur,
        onKeyDown,
        type = "text",
        placeholder = "",
        disabled = false,
        readOnly = false,
        required = false,
        requiredMessage = "",
        error = "",
        helperText = "",
        icon: Icon = null,
        rightElement = null,
        size = "md", // "sm" | "md" | "lg"
        accent = "purple", // "purple" | "teal"
        showNumberControls = true,
        min,
        max,
        step = 1,
        minLength,
        maxLength,
        pattern,
        className = "",
        labelClassName = "",
        inputClassName = "",
        id,
        name,
        ...rest
    },
    forwardedRef
) {
    const generatedId = useId();
    const inputId = id || (name ? `input-${name}` : `input-${generatedId}`);
    const errorId = `${inputId}-error`;
    const helperId = `${inputId}-helper`;

    const isControlled = value !== undefined;
    const [internalValue, setInternalValue] = useState(defaultValue ?? "");
    const [validationError, setValidationError] = useState("");
    const inputRef = useRef(null);

    const currentValue = isControlled ? (value ?? "") : internalValue;
    const activeError = error || validationError;
    const activeSize = SIZE_CLASSES[size] || SIZE_CLASSES.md;
    const activeAccent = ACCENT_CLASSES[accent] || ACCENT_CLASSES.purple;
    const isNumberWithControls =
        type === "number" && showNumberControls && !disabled && !readOnly;

    const emitValueChange = (nextVal, syntheticOrNativeEvent) => {
        if (!isControlled) {
            setInternalValue(nextVal);
        }
        if (validationError) {
            setValidationError("");
        }
        onChange?.(nextVal, syntheticOrNativeEvent);
    };

    const handleChange = (e) => {
        if (readOnly || disabled) return;
        emitValueChange(e.target.value, e);
    };

    const handleInvalid = (e) => {
        // Suppress native browser "Please fill out this field" validation bubble
        e.preventDefault();
        const msg = resolveFieldValidationMessage({
            value: currentValue,
            label,
            name,
            type,
            required,
            min,
            max,
            minLength,
            maxLength,
            pattern,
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
                type,
                required,
                min,
                max,
                minLength,
                maxLength,
                pattern,
                customMessage: requiredMessage,
                validityTarget: e.target,
            });
            setValidationError(msg);
        }
        onBlur?.(e);
    };

    const handleStepNumber = (directionSign) => {
        if (disabled || readOnly) return;
        const numericStep = Number(step) && !Number.isNaN(Number(step)) ? Number(step) : 1;
        const currentNum =
            currentValue === "" || Number.isNaN(Number(currentValue))
                ? Number(min) || 0
                : Number(currentValue);

        // Handle floating point precision (e.g. step="0.01")
        const decimals = (String(numericStep).split(".")[1] || "").length;
        let nextNum = Number(
            (currentNum + directionSign * numericStep).toFixed(decimals)
        );

        if (min !== undefined && min !== "" && nextNum < Number(min)) {
            nextNum = Number(min);
        }
        if (max !== undefined && max !== "" && nextNum > Number(max)) {
            nextNum = Number(max);
        }

        const nextStr = String(nextNum);
        const syntheticEvent = {
            type: "change",
            target: { value: nextStr, name: name || "", id: inputId },
            currentTarget: { value: nextStr, name: name || "", id: inputId },
        };
        emitValueChange(nextStr, syntheticEvent);
    };

    const describedBy =
        [
            activeError ? errorId : null,
            !activeError && (helperText || description) ? helperId : null,
        ]
            .filter(Boolean)
            .join(" ") || undefined;

    return (
        <div
            data-custom-field="input"
            className={`w-full max-w-full min-w-0 ${className}`.trim()}
        >
            {label && (
                <label
                    htmlFor={inputId}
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

            <div className="relative rounded-lg shadow-2xs w-full">
                {Icon && (
                    <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-gray-400 dark:text-gray-500">
                        {typeof Icon === "function" ? (
                            <Icon size={activeSize.iconSize} />
                        ) : (
                            Icon
                        )}
                    </div>
                )}

                <input
                    ref={(node) => {
                        inputRef.current = node;
                        if (typeof forwardedRef === "function") forwardedRef(node);
                        else if (forwardedRef) forwardedRef.current = node;
                    }}
                    id={inputId}
                    name={name}
                    type={type}
                    value={currentValue}
                    placeholder={placeholder}
                    disabled={disabled}
                    readOnly={readOnly}
                    required={required}
                    min={min}
                    max={max}
                    step={type === "number" ? step : undefined}
                    minLength={minLength}
                    maxLength={maxLength}
                    pattern={pattern}
                    onChange={handleChange}
                    onInvalid={handleInvalid}
                    onBlur={handleBlur}
                    onKeyDown={onKeyDown}
                    aria-invalid={Boolean(activeError)}
                    aria-required={required || undefined}
                    aria-describedby={describedBy}
                    className={`
                        w-full max-w-full min-w-0 border transition-all duration-150 focus:outline-hidden
                        ${activeSize.base}
                        ${Icon ? activeSize.padLeftIcon : activeSize.padLeft}
                        ${
                            isNumberWithControls
                                ? activeSize.padRightStepper
                                : activeSize.padRight
                        }
                        ${
                            activeError
                                ? "border-red-400 dark:border-red-700 text-red-900 dark:text-red-200 placeholder-red-300 dark:placeholder-red-700 focus:border-red-500 focus:ring-2 focus:ring-red-200 dark:focus:ring-red-950/50"
                                : `text-gray-900 dark:text-gray-100 placeholder-gray-400 dark:placeholder-gray-500 ${activeAccent}`
                        }
                        ${
                            disabled || readOnly
                                ? "bg-gray-100 dark:bg-gray-800 text-gray-500 dark:text-gray-400 cursor-not-allowed opacity-75"
                                : "bg-white dark:bg-gray-900"
                        }
                        ${inputClassName}
                    `.trim()}
                    {...rest}
                />

                {/* Custom Number Stepper Controls (replaces native browser number spinners) */}
                {isNumberWithControls && !rightElement && (
                    <div className="absolute inset-y-1 right-1 flex items-center gap-0.5 bg-gray-50 dark:bg-gray-800 rounded-md px-1 border border-gray-200 dark:border-gray-700">
                        <button
                            type="button"
                            tabIndex={-1}
                            aria-label={`Decrease ${label || name || "value"}`}
                            onClick={() => handleStepNumber(-1)}
                            className="w-6 h-6 flex items-center justify-center rounded text-gray-600 dark:text-gray-300 hover:bg-gray-200/80 dark:hover:bg-gray-700 text-xs font-bold transition-colors cursor-pointer select-none"
                        >
                            −
                        </button>
                        <button
                            type="button"
                            tabIndex={-1}
                            aria-label={`Increase ${label || name || "value"}`}
                            onClick={() => handleStepNumber(1)}
                            className="w-6 h-6 flex items-center justify-center rounded text-gray-600 dark:text-gray-300 hover:bg-gray-200/80 dark:hover:bg-gray-700 text-xs font-bold transition-colors cursor-pointer select-none"
                        >
                            +
                        </button>
                    </div>
                )}

                {rightElement && (
                    <div className="absolute inset-y-0 right-0 pr-3 flex items-center">
                        {rightElement}
                    </div>
                )}
            </div>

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

export default Input;
