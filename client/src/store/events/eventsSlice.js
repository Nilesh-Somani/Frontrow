import { createSlice, createAsyncThunk } from "@reduxjs/toolkit";
import axios from "../../api/axios";

/**
 * =========================================================
 * ASYNC THUNKS
 * =========================================================
 */

import { buildEventUrl } from "../../utils/routeUtils";

/**
 * Fetch approved public events (Events.jsx) using clean semantic API path
 */
export const fetchEvents = createAsyncThunk(
    "events/fetchEvents",
    async (params = {}, { rejectWithValue }) => {
        try {
            const path = buildEventUrl(params, "/events/filter");
            const finalUrl = path === "/events/filter" ? "/events" : path;
            const { data } = await axios.get(finalUrl);
            return data.data;
        } catch (error) {
            return rejectWithValue(
                error.response?.data?.message || "Failed to fetch events"
            );
        }
    }
);

/**
 * Fetch top 3 featured events by DB engagement (Home.jsx)
 */
export const fetchFeaturedEvents = createAsyncThunk(
    "events/fetchFeaturedEvents",
    async (_, { rejectWithValue }) => {
        try {
            const { data } = await axios.get("/events/featured");
            return data.data?.events || [];
        } catch (error) {
            return rejectWithValue(
                error.response?.data?.message || "Failed to fetch featured events"
            );
        }
    }
);

/**
 * Fetch upcoming events with category discovery (Home.jsx)
 */
export const fetchUpcomingEvents = createAsyncThunk(
    "events/fetchUpcomingEvents",
    async (params = {}, { rejectWithValue }) => {
        try {
            const { data } = await axios.get("/events/upcoming", { params });
            return data.data?.events || [];
        } catch (error) {
            return rejectWithValue(
                error.response?.data?.message || "Failed to fetch upcoming events"
            );
        }
    }
);

/**
 * Fetch single event details (EventDetails.jsx)
 */
export const fetchEventById = createAsyncThunk(
    "events/fetchEventById",
    async (eventId, { rejectWithValue }) => {
        try {
            const { data } = await axios.get(`/events/${eventId}`);
            return data.data?.event || data.data;
        } catch (error) {
            return rejectWithValue(
                error.response?.data?.message || "Failed to fetch event details"
            );
        }
    }
);

/**
 * Fetch organizer's own events (Dashboard)
 */
export const fetchMyEvents = createAsyncThunk(
    "events/fetchMyEvents",
    async (_, { rejectWithValue }) => {
        try {
            const { data } = await axios.get("/events/my/events");
            return data.data;
        } catch (error) {
            return rejectWithValue(
                error.response?.data?.message || "Failed to fetch organizer events"
            );
        }
    }
);

/**
 * Create new event (CreateEvent.jsx)
 */
export const createEvent = createAsyncThunk(
    "events/createEvent",
    async (eventData, { rejectWithValue }) => {
        try {
            const { data } = await axios.post("/events", eventData);
            return data.data?.event || data.data;
        } catch (error) {
            return rejectWithValue(
                error.response?.data?.message || "Failed to create event"
            );
        }
    }
);

/**
 * Update event (Organizer edit)
 */
export const updateEvent = createAsyncThunk(
    "events/updateEvent",
    async ({ eventId, updates }, { rejectWithValue }) => {
        try {
            const { data } = await axios.put(`/events/${eventId}`, updates);
            return data.data?.event || data.data;
        } catch (error) {
            return rejectWithValue(
                error.response?.data?.message || "Failed to update event"
            );
        }
    }
);

/**
 * Delete event (soft delete)
 */
export const deleteEvent = createAsyncThunk(
    "events/deleteEvent",
    async (eventId, { rejectWithValue }) => {
        try {
            await axios.delete(`/events/${eventId}`);
            return eventId;
        } catch (error) {
            return rejectWithValue(
                error.response?.data?.message || "Failed to delete event"
            );
        }
    }
);

/**
 * Fetch real-time public platform statistics for Home page
 */
export const fetchPlatformStats = createAsyncThunk(
    "events/fetchPlatformStats",
    async (_, { rejectWithValue }) => {
        try {
            const { data } = await axios.get("/events/stats");
            return data.data?.stats || null;
        } catch (error) {
            return rejectWithValue(
                error.response?.data?.message || "Failed to fetch platform stats"
            );
        }
    }
);

/**
 * Submit a verified attendee review (with optional uploaded images)
 */
export const submitEventReview = createAsyncThunk(
    "events/submitReview",
    async ({ eventId, rating, comment, images = [] }, { rejectWithValue }) => {
        try {
            const { data } = await axios.post(`/events/${eventId}/reviews`, {
                rating,
                comment,
                images,
            });
            return data.data;
        } catch (error) {
            return rejectWithValue(
                error.response?.data?.message || "Failed to submit review"
            );
        }
    }
);

/**
 * Admin moderation: takedown or restore an event review
 */
export const moderateEventReview = createAsyncThunk(
    "events/moderateReview",
    async ({ eventId, reviewId, action = "takedown", reason = "" }, { rejectWithValue }) => {
        try {
            const { data } = await axios.patch(
                `/events/${eventId}/reviews/${reviewId}/takedown`,
                { action, reason }
            );
            return data.data;
        } catch (error) {
            return rejectWithValue(
                error.response?.data?.message || "Failed to moderate review"
            );
        }
    }
);

/**
 * Invite guests / share private event via email
 */
export const inviteEventGuests = createAsyncThunk(
    "events/inviteGuests",
    async ({ eventId, emails, message = "" }, { rejectWithValue }) => {
        try {
            const { data } = await axios.post(`/events/${eventId}/invite`, {
                emails,
                message,
            });
            return data.data;
        } catch (error) {
            return rejectWithValue(
                error.response?.data?.message || "Failed to send invitations"
            );
        }
    }
);

