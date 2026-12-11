import { createSlice, createAsyncThunk } from "@reduxjs/toolkit";
import axios from "../../api/axios";

/**
 * ===============================
 * BASE FILTERS
 * Loads ALL categories & locations
 * ===============================
 */
export const fetchBaseEventFilters = createAsyncThunk(
    "eventFilters/fetchBase",
    async (_, { rejectWithValue }) => {
        try {
            const { data } = await axios.get("/events/filters/base");
            return data;
        } catch (err) {
            return rejectWithValue(
                err.response?.data?.message || "Failed to load event filters"
            );
        }
    }
);

/**
 * =====================================
 * DEPENDENT FILTERS
 * Updates dependent filter options
 * =====================================
 */
export const fetchDependentEventFilters = createAsyncThunk(
    "eventFilters/fetchDependent",
    async (params, { rejectWithValue }) => {
        try {
            const { data } = await axios.get("/events/filters/dependent", {
                params,
            });
            return data;
        } catch (err) {
            return rejectWithValue(
                err.response?.data?.message || "Failed to load dependent event filters"
            );
        }
    }
);

const eventFiltersSlice = createSlice({
    name: "eventFilters",
    initialState: {
        categories: [],
        locations: [],
        tags: [],
        loading: false,
        error: null,
    },
    reducers: {
        resetFilters(state) {
            state.categories = [];
            state.locations = [];
            state.tags = [];
            state.error = null;
        },
    },
    extraReducers: (builder) => {
        builder

            /* ---------- BASE FILTERS ---------- */
            .addCase(fetchBaseEventFilters.pending, (state) => {
                state.loading = true;
                state.error = null;
            })
            .addCase(fetchBaseEventFilters.fulfilled, (state, action) => {
                state.loading = false;
                const payload = action.payload?.data || action.payload || {};
                state.categories = Array.isArray(payload.categories) ? payload.categories : [];
                state.locations = Array.isArray(payload.locations) ? payload.locations : [];
                state.tags = Array.isArray(payload.tags) ? payload.tags : [];
            })
            .addCase(fetchBaseEventFilters.rejected, (state, action) => {
                state.loading = false;
                state.error = action.payload || action.error?.message || "Failed to load event filters";
            })

            /* ------- DEPENDENT FILTERS -------- */
            .addCase(fetchDependentEventFilters.pending, (state) => {
                state.loading = true;
                state.error = null;
            })
            .addCase(fetchDependentEventFilters.fulfilled, (state, action) => {
                state.loading = false;
                const payload = action.payload?.data || action.payload || {};

                if (Array.isArray(payload.categories)) {
                    state.categories = payload.categories;
                }

                if (Array.isArray(payload.locations)) {
                    state.locations = payload.locations;
                }

                if (Array.isArray(payload.tags)) {
                    state.tags = payload.tags;
                }
            })
            .addCase(fetchDependentEventFilters.rejected, (state, action) => {
                state.loading = false;
                state.error = action.payload || action.error?.message || "Failed to load dependent event filters";
            });
    },
});

export const { resetFilters } = eventFiltersSlice.actions;
export default eventFiltersSlice.reducer;
