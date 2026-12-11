/**
 * Client-side Single-Type Category Validation & Normalization Utilities
 *
 * Ensures every category represents a single distinct concept
 * (e.g. "Art" and "Science" as separate categories, never "Art & Science").
 */

const ACRONYMS = new Set(["AI", "VR", "AR", "UX", "UI", "IT", "DJ", "DIY", "STEM", "B2B", "NFT", "IoT", "QA", "PR", "HR"]);

/**
 * Formats a single-type category name into clean Title Case while preserving acronyms.
 */
export function formatCategoryName(raw = "") {
    const cleaned = String(raw || "")
        .trim()
        .replace(/\s+/g, " ");
    if (!cleaned) return "";

    return cleaned
        .split(" ")
        .map((word) => {
            const upper = word.toUpperCase();
            if (ACRONYMS.has(upper)) return upper;
            return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
        })
        .join(" ");
}

/**
 * Generates a URL-safe slug for a category name.
 */
export function toCategorySlug(name = "") {
    return String(name || "")
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/(^-|-$)+/g, "");
}

/**
 * Splits a potentially compound input (e.g., "Art & Science", "Food and Drink", "Music, Dance")
 * into distinct single-type category names.
 */
export function splitCompoundCategoryInput(raw = "") {
    if (!raw || typeof raw !== "string") return [];
    const parts = raw
        .split(/\s*(?:&|\+|\/|,|;|\||\band\b|\bor\b|\bvs\.?\b)\s*/i)
        .map((p) => formatCategoryName(p))
        .filter((p) => p.length >= 2);

    return [...new Set(parts)];
}

/**
 * Validates that a category name represents a single type.
 * Rejects compound phrases ("Art & Science", "Food and Drink", "Sports/Fitness", etc.).
 */
export function validateSingleTypeCategoryName(rawName) {
    if (!rawName || typeof rawName !== "string") {
        return {
            isValid: false,
            normalized: "",
            slug: "",
            suggestedParts: [],
            error: "Category name is required.",
        };
    }

    const trimmed = rawName.trim().replace(/\s+/g, " ");
    if (trimmed.length < 2) {
        return {
            isValid: false,
            normalized: "",
            slug: "",
            suggestedParts: [],
            error: "Category name must be at least 2 characters.",
        };
    }

    if (trimmed.length > 40) {
        return {
            isValid: false,
            normalized: "",
            slug: "",
            suggestedParts: [],
            error: "Category name cannot exceed 40 characters.",
        };
    }

    const hasCompoundSeparator = /(?:\s*[&+/,;|]\s*|\s+(?:and|or|vs\.?)\s+)/i.test(trimmed);
    if (hasCompoundSeparator) {
        const suggestedParts = splitCompoundCategoryInput(trimmed);
        const suggestionText =
            suggestedParts.length > 1
                ? `Add ${suggestedParts.map((p) => `"${p}"`).join(" and ")} separately instead of combining them.`
                : `Use a single category name without "&", "/", "+", ",", or "and".`;

        return {
            isValid: false,
            normalized: "",
            slug: "",
            suggestedParts,
            error: `Categories must be a single type. ${suggestionText}`,
        };
    }

    if (!/^[a-zA-Z0-9][a-zA-Z0-9\s_-]*$/.test(trimmed)) {
        return {
            isValid: false,
            normalized: "",
            slug: "",
            suggestedParts: [],
            error: "Category name may only contain letters, numbers, spaces, hyphens, or underscores.",
        };
    }

    const normalized = formatCategoryName(trimmed);
    const slug = toCategorySlug(normalized);

    return {
        isValid: true,
        normalized,
        slug,
        suggestedParts: [normalized],
        error: null,
    };
}
