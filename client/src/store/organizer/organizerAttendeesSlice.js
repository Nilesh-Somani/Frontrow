import { createSlice, createAsyncThunk } from "@reduxjs/toolkit";
import axios from "../../api/axios";

export const fetchOrganizerAttendees = createAsyncThunk(
    "organizerAttendees/fetchAll",
    async (params = {}, { rejectWithValue }) => {
        try {
            const { data } = await axios.get("/bookings/organizer", { params });
            return data.data;
        } catch (err) {
            return rejectWithValue(
                err.response?.data?.message || "Failed to fetch organizer attendees"
            );
        }
    }
);

export const bulkUpdateOrganizerBookings = createAsyncThunk(
    "organizerAttendees/bulkUpdate",
    async ({ bookingIds, action }, { rejectWithValue }) => {
        try {
            const { data } = await axios.patch("/bookings/organizer/bulk", {
                bookingIds,
                action,
            });
            return data.data;
        } catch (err) {
            return rejectWithValue(
                err.response?.data?.message || "Failed to update selected bookings"
            );
        }
    }
);

export const messageOrganizerAttendees = createAsyncThunk(
    "organizerAttendees/sendMessage",
    async (payload, { rejectWithValue }) => {
        try {
            const { data } = await axios.post("/bookings/organizer/message", payload);
            return data;
        } catch (err) {
            return rejectWithValue(
                err.response?.data?.message || "Failed to send message to attendees"
            );
        }
    }
);

const initialState = {
    attendees: [],
    pagination: { total: 0, page: 1, pageCount: 1, limit: 10 },
    stats: { total: 0, confirmed: 0, pending: 0, cancelled: 0 },
    eventsList: [],
    loading: false,
    error: null,
};

const organizerAttendeesSlice = createSlice({
    name: "organizerAttendees",
    initialState,
    reducers: {},
    extraReducers: (builder) => {
        builder
            .addCase(fetchOrganizerAttendees.pending, (state) => {
                state.loading = true;
                state.error = null;
            })
            .addCase(fetchOrganizerAttendees.fulfilled, (state, action) => {
                state.loading = false;
                state.attendees = action.payload.bookings || [];
                const pagination = action.payload.pagination || {};
                state.pagination = {
                    total: pagination.total ?? action.payload.bookings?.length ?? 0,
                    page: pagination.page ?? 1,
                    pageCount: pagination.pageCount ?? 1,
                    limit: pagination.limit ?? 10,
                };
                if (action.payload.stats) {
                    state.stats = action.payload.stats;
                }
                if (Array.isArray(action.payload.eventsList)) {
                    state.eventsList = action.payload.eventsList;
                }
            })
            .addCase(fetchOrganizerAttendees.rejected, (state, action) => {
                state.loading = false;
                state.error = action.payload;
            })
            .addCase(bulkUpdateOrganizerBookings.fulfilled, (state, action) => {
                const updatedList = action.payload?.bookings || [];
                updatedList.forEach((updated) => {
                    const idx = state.attendees.findIndex((b) => b._id === updated._id);
                    if (idx !== -1) {
                        state.attendees[idx] = {
                            ...state.attendees[idx],
                            status: updated.status,
                            checkIn: updated.checkIn,
                        };
                    }
                });
            });
    },
});

export default organizerAttendeesSlice.reducer;
