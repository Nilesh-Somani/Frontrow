import { createSlice, createAsyncThunk } from "@reduxjs/toolkit";
import axios from "../../api/axios";

/**
 * Fetch my venues
 */
export const fetchMyVenues = createAsyncThunk(
    "venues/fetchMyVenues",
    async (_, { rejectWithValue }) => {
        try {
            const { data } = await axios.get("/venues/mine");
            return data.data;
        } catch (err) {
            return rejectWithValue(err.response?.data || err.message);
        }
    }
);

/**
 * Create venue
 */
export const createVenue = createAsyncThunk(
    "venues/createVenue",
    async (payload, { rejectWithValue }) => {
        try {
            const { data } = await axios.post("/venues", payload);
            return data.data;
        } catch (err) {
            return rejectWithValue(err.response?.data || err.message);
        }
    }
);

/**
 * Update venue
 */
export const updateVenue = createAsyncThunk(
    "venues/updateVenue",
    async ({ id, payload }, { rejectWithValue }) => {
        try {
            const { data } = await axios.put(`/venues/${id}`, payload);
            return data.data;
        } catch (err) {
            return rejectWithValue(err.response?.data?.message || err.message);
        }
    }
);

/**
 * Archive / remove venue
 */
export const deleteVenue = createAsyncThunk(
    "venues/deleteVenue",
    async (id, { rejectWithValue }) => {
        try {
            await axios.delete(`/venues/${id}`);
            return id;
        } catch (err) {
            return rejectWithValue(err.response?.data?.message || err.message);
        }
    }
);

const venueSlice = createSlice({
    name: "venues",
    initialState: {
        venues: [],
        loading: false,
        error: null,
    },
    reducers: {},
    extraReducers: (builder) => {
        builder
            .addCase(fetchMyVenues.pending, (state) => {
                state.loading = true;
            })
            .addCase(fetchMyVenues.fulfilled, (state, action) => {
                state.loading = false;
                state.venues = Array.isArray(action.payload) ? action.payload : [];
            })
            .addCase(fetchMyVenues.rejected, (state, action) => {
                state.loading = false;
                state.venues = [];
                state.error = action.payload;
            })
            .addCase(createVenue.fulfilled, (state, action) => {
                const v = action.payload?.venue;
                if (v && !state.venues.find((x) => x._id === v._id)) {
                    state.venues.unshift(v);
                }
            })
            .addCase(updateVenue.fulfilled, (state, action) => {
                const updated = action.payload;
                if (!updated?._id) return;
                const idx = state.venues.findIndex((x) => x._id === updated._id);
                if (idx !== -1) {
                    state.venues[idx] = updated;
                }
            })
            .addCase(deleteVenue.fulfilled, (state, action) => {
                state.venues = state.venues.filter((x) => x._id !== action.payload);
            });
    },
});

export default venueSlice.reducer;
