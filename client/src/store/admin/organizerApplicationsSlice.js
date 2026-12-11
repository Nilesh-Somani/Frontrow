import { createSlice, createAsyncThunk } from "@reduxjs/toolkit";
import axios from "../../api/axios";

export const fetchOrganizerApplications = createAsyncThunk(
    "organizerApplications/fetchAll",
    async (params = {}, { rejectWithValue }) => {
        try {
            const { data } = await axios.get("/admin/organizers/applications", { params });
            return data.data;
        } catch (err) {
            return rejectWithValue(
                err.response?.data?.message || "Failed to fetch organizer applications"
            );
        }
    }
);

export const approveOrganizer = createAsyncThunk(
    "organizerApplications/approve",
    async ({ userId }, { rejectWithValue }) => {
        try {
            const { data } = await axios.patch(`/admin/organizers/applications/${userId}/approve`);
            return data.data.user;
        } catch (err) {
            return rejectWithValue(
                err.response?.data?.message || "Failed to approve application"
            );
        }
    }
);

export const rejectOrganizer = createAsyncThunk(
    "organizerApplications/reject",
    async ({ userId, message }, { rejectWithValue }) => {
        try {
            const { data } = await axios.patch(`/admin/organizers/applications/${userId}/reject`, {
                message,
            });
            return data.data.user;
        } catch (err) {
            return rejectWithValue(
                err.response?.data?.message || "Failed to reject application"
            );
        }
    }
);

const initialState = {
    applications: [],
    loading: false,
    error: null,
};

const organizerApplicationsSlice = createSlice({
    name: "organizerApplications",
    initialState,
    reducers: {},
    extraReducers: (builder) => {
        builder
            .addCase(fetchOrganizerApplications.pending, (state) => {
                state.loading = true;
                state.error = null;
            })
            .addCase(fetchOrganizerApplications.fulfilled, (state, action) => {
                state.loading = false;
                state.applications = action.payload.applications || [];
            })
            .addCase(fetchOrganizerApplications.rejected, (state, action) => {
                state.loading = false;
                state.error = action.payload;
            })
            .addCase(approveOrganizer.fulfilled, (state, action) => {
                const updated = action.payload;
                if (updated) {
                    const idx = state.applications.findIndex((a) => a._id === updated._id);
                    if (idx !== -1) state.applications[idx] = updated;
                }
            })
            .addCase(rejectOrganizer.fulfilled, (state, action) => {
                const updated = action.payload;
                if (updated) {
                    const idx = state.applications.findIndex((a) => a._id === updated._id);
                    if (idx !== -1) state.applications[idx] = updated;
                }
            });
    },
});

export default organizerApplicationsSlice.reducer;
