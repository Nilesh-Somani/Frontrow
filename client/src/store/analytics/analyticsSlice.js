import { createSlice, createAsyncThunk } from "@reduxjs/toolkit";
import axios from "../../api/axios.js";

export const fetchAnalytics = createAsyncThunk(
    "analytics/fetch",
    async (params = {}, { rejectWithValue }) => {
        try {
            const timeFrame = params?.timeFrame || "7d";
            const eventId = params?.eventId || "all";
            const queryParams = new URLSearchParams();
            queryParams.append("timeFrame", timeFrame);
            if (eventId && eventId !== "all") {
                queryParams.append("eventId", eventId);
            }
            if (params?.refresh) {
                queryParams.append("refresh", "true");
            }
            const { data } = await axios.get(`/analytics?${queryParams.toString()}`);
            return data.data;
        } catch (err) {
            return rejectWithValue(err.response?.data?.message || "Failed to fetch analytics");
        }
    }
);

const analyticsSlice = createSlice({
    name: "analytics",
    initialState: {
        loading: false,
        snapshot: null,
        error: null
    },
    reducers: {
        clearAnalyticsError: (state) => {
            state.error = null;
        }
    },
    extraReducers: (builder) => {
        builder
            .addCase(fetchAnalytics.pending, (state) => {
                state.loading = true;
                state.error = null;
            })
            .addCase(fetchAnalytics.fulfilled, (state, action) => {
                state.loading = false;
                state.snapshot = action.payload;
            })
            .addCase(fetchAnalytics.rejected, (state, action) => {
                state.loading = false;
                state.error = action.payload;
            });
    }
});

export const { clearAnalyticsError } = analyticsSlice.actions;
export default analyticsSlice.reducer;
