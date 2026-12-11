import zxcvbn from "zxcvbn";

export const MIN_PASSWORD_LENGTH = 8;

export const STRENGTH_LEVELS = [
    {
        score: 0,
        key: "very_weak",
        label: "Very Weak",
        color: "red",
        barColor: "bg-red-500",
        textColor: "text-red-600",
        badgeBg: "bg-red-50 text-red-700 border-red-200",
        percentage: 20,
    },
    {
        score: 1,
        key: "weak",
        label: "Weak",
        color: "amber",
        barColor: "bg-amber-500",
        textColor: "text-amber-600",
        badgeBg: "bg-amber-50 text-amber-700 border-amber-200",
        percentage: 40,
    },
    {
        score: 2,
        key: "fair",
        label: "Fair",
        color: "yellow",
        barColor: "bg-yellow-500",
        textColor: "text-yellow-600",
        badgeBg: "bg-yellow-50 text-yellow-700 border-yellow-200",
        percentage: 60,
    },
    {
        score: 3,
        key: "strong",
        label: "Strong",
        color: "blue",
        barColor: "bg-blue-600",
        textColor: "text-blue-600",
        badgeBg: "bg-blue-50 text-blue-700 border-blue-200",
        percentage: 80,
    },
    {
        score: 4,
        key: "very_strong",
        label: "Very Strong",
        color: "emerald",
        barColor: "bg-emerald-600",
        textColor: "text-emerald-600",
        badgeBg: "bg-emerald-50 text-emerald-700 border-emerald-200",
        percentage: 100,
    },
];

/**
 * Sanitize and extract user dictionary terms (safely avoiding empty/short tokens)
 * to evaluate user-specific password weaknesses without leaking info.
 */
function prepareUserDictionary(userInputs) {
    if (!Array.isArray(userInputs)) return [];

    const dict = new Set();
    for (const item of userInputs) {
        if (!item || typeof item !== "string") continue;
        const trimmed = item.trim().toLowerCase();
        if (trimmed.length >= 2) {
            dict.add(trimmed);
            // If email, also extract username portion
            if (trimmed.includes("@")) {
                const [localPart] = trimmed.split("@");
                if (localPart && localPart.length >= 2) {
                    dict.add(localPart);
                }
            }
        }
    }
    return Array.from(dict);
}

/**
 * Evaluates password strength and policy compliance using zxcvbn.
 *
 * Distinguishes:
 * - PASSWORD POLICY: authoritative condition (min 8 characters).
 * - PASSWORD STRENGTH: realistic resistance to guessing (patterns, sequences, dictionaries).
 *
 * @param {string} password - The raw password string.
 * @param {Array<string>} userInputs - Optional user context fields (username, email, names).
 * @returns {object} Full strength and policy analysis.
 */
export function evaluatePasswordStrength(password, userInputs = []) {
    if (!password || typeof password !== "string") {
        return {
            score: 0,
            level: STRENGTH_LEVELS[0],
            percentage: 0,
            hasMinLength: false,
            policyPassed: false,
            warning: "",
            suggestions: [`Must be at least ${MIN_PASSWORD_LENGTH} characters long`],
            crackTimeDisplay: "",
        };
    }

    const hasMinLength = password.length >= MIN_PASSWORD_LENGTH;
    const policyPassed = hasMinLength;

    const userDict = prepareUserDictionary(userInputs);
    const result = zxcvbn(password, userDict);
    const score = Math.max(0, Math.min(4, result.score ?? 0));
    const level = STRENGTH_LEVELS[score];

    let warning = result.feedback?.warning || "";
    let suggestions = Array.isArray(result.feedback?.suggestions)
        ? [...result.feedback.suggestions]
        : [];

    // Policy guidance
    if (!hasMinLength) {
        suggestions.unshift(`Must be at least ${MIN_PASSWORD_LENGTH} characters long`);
    } else if (suggestions.length === 0 && score >= 3) {
        suggestions.push("Meets strong password standards");
    }

    // Generic warning if user-associated data is detected
    const matchedUserDict = result.sequence?.some((s) => s.dictionary_name === "user_inputs");
    if (matchedUserDict && !warning) {
        warning = "Avoid including personal name, username, or email details.";
    }

    return {
        score,
        level,
        percentage: level.percentage,
        hasMinLength,
        policyPassed,
        warning,
        suggestions,
        crackTimeDisplay: result.crack_times_display?.offline_slow_hashing_1e4_per_second || "",
    };
}
