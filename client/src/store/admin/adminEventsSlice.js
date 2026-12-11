import { createSlice, createAsyncThunk } from "@reduxjs/toolkit";
import axios from "../../api/axios";

export const fetchAllEvents = createAsyncThunk(
    "adminEvents/fetchAll",
    async (params = {}, { rejectWithValue }) => {
        try {
            const { data } = await axios.get("/admin/events", { params });
            return data.data;
        } catch (err) {
            return rejectWithValue(
                err.response?.data?.message || "Failed to fetch admin events"
            );
        }
    }
);

export const approveAdminEvent = createAsyncThunk(
    "adminEvents/approve",
    async (eventId, { rejectWithValue }) => {
        try {
            const { data } = await axios.patch(`/admin/events/${eventId}/approve`);
            return data.data.event;
        } catch (err) {
            return rejectWithValue(
                err.response?.data?.message || "Failed to approve event"
            );
        }
    }
);

export const rejectAdminEvent = createAsyncThunk(
    "adminEvents/reject",
    async ({ eventId, reason }, { rejectWithValue }) => {
        try {
            const { data } = await axios.patch(`/admin/events/${eventId}/reject`, { reason });
            return data.data.event;
        } catch (err) {
            return rejectWithValue(
                err.response?.data?.message || "Failed to reject event"
            );
        }
    }
);

export const bulkModerateEvents = createAsyncThunk(
    "adminEvents/bulkModerate",
    async ({ eventIds, action, reason }, { rejectWithValue }) => {
        try {
            const { data } = await axios.patch("/admin/events/bulk", {
                eventIds,
                action,
                reason,
            });
            return data.data;
        } catch (err) {
            return rejectWithValue(
                err.response?.data?.message || "Failed to apply bulk moderation"
            );
        }
    }
);

const initialState = {
    events: [],
    total: 0,
    pagination: { total: 0, page: 1, pageCount: 1, limit: 10 },
    stats: { total: 0, pending: 0, approved: 0, rejected: 0 },
    categoriesList: [],
    organizersList: [],
    loading: false,
    error: null,
};

const adminEventsSlice = createSlice({
    name: "adminEvents",
    initialState,
    reducers: {},
    extraReducers: (builder) => {
        builder
            .addCase(fetchAllEvents.pending, (state) => {
                state.loading = true;
                state.error = null;
            })
            .addCase(fetchAllEvents.fulfilled, (state, action) => {
                state.loading = false;
                state.events = action.payload.events || [];
                const pagination = action.payload.pagination || {};
                state.pagination = {
                    total: pagination.total ?? action.payload.events?.length ?? 0,
                    page: pagination.page ?? 1,
                    pageCount: pagination.pageCount ?? 1,
                    limit: pagination.limit ?? 10,
                };
                state.total = state.pagination.total;
                if (action.payload.stats) {
                    state.stats = action.payload.stats;
                }
                if (Array.isArray(action.payload.categoriesList)) {
                    state.categoriesList = action.payload.categoriesList;
                }
                if (Array.isArray(action.payload.organizersList)) {
                    state.organizersList = action.payload.organizersList;
                }
            })
            .addCase(fetchAllEvents.rejected, (state, action) => {
                state.loading = false;
                state.error = action.payload;
            })
            .addCase(approveAdminEvent.fulfilled, (state, action) => {
                const updated = action.payload;
                if (updated) {
                    const idx = state.events.findIndex((e) => e._id === updated._id);
                    if (idx !== -1) state.events[idx] = updated;
                }
            })
            .addCase(rejectAdminEvent.fulfilled, (state, action) => {
                const updated = action.payload;
                if (updated) {
                    const idx = state.events.findIndex((e) => e._id === updated._id);
                    if (idx !== -1) state.events[idx] = updated;
                }
            })
            .addCase(bulkModerateEvents.fulfilled, (state, action) => {
                const updatedList = action.payload?.events || [];
                updatedList.forEach((updated) => {
                    const idx = state.events.findIndex((e) => e._id === updated._id);
                    if (idx !== -1) state.events[idx] = updated;
                });
            });
    },
});

export default adminEventsSlice.reducer;