/**
 * Create next recurring edition for an existing event (1st -> 2nd -> Nth edition)
 */
export const createEventEdition = createAsyncThunk(
    "events/createEdition",
    async ({ eventId, payload = {} }, { rejectWithValue }) => {
        try {
            const { data } = await axios.post(`/events/${eventId}/editions`, payload);
            return data.data?.event || data.data;
        } catch (error) {
            return rejectWithValue(
                error.response?.data?.message || "Failed to create event edition"
            );
        }
    }
);

/**
 * =========================================================
 * SLICE
 * =========================================================
 */

const initialState = {
    events: [],          // Public & organizer lists
    featuredEvents: [],  // Top 3 by engagement (Home.jsx)
    upcomingEvents: [],  // Upcoming events (Home.jsx)
    myEvents: [],        // Organizer dashboard
    selectedEvent: null, // EventDetails.jsx
    platformStats: null, // Real-time Home stats

    loading: false,
    error: null,

    total: 0,            // For pagination / analytics
};

const eventsSlice = createSlice({
    name: "events",
    initialState,
    reducers: {
        clearSelectedEvent(state) {
            state.selectedEvent = null;
        },
        clearEventsError(state) {
            state.error = null;
        },
    },
    extraReducers: (builder) => {
        builder

            /* ================= FETCH FEATURED EVENTS ================= */
            .addCase(fetchFeaturedEvents.fulfilled, (state, action) => {
                state.featuredEvents = action.payload;
            })

            /* ================= FETCH UPCOMING EVENTS ================= */
            .addCase(fetchUpcomingEvents.fulfilled, (state, action) => {
                state.upcomingEvents = action.payload;
            })

            /* ================= FETCH EVENTS ================= */
            .addCase(fetchEvents.pending, (state) => {
                state.loading = true;
                state.error = null;
            })
            .addCase(fetchEvents.fulfilled, (state, action) => {
                state.loading = false;

                const payload = action.payload || {};
                state.events = payload.events || [];
                state.total = payload.pagination?.total ?? 0;
            })
            .addCase(fetchEvents.rejected, (state, action) => {
                state.loading = false;
                state.error = action.payload;
            })

            /* ================= FETCH EVENT DETAILS ================= */
            .addCase(fetchEventById.pending, (state) => {
                state.loading = true;
                state.error = null;
            })
            .addCase(fetchEventById.fulfilled, (state, action) => {
                state.loading = false;
                state.selectedEvent = action.payload;
            })
            .addCase(fetchEventById.rejected, (state, action) => {
                state.loading = false;
                state.error = action.payload;
            })

            /* ================= FETCH MY EVENTS ================= */
            .addCase(fetchMyEvents.pending, (state) => {
                state.loading = true;
                state.error = null;
            })
            .addCase(fetchMyEvents.fulfilled, (state, action) => {
                state.loading = false;
                state.myEvents = action.payload.events || [];
                state.total = action.payload.pagination?.total ?? 0;
            })
            .addCase(fetchMyEvents.rejected, (state, action) => {
                state.loading = false;
                state.error = action.payload;
            })

            /* ================= CREATE EVENT ================= */
            .addCase(createEvent.pending, (state) => {
                state.loading = true;
                state.error = null;
            })
            .addCase(createEvent.fulfilled, (state, action) => {
                state.loading = false;
                const event = action.payload.event || action.payload;
                if (event) state.myEvents.unshift(event);
            })
            .addCase(createEvent.rejected, (state, action) => {
                state.loading = false;
                state.error = action.payload;
            })

            /* ================= UPDATE EVENT ================= */
            .addCase(updateEvent.fulfilled, (state, action) => {
                const updated = action.payload.event || action.payload;
                if (updated) {
                    state.events = state.events.map((e) =>
                        e._id === updated._id ? updated : e
                    );

                    state.myEvents = state.myEvents.map((e) =>
                        e._id === updated._id ? updated : e
                    );

                    if (state.selectedEvent?._id === updated._id) {
                        state.selectedEvent = updated;
                    }
                }
            })

            /* ================= DELETE EVENT ================= */
            .addCase(deleteEvent.fulfilled, (state, action) => {
                const id = action.payload;
                state.events = state.events.filter((e) => e._id !== id);
                state.myEvents = state.myEvents.filter((e) => e._id !== id);
            })

            /* ================= PLATFORM STATS ================= */
            .addCase(fetchPlatformStats.fulfilled, (state, action) => {
                if (action.payload) {
                    state.platformStats = action.payload;
                }
            })

            /* ================= SUBMIT & MODERATE REVIEWS ================= */
            .addCase(submitEventReview.fulfilled, (state, action) => {
                if (state.selectedEvent && action.payload) {
                    state.selectedEvent.reviews = action.payload.reviews || state.selectedEvent.reviews;
                    state.selectedEvent.rating = action.payload.rating ?? state.selectedEvent.rating;
                }
            })
            .addCase(moderateEventReview.fulfilled, (state, action) => {
                if (state.selectedEvent && action.payload) {
                    state.selectedEvent.reviews = action.payload.reviews || state.selectedEvent.reviews;
                    state.selectedEvent.rating = action.payload.rating ?? state.selectedEvent.rating;
                }
            })

            /* ================= EMAIL INVITATIONS ================= */
            .addCase(inviteEventGuests.fulfilled, (state, action) => {
                if (state.selectedEvent && action.payload?.invitations) {
                    state.selectedEvent.invitations = action.payload.invitations;
                }
            });
    },
});

export const {
    clearSelectedEvent,
    clearEventsError,
} = eventsSlice.actions;

export default eventsSlice.reducer;
