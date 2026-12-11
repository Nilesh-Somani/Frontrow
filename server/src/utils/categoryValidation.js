/**
 * Category Single-Type Validation, Normalization & Curated Seed Definitions
 *
 * Enforces the project rule that every category must represent a single concept
 * (e.g. "Art" and "Science" as separate categories, never "Art & Science").
 */

const ACRONYMS = new Set(["AI", "VR", "AR", "UX", "UI", "IT", "DJ", "DIY", "STEM", "B2B", "NFT", "IoT", "QA", "PR", "HR"]);

/**
 * Formats a single-type category name into clean Title Case while preserving known acronyms.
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
 * Splits a potentially compound category input (e.g., "Art & Science", "Food and Drink", "Music, Dance")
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
 * Validates that a category name is a valid single-type category.
 * Rejects compound names like "Art & Science", "Food & Drink", "Sports and Fitness", etc.
 */
export function validateSingleTypeCategoryName(rawName) {
    if (!rawName || typeof rawName !== "string") {
        return {
            isValid: false,
            normalized: "",
            slug: "",
            suggestedParts: [],
            error: "Category name is required",
        };
    }

    const trimmed = rawName.trim().replace(/\s+/g, " ");
    if (trimmed.length < 2) {
        return {
            isValid: false,
            normalized: "",
            slug: "",
            suggestedParts: [],
            error: "Category name must be at least 2 characters",
        };
    }

    if (trimmed.length > 40) {
        return {
            isValid: false,
            normalized: "",
            slug: "",
            suggestedParts: [],
            error: "Category name cannot exceed 40 characters",
        };
    }

    // Check for compound separators: &, +, /, ,, ;, |, or standalone "and" / "or" / "vs"
    const hasCompoundSeparator = /(?:\s*[&+/,;|]\s*|\s+(?:and|or|vs\.?)\s+)/i.test(trimmed);
    if (hasCompoundSeparator) {
        const suggestedParts = splitCompoundCategoryInput(trimmed);
        const suggestionText =
            suggestedParts.length > 1
                ? `Please add ${suggestedParts.map((p) => `"${p}"`).join(" and ")} as separate categories instead of "${trimmed}".`
                : `Category must be a single type without "&", "/", "+", ",", or "and".`;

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
            error: "Category name may only contain letters, numbers, spaces, and hyphens",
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

/**
 * Comprehensive single-type category seed dataset for Frontrow.
 */
export const CURATED_SINGLE_TYPE_CATEGORIES = [
    {
        name: "Music",
        slug: "music",
        description: "Live concerts, acoustic sessions, symphony performances, and DJ nights",
        tags: ["live", "concert", "acoustic", "band", "dj", "symphony"],
        priority: 100,
    },
    {
        name: "Technology",
        slug: "technology",
        description: "Developer conferences, AI summits, hackathons, and tech launches",
        tags: ["ai", "software", "cloud", "hackathon", "web", "cybersecurity"],
        priority: 98,
    },
    {
        name: "Art",
        slug: "art",
        description: "Fine art exhibitions, gallery openings, sculpture showcases, and painting studios",
        tags: ["exhibition", "gallery", "painting", "sculpture", "illustration"],
        priority: 96,
    },
    {
        name: "Science",
        slug: "science",
        description: "Research symposiums, laboratory demonstrations, physics talks, and discovery fairs",
        tags: ["research", "physics", "biology", "chemistry", "discovery", "stem"],
        priority: 95,
    },
    {
        name: "Sports",
        slug: "sports",
        description: "Championship matches, tournaments, athletics, and spectator sporting events",
        tags: ["tournament", "match", "league", "athletics", "stadium"],
        priority: 94,
    },
    {
        name: "Business",
        slug: "business",
        description: "Leadership summits, entrepreneurship forums, and executive strategy panels",
        tags: ["leadership", "enterprise", "strategy", "b2b", "management"],
        priority: 92,
    },
    {
        name: "Food",
        slug: "food",
        description: "Culinary festivals, chef tastings, street food markets, and cooking masterclasses",
        tags: ["culinary", "tasting", "chef", "gastronomy", "cooking"],
        priority: 90,
    },
    {
        name: "Education",
        slug: "education",
        description: "Academic lectures, skill bootcamps, certification workshops, and student forums",
        tags: ["workshop", "bootcamp", "lecture", "training", "learning"],
        priority: 88,
    },
    {
        name: "Fitness",
        slug: "fitness",
        description: "Marathons, HIIT sessions, strength training camps, and group workouts",
        tags: ["marathon", "workout", "training", "running", "gym"],
        priority: 86,
    },
    {
        name: "Health",
        slug: "health",
        description: "Medical conferences, healthcare innovation talks, and nutrition seminars",
        tags: ["healthcare", "nutrition", "medical", "prevention", "clinic"],
        priority: 84,
    },
    {
        name: "Wellness",
        slug: "wellness",
        description: "Mindfulness retreats, yoga sessions, sound healing, and holistic balance",
        tags: ["yoga", "meditation", "mindfulness", "retreat", "holistic"],
        priority: 82,
    },
    {
        name: "Culture",
        slug: "culture",
        description: "Heritage celebrations, traditional festivals, museum nights, and cultural exchange",
        tags: ["heritage", "tradition", "festival", "museum", "history"],
        priority: 80,
    },
    {
        name: "Drink",
        slug: "drink",
        description: "Specialty coffee cuppings, tea ceremonies, craft beverage tastings, and mixology",
        tags: ["coffee", "tea", "beverage", "tasting", "mixology"],
        priority: 78,
    },
    {
        name: "Comedy",
        slug: "comedy",
        description: "Stand-up comedy specials, improv nights, open mics, and satire shows",
        tags: ["standup", "improv", "open-mic", "humor", "laughs"],
        priority: 76,
    },
    {
        name: "Gaming",
        slug: "gaming",
        description: "Esports tournaments, indie game expos, LAN parties, and tabletop conventions",
        tags: ["esports", "gaming", "tournament", "tabletop", "lan"],
        priority: 75,
    },
    {
        name: "Travel",
        slug: "travel",
        description: "Destination expos, travel storytelling, backpacking meetups, and expeditions",
        tags: ["expedition", "tourism", "backpacking", "destinations"],
        priority: 74,
    },
    {
        name: "Outdoor",
        slug: "outdoor",
        description: "Guided hikes, camping trips, nature walks, and adventure trails",
        tags: ["hiking", "camping", "nature", "adventure", "trails"],
        priority: 72,
    },
    {
        name: "Community",
        slug: "community",
        description: "Neighborhood gatherings, civic town halls, social mixers, and local meetups",
        tags: ["meetup", "local", "civic", "social", "neighborhood"],
        priority: 70,
    },
    {
        name: "Photography",
        slug: "photography",
        description: "Photo walks, portrait lighting workshops, and visual storytelling exhibits",
        tags: ["camera", "photowalk", "portrait", "visual", "lens"],
        priority: 68,
    },
    {
        name: "Film",
        slug: "film",
        description: "Independent film screenings, director Q&As, documentary premieres, and cinema festivals",
        tags: ["cinema", "screening", "premiere", "documentary", "indie"],
        priority: 66,
    },
    {
        name: "Theater",
        slug: "theater",
        description: "Stage plays, dramatic performances, Broadway-style musicals, and acting workshops",
        tags: ["stage", "drama", "play", "musical", "acting"],
        priority: 64,
    },
    {
        name: "Dance",
        slug: "dance",
        description: "Choreography showcases, salsa nights, classical recitals, and street dance battles",
        tags: ["choreography", "recital", "salsa", "ballet", "hiphop"],
        priority: 62,
    },
    {
        name: "Fashion",
        slug: "fashion",
        description: "Runway shows, sustainable apparel pop-ups, styling sessions, and textile design",
        tags: ["runway", "style", "apparel", "textile", "designer"],
        priority: 60,
    },
    {
        name: "Literature",
        slug: "literature",
        description: "Author book signings, poetry slams, book clubs, and creative writing circles",
        tags: ["books", "author", "poetry", "reading", "writing"],
        priority: 58,
    },
    {
        name: "Networking",
        slug: "networking",
        description: "Founder mixers, career fairs, industry speed-networking, and professional panels",
        tags: ["career", "founders", "mixer", "connections", "industry"],
        priority: 56,
    },
    {
        name: "Charity",
        slug: "charity",
        description: "Benefit galas, fundraising runs, volunteer drives, and social impact campaigns",
        tags: ["fundraiser", "volunteer", "nonprofit", "impact", "gala"],
        priority: 54,
    },
    {
        name: "Design",
        slug: "design",
        description: "UI/UX critiques, industrial design talks, typography workshops, and creative jams",
        tags: ["ux", "ui", "product-design", "typography", "creative"],
        priority: 52,
    },
    {
        name: "Finance",
        slug: "finance",
        description: "Personal finance seminars, fintech summits, investment panels, and market analysis",
        tags: ["investing", "fintech", "markets", "wealth", "economics"],
        priority: 50,
    },
    {
        name: "Robotics",
        slug: "robotics",
        description: "Autonomous systems demos, drone racing, hardware builds, and mechatronics expos",
        tags: ["robotics", "hardware", "drones", "iot", "automation"],
        priority: 48,
    },
    {
        name: "Astronomy",
        slug: "astronomy",
        description: "Telescope stargazing nights, planetarium shows, and space exploration talks",
        tags: ["space", "stargazing", "telescope", "planetarium", "cosmos"],
        priority: 46,
    },
];
