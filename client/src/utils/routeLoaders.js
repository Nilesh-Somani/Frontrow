import { store } from "../store";
import { registerUnauthorizedHandler } from "../api/axios";
import { clearAuthState } from "../store/auth/authSlice";
import { getAuthToken } from "./storage";
import { extractEventIdFromSegment } from "./routeUtils";
import { getMe } from "../store/user/userSlice";
import {
    fetchFeaturedEvents,
    fetchUpcomingEvents,
    fetchEventById,
    fetchPlatformStats,
} from "../store/events/eventsSlice";
import { fetchBaseEventFilters } from "../store/events/eventFiltersSlice";
import { fetchCategories } from "../store/category/categorySlice";
import { fetchMyBookings } from "../store/booking/bookingSlice";

registerUnauthorizedHandler(() => {
    store.dispatch(clearAuthState());
});

let sessionBootstrapped = false;
let sessionBootstrapPromise = null;

/**
 * Root session loader: runs once when an auth token exists so user claims
 * begin hydrating immediately through React Router data loading.
 */
export async function sessionLoader() {
    const token = getAuthToken();
    if (!token) {
        sessionBootstrapped = false;
        sessionBootstrapPromise = null;
        return { authenticated: false };
    }

    if (!sessionBootstrapped) {
        if (!sessionBootstrapPromise) {
            sessionBootstrapPromise = store
                .dispatch(getMe())
                .catch(() => {
                    // Leave component/slice error handling intact
                })
                .finally(() => {
                    sessionBootstrapped = true;
                    sessionBootstrapPromise = null;
                });
        }
        await sessionBootstrapPromise;
    }

    return { authenticated: true };
}

/**
 * Preloads featured events, upcoming events, and categories for the Home route.
 */
export async function homeLoader() {
    const state = store.getState();
    const tasks = [];

    if (!state.events?.featuredEvents?.length) {
        tasks.push(store.dispatch(fetchFeaturedEvents()));
    }
    if (!state.events?.upcomingEvents?.length) {
        tasks.push(store.dispatch(fetchUpcomingEvents({ limit: 8 })));
    }
    if (!state.events?.platformStats) {
        tasks.push(store.dispatch(fetchPlatformStats()));
    }
    const catList = state.categories?.categories || state.categories?.items || [];
    if (!catList.length) {
        tasks.push(store.dispatch(fetchCategories()));
    }

    if (tasks.length > 0) {
        await Promise.allSettled(tasks);
    }

    return { preloaded: true };
}

/**
 * Preloads baseline event taxonomy filters before rendering `/events` listings.
 */
export async function eventsLoader() {
    const state = store.getState();
    const baseFilters = state.eventFilters?.base || state.eventFilters?.categories;
    if (!baseFilters || (Array.isArray(baseFilters) && baseFilters.length === 0)) {
        await Promise.allSettled([store.dispatch(fetchBaseEventFilters())]);
    }
    return { preloaded: true };
}

/**
 * Preloads the target event before rendering `/events/:eventId` or `/events/detail/:eventId`.
 * Supports canonical `<slug>--<id>`, raw Mongo ObjectId, and legacy slugs.
 */
export async function eventDetailLoader({ params }) {
    const rawSegment = params?.eventId || "";
    const canonicalId = extractEventIdFromSegment(rawSegment);
    const currentEvent = store.getState().events?.selectedEvent;

    const alreadyLoaded =
        currentEvent &&
        (currentEvent._id === canonicalId ||
            currentEvent.slug === rawSegment ||
            `${currentEvent.slug}--${currentEvent._id}` === rawSegment);

    if (rawSegment && !alreadyLoaded) {
        await Promise.allSettled([store.dispatch(fetchEventById(rawSegment))]);
    }

    return { eventId: canonicalId || rawSegment };
}

/**
 * Preloads category taxonomy items for `/categories`.
 */
export async function categoriesLoader() {
    const state = store.getState();
    const catList = state.categories?.categories || state.categories?.items || [];
    if (!catList.length) {
        await Promise.allSettled([store.dispatch(fetchCategories())]);
    }
    return { preloaded: true };
}

/**
 * Preloads target event metadata before rendering `/booking/:id`.
 */
export async function bookingLoader({ params }) {
    const rawId = params?.id || "";
    const canonicalId = extractEventIdFromSegment(rawId);
    const currentEvent = store.getState().events?.selectedEvent;

    if (rawId && (!currentEvent || currentEvent._id !== canonicalId)) {
        await Promise.allSettled([store.dispatch(fetchEventById(rawId))]);
    }

    return { eventId: canonicalId || rawId };
}

/**
 * Preloads bookings list when entering `/mybookings` or `/my-bookings`.
 */
export async function myBookingsLoader() {
    if (!getAuthToken()) {
        return { authenticated: false };
    }
    const bookings = store.getState().booking?.bookings || [];
    if (!bookings.length) {
        await Promise.allSettled([store.dispatch(fetchMyBookings())]);
    }
    return { authenticated: true };
}
