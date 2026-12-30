import { useMemo } from "react";
import { evaluatePasswordStrength, MIN_PASSWORD_LENGTH } from "../utils/passwordStrength";
import { AlertWarningIcon, CheckIcon, CloseIcon } from "./Icon";

/**
 * Shared, accessible Password Strength Meter.
 * Evaluates realistic password quality (entropy, dictionary, sequences, repetition, user inputs)
 * and distinguishes backend policy compliance from estimated guessing resistance.
 *
 * @param {string} password - The password being typed.
 * @param {Array<string>} userInputs - Optional user fields to guard against personal info in passwords.
 * @param {string} className - Optional container styling overrides.
 * @param {boolean} showRequirements - Whether to show the policy checklist (default: true).
 */
export default function PasswordStrengthMeter({
    password = "",
    userInputs = [],
    className = "",
    showRequirements = true,
}) {
    const analysis = useMemo(
        () => evaluatePasswordStrength(password, userInputs),
        [password, userInputs]
    );

    // If user hasn't typed anything yet, remain compact or show clean baseline
    const hasTyped = Boolean(password && password.length > 0);

    const {
        score,
        level,
        hasMinLength,
        policyPassed,
        warning,
        suggestions,
    } = analysis;

    return (
        <div className={`mt-2 space-y-2 text-xs transition-all ${className}`} aria-atomic="true">
            {/* 1. Header with Text Label and Badge */}
            <div className="flex items-center justify-between gap-2">
                <span className="font-medium text-gray-700 dark:text-gray-300">
                    Password Strength
                </span>
                {hasTyped ? (
                    <span
                        className={`px-2 py-0.5 rounded-md font-semibold text-[11px] border ${level.badgeBg}`}
                    >
                        {level.label}
                    </span>
                ) : (
                    <span className="text-gray-400 dark:text-gray-500 text-[11px]">
                        Not entered
                    </span>
                )}
            </div>

            {/* 2. Visual Segmented Progress Bar */}
            <div
                role="progressbar"
                aria-valuenow={hasTyped ? level.percentage : 0}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label="Password strength"
                aria-valuetext={hasTyped ? `Password strength: ${level.label}` : "No password entered"}
                className="grid grid-cols-4 gap-1.5 h-1.5 w-full bg-gray-100 dark:bg-gray-700 rounded-full p-0.5 overflow-hidden"
            >
                {[0, 1, 2, 3].map((step) => {
                    const isActive = hasTyped && score >= step + 1;
                    const isLowestActive = hasTyped && score === 0 && step === 0;

                    let barColor = "bg-gray-200 dark:bg-gray-600";
                    if (isActive || isLowestActive) {
                        barColor = level.barColor;
                    }

                    return (
                        <div
                            key={step}
                            className={`h-full rounded-full transition-colors duration-200 ${barColor}`}
                        />
                    );
                })}
            </div>

            {/* 3. Screen Reader Live Announcement */}
            <div className="sr-only" aria-live="polite">
                {hasTyped
                    ? `Password strength is ${level.label}. ${policyPassed ? "Meets minimum required length." : "Does not meet minimum length."} ${warning ? `Warning: ${warning}.` : ""}`
                    : "Password input is empty."}
            </div>

            {/* 4. Live Requirements Checklist & Feedback */}
            {hasTyped && (
                <div className="space-y-1 pt-0.5">
                    {/* Policy condition */}
                    {showRequirements && (
                        <div className="flex items-center gap-1.5 text-[11px]">
                            {hasMinLength ? (
                                <CheckIcon size={13} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
                            ) : (
                                <CloseIcon size={13} className="text-red-500 dark:text-red-400 shrink-0" />
                            )}
                            <span className={hasMinLength ? "text-gray-600 dark:text-gray-400 font-medium" : "text-red-600 dark:text-red-400 font-medium"}>
                                Minimum {MIN_PASSWORD_LENGTH} characters required
                            </span>
                        </div>
                    )}

                    {/* Warning if any */}
                    {warning && (
                        <div className="flex items-start gap-1.5 text-amber-700 dark:text-amber-300 bg-amber-50/80 dark:bg-amber-950/40 border border-amber-200/80 dark:border-amber-800/80 rounded-md p-1.5 text-[11px] leading-relaxed">
                            <AlertWarningIcon size={14} className="shrink-0 mt-0.5" />
                            <span>{warning}</span>
                        </div>
                    )}

                    {/* Suggestions */}
                    {suggestions.length > 0 && (
                        <ul className="space-y-0.5 text-[11px] text-gray-500 dark:text-gray-400 pl-0.5 list-none">
                            {suggestions.map((sug, idx) => (
                                <li key={idx} className="flex items-start gap-1.5">
                                    <span className="text-gray-400 dark:text-gray-500 leading-none mt-0.5" aria-hidden="true">•</span>
                                    <span>{sug}</span>
                                </li>
                            ))}
                        </ul>
                    )}
                </div>
            )}
        </div>
    );
}
