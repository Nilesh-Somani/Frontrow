import { createSlice, createAsyncThunk } from "@reduxjs/toolkit";
import axios from "../../api/axios";

export const fetchAllAttendees = createAsyncThunk(
    "adminAttendees/fetchAll",
    async (params = {}, { rejectWithValue }) => {
        try {
            const { data } = await axios.get("/admin/attendees", { params });
            return data.data;
        } catch (err) {
            return rejectWithValue(
                err.response?.data?.message || "Failed to fetch attendees"
            );
        }
    }
);

const initialState = {
    attendees: [],
    stats: {
        total: 0,
        confirmed: 0,
        pending: 0,
        cancelled: 0,
    },
    loading: false,
    error: null,
};

const adminAttendeesSlice = createSlice({
    name: "adminAttendees",
    initialState,
    reducers: {},
    extraReducers: (builder) => {
        builder
            .addCase(fetchAllAttendees.pending, (state) => {
                state.loading = true;
                state.error = null;
            })
            .addCase(fetchAllAttendees.fulfilled, (state, action) => {
                state.loading = false;
                state.attendees = action.payload?.attendees || [];
                if (action.payload?.stats) {
                    state.stats = {
                        total: Number(action.payload.stats.total ?? 0),
                        confirmed: Number(action.payload.stats.confirmed ?? 0),
                        pending: Number(action.payload.stats.pending ?? 0),
                        cancelled: Number(action.payload.stats.cancelled ?? 0),
                    };
                }
            })
            .addCase(fetchAllAttendees.rejected, (state, action) => {
                state.loading = false;
                state.error = action.payload;
            });
    },
});

export default adminAttendeesSlice.reducer;
