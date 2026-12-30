/**
 * Centralized Custom Form & Field Validation Engine
 *
 * Replaces native browser HTML5 constraint validation bubbles ("Please fill out this field")
 * with deterministic, accessible, human-readable validation messages and custom UI notifications.
 */

import { getScrollBehavior } from "./scroll.js";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const URL_REGEX = /^https?:\/\/[^\s/$.?#].[^\s]*$/i;

/**
 * Resolves a human-friendly validation error message for a form field.
 *
 * @param {Object} params
 * @param {string} [params.value] - Current field value
 * @param {string} [params.label] - Human-readable field label
 * @param {string} [params.name] - Field name fallback
 * @param {string} [params.type="text"] - Input type ("text", "email", "url", "number", "tel", "password", "date", "time", "file")
 * @param {boolean} [params.required=false] - Whether the field is required
 * @param {number | string} [params.min] - Minimum value (for number/date/time)
 * @param {number | string} [params.max] - Maximum value (for number/date/time)
 * @param {number} [params.minLength] - Minimum character length
 * @param {number} [params.maxLength] - Maximum character length
 * @param {string | RegExp} [params.pattern] - Optional validation pattern
 * @param {string} [params.customMessage] - Caller-supplied custom required/validation message
 * @param {HTMLInputElement | HTMLTextAreaElement | null} [params.validityTarget] - Optional DOM input element with ValidityState
 * @returns {string} Validation error message, or `""` if valid
 */
export function resolveFieldValidationMessage({
    value,
    label,
    name,
    type = "text",
    required = false,
    min,
    max,
    minLength,
    maxLength,
    pattern,
    customMessage = "",
    validityTarget = null,
} = {}) {
    const cleanLabel = String(label || name || "This field")
        .replace(/\*+$/, "")
        .trim();

    const strVal =
        value === null || value === undefined ? "" : String(value).trim();

    // 1. Check DOM ValidityState if provided from an `onInvalid` event
    if (validityTarget && validityTarget.validity) {
        const v = validityTarget.validity;
        if (v.valueMissing) {
            return customMessage || `${cleanLabel} is required`;
        }
        if (v.typeMismatch) {
            if (type === "email") {
                return `Please enter a valid email address (e.g., name@domain.com)`;
            }
            if (type === "url") {
                return `Please enter a valid website URL starting with http:// or https://`;
            }
            return customMessage || `Please enter a valid ${cleanLabel.toLowerCase()}`;
        }
        if (v.tooShort && minLength) {
            return `${cleanLabel} must be at least ${minLength} characters`;
        }
        if (v.tooLong && maxLength) {
            return `${cleanLabel} cannot exceed ${maxLength} characters`;
        }
        if (v.rangeUnderflow && min !== undefined && min !== "") {
            return `${cleanLabel} must be at least ${min}`;
        }
        if (v.rangeOverflow && max !== undefined && max !== "") {
            return `${cleanLabel} cannot exceed ${max}`;
        }
        if (v.stepMismatch) {
            return `Please enter a valid increment for ${cleanLabel.toLowerCase()}`;
        }
        if (v.patternMismatch) {
            return customMessage || `${cleanLabel} format is invalid`;
        }
        if (v.badInput) {
            return `Please enter a valid ${type === "number" ? "number" : "value"} for ${cleanLabel.toLowerCase()}`;
        }
    }

    // 2. Pure value-based validation (works even when `<form noValidate>` is used)
    if (required) {
        const isEmptyArray = Array.isArray(value) && value.length === 0;
        const isEmptyFile =
            type === "file" &&
            (!value || (Array.isArray(value) && value.length === 0));
        if (isEmptyArray || isEmptyFile || strVal === "" || value === false) {
            return customMessage || `${cleanLabel} is required`;
        }
    }

    if (strVal !== "") {
        if (type === "email" && !EMAIL_REGEX.test(strVal)) {
            return `Please enter a valid email address (e.g., name@domain.com)`;
        }
        if (type === "url" && !URL_REGEX.test(strVal)) {
            return `Please enter a valid website URL starting with http:// or https://`;
        }
        if (minLength !== undefined && strVal.length < Number(minLength)) {
            return `${cleanLabel} must be at least ${minLength} characters`;
        }
        if (maxLength !== undefined && strVal.length > Number(maxLength)) {
            return `${cleanLabel} cannot exceed ${maxLength} characters`;
        }
        if (type === "number") {
            const num = Number(strVal);
            if (Number.isNaN(num)) {
                return `Please enter a valid number for ${cleanLabel.toLowerCase()}`;
            }
            if (min !== undefined && min !== "" && num < Number(min)) {
                return `${cleanLabel} must be at least ${min}`;
            }
            if (max !== undefined && max !== "" && num > Number(max)) {
                return `${cleanLabel} cannot exceed ${max}`;
            }
        }
        if (pattern) {
            const regex =
                pattern instanceof RegExp ? pattern : new RegExp(pattern);
            if (!regex.test(strVal)) {
                return customMessage || `${cleanLabel} format is invalid`;
            }
        }
    }

    return "";
}

/**
 * Validates all constrained controls inside a `<form>` element without showing
 * any native browser validation popups.
 *
 * Fires the `invalid` event on each invalid control so custom components
 * (`Input`, `Textarea`, `DatePicker`, `TimePicker`, `FileUpload`, `Checkbox`, `Select`)
 * display their custom themed `<FormFieldError />` notifications, and focuses
 * the first invalid element smoothly.
 *
 * @param {HTMLFormElement | null} formElement
 * @returns {boolean} `true` if all controls are valid, `false` otherwise
 */
export function validateFormElement(formElement) {
    if (!formElement || typeof formElement.querySelectorAll !== "function") {
        return true;
    }

    const controls = Array.from(
        formElement.querySelectorAll("input, textarea, select")
    );
    let firstInvalidControl = null;
    let isFormValid = true;

    for (const control of controls) {
        if (control.disabled) continue;
        if (typeof control.checkValidity === "function") {
            const valid = control.checkValidity();
            if (!valid) {
                isFormValid = false;
                if (!firstInvalidControl) {
                    firstInvalidControl = control;
                }
            }
        }
    }

    if (!isFormValid && firstInvalidControl) {
        try {
            // Focus either the visible custom trigger in the same field wrapper or the control itself
            const wrapper = firstInvalidControl.closest("[data-custom-field]");
            const focusTarget =
                wrapper?.querySelector(
                    'button:not([disabled]), input:not([type="hidden"]):not(.sr-only):not([disabled]), textarea:not([disabled])'
                ) || firstInvalidControl;
            focusTarget?.scrollIntoView?.({ behavior: getScrollBehavior("smooth"), block: "center" });
            focusTarget?.focus?.({ preventScroll: true });
        } catch {
            // Ignore focus fallback errors in non-DOM test environments
        }
    }

    return isFormValid;
}
