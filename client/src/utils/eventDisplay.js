import { getCanonicalEventDate } from "./timezone.js";

const FALLBACK_EVENT_IMAGE =
    "https://images.unsplash.com/photo-1507874457470-272b3c8d8ee2";

/**
 * Formats an event's display location across physical, online, and hybrid modes.
 */
export function getEventLocationDisplay(event) {
    if (!event) return "Venue TBA";

    const mode = event.location?.mode || (event.location?.online?.platform && !event.location?.physical ? "online" : "physical");
    const venueSnapshot = event.location?.physical?.venueSnapshot || {};
    const venueName = venueSnapshot.name?.trim() || event.venue?.name?.trim() || "";
    const venueCity = venueSnapshot.city?.trim() || event.venue?.city?.trim() || "";
    const fallbackName = event.locationName?.trim() || "";

    const cityOrVenue = venueCity || venueName || fallbackName || "Venue TBA";
    const fullPhysical =
        venueName && venueCity && venueName.toLowerCase() !== venueCity.toLowerCase()
            ? `${venueName}, ${venueCity}`
            : cityOrVenue;

    const platform = event.location?.online?.platform?.trim() || "";

    if (mode === "online") {
        return platform ? `Online • ${platform}` : "Online Event";
    }

    if (mode === "hybrid") {
        const onlinePart = platform ? `Online (${platform})` : "Online";
        return `${cityOrVenue} + ${onlinePart}`;
    }

    return fullPhysical;
}

/**
 * Resolves the organizer display name, falling back to organizerSnapshot.name when organizer is null.
 */
export function getEventOrganizerName(event) {
    if (!event) return "";
    const first = event.organizer?.profile?.firstName?.trim() || "";
    const last = event.organizer?.profile?.lastName?.trim() || "";
    const fullName = [first, last].filter(Boolean).join(" ");
    if (fullName) return fullName;

    return (
        event.organizer?.name?.trim() ||
        event.organizerSnapshot?.name?.trim() ||
        ""
    );
}

/**
 * Computes verified attendee rating and active review count.
 */
export function getEventRatingMeta(event) {
    if (!event) {
        return { rating: 0, formattedRating: "New", reviewCount: 0, hasReviews: false };
    }

    const activeReviews = Array.isArray(event.reviews)
        ? event.reviews.filter((r) => !r?.isTakenDown)
        : [];
    const reviewCount =
        typeof event.reviewsCount === "number"
            ? event.reviewsCount
            : activeReviews.length;

    const rawRating = Number(event.rating || 0);
    const hasRating = rawRating > 0;
    const formattedRating = hasRating ? Number(rawRating.toFixed(1)).toString() : "New";

    return {
        rating: hasRating ? rawRating : 0,
        formattedRating,
        reviewCount,
        hasReviews: hasRating && reviewCount > 0,
    };
}

/**
 * Determines whether an event has already ended relative to `now`.
 */
export function isEventPast(event, now = new Date()) {
    if (!event) return false;
    const nowMs = now instanceof Date ? now.getTime() : new Date(now).getTime();

    const endRef = event.endsAt || event.endDate;
    if (endRef) {
        const endDate = new Date(endRef);
        if (!Number.isNaN(endDate.getTime())) {
            return endDate.getTime() < nowMs;
        }
    }

    const startRef = getCanonicalEventDate(event) || (event.date ? new Date(event.date) : null);
    if (startRef && !Number.isNaN(startRef.getTime())) {
        const durationHours = Number(event.durationHours);
        const durationMs = durationHours > 0 ? durationHours * 3600 * 1000 : 0;
        return startRef.getTime() + durationMs < nowMs;
    }

    return false;
}

/**
 * Resolves the best available card/cover image URL for an event.
 */
export function getEventCoverImage(event, preferCover = false) {
    if (!event) return FALLBACK_EVENT_IMAGE;
    if (preferCover) {
        return (
            event.images?.cover?.url ||
            event.images?.card?.url ||
            event.media?.coverImage ||
            FALLBACK_EVENT_IMAGE
        );
    }
    return (
        event.images?.card?.url ||
        event.images?.cover?.url ||
        event.media?.coverImage ||
        FALLBACK_EVENT_IMAGE
    );
}
