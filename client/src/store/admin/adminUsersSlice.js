import { createSlice, createAsyncThunk } from "@reduxjs/toolkit";
import axios from "../../api/axios";

export const fetchAllUsers = createAsyncThunk(
    "adminUsers/fetchAll",
    async (params = {}, { rejectWithValue }) => {
        try {
            const { data } = await axios.get("/admin/users", { params });
            return data.data;
        } catch (err) {
            return rejectWithValue(
                err.response?.data?.message || "Failed to fetch users"
            );
        }
    }
);

export const updateUserRole = createAsyncThunk(
    "adminUsers/updateRole",
    async ({ userId, role }, { rejectWithValue }) => {
        try {
            const { data } = await axios.patch(`/admin/users/${userId}/role`, { role });
            return data.data.user;
        } catch (err) {
            return rejectWithValue(
                err.response?.data?.message || "Failed to update role"
            );
        }
    }
);

export const toggleUserStatus = createAsyncThunk(
    "adminUsers/toggleStatus",
    async (arg, { rejectWithValue }) => {
        try {
            const userId = typeof arg === "object" && arg !== null ? arg.userId : arg;
            const reason = typeof arg === "object" && arg !== null ? arg.reason : undefined;
            const { data } = await axios.patch(
                `/admin/users/${userId}/status`,
                reason !== undefined ? { reason } : {}
            );
            return data.data.user;
        } catch (err) {
            return rejectWithValue(
                err.response?.data?.message || "Failed to toggle status"
            );
        }
    }
);

export const bulkUpdateUsers = createAsyncThunk(
    "adminUsers/bulkUpdate",
    async ({ userIds, action, reason }, { rejectWithValue }) => {
        try {
            const { data } = await axios.patch("/admin/users/bulk-status", {
                userIds,
                action,
                ...(reason !== undefined ? { reason } : {}),
            });
            return data.data;
        } catch (err) {
            return rejectWithValue(
                err.response?.data?.message || "Failed to update selected users"
            );
        }
    }
);

export const fetchSuspensionAppeals = createAsyncThunk(
    "adminUsers/fetchAppeals",
    async (params = {}, { rejectWithValue }) => {
        try {
            const { data } = await axios.get("/admin/suspension-appeals", { params });
            return data.data;
        } catch (err) {
            return rejectWithValue(
                err.response?.data?.message || "Failed to fetch suspension appeals"
            );
        }
    }
);

export const reviewSuspensionAppeal = createAsyncThunk(
    "adminUsers/reviewAppeal",
    async ({ userId, action, adminNote }, { rejectWithValue }) => {
        try {
            const { data } = await axios.patch(`/admin/users/${userId}/appeal`, {
                action,
                adminNote,
            });
            return data.data.user;
        } catch (err) {
            return rejectWithValue(
                err.response?.data?.message || "Failed to review suspension appeal"
            );
        }
    }
);

export const createAdminAccount = createAsyncThunk(
    "adminUsers/createAdmin",
    async (payload, { rejectWithValue }) => {
        try {
            const { data } = await axios.post("/admin/users/create-admin", payload);
            return data.data.user;
        } catch (err) {
            return rejectWithValue(
                err.response?.data?.message || "Failed to create admin account"
            );
        }
    }
);

const initialState = {
    users: [],
    total: 0,
    pagination: { total: 0, page: 1, pageCount: 1, limit: 10 },
    stats: { total: 0, active: 0, deleted: 0 },
    appeals: [],
    appealCounts: { pending: 0, approved: 0, rejected: 0, total: 0 },
    appealsLoading: false,
    loading: false,
    error: null,
};

const adminUsersSlice = createSlice({
    name: "adminUsers",
    initialState,
    reducers: {},
    extraReducers: (builder) => {
        builder
            .addCase(fetchAllUsers.pending, (state) => {
                state.loading = true;
                state.error = null;
            })
            .addCase(fetchAllUsers.fulfilled, (state, action) => {
                state.loading = false;
                state.users = action.payload.users || [];
                const pagination = action.payload.pagination || {};
                state.pagination = {
                    total: pagination.total ?? action.payload.users?.length ?? 0,
                    page: pagination.page ?? 1,
                    pageCount: pagination.pageCount ?? 1,
                    limit: pagination.limit ?? 10,
                };
                state.total = state.pagination.total;
                if (action.payload.stats) {
                    state.stats = action.payload.stats;
                }
            })
            .addCase(fetchAllUsers.rejected, (state, action) => {
                state.loading = false;
                state.error = action.payload;
            })
            .addCase(updateUserRole.fulfilled, (state, action) => {
                const updated = action.payload;
                if (updated) {
                    const idx = state.users.findIndex((u) => u._id === updated._id);
                    if (idx !== -1) state.users[idx] = updated;
                }
            })
            .addCase(toggleUserStatus.fulfilled, (state, action) => {
                const updated = action.payload;
                if (updated) {
                    const idx = state.users.findIndex((u) => u._id === updated._id);
                    if (idx !== -1) state.users[idx] = updated;
                }
            })
            .addCase(bulkUpdateUsers.fulfilled, (state, action) => {
                const updatedList = action.payload?.users || [];
                updatedList.forEach((updated) => {
                    const idx = state.users.findIndex((u) => u._id === updated._id);
                    if (idx !== -1) state.users[idx] = updated;
                });
            })
            .addCase(createAdminAccount.fulfilled, (state, action) => {
                const created = action.payload;
                if (created) {
                    state.users.unshift(created);
                    state.total += 1;
                    state.pagination.total += 1;
                }
            })
            .addCase(fetchSuspensionAppeals.pending, (state) => {
                state.appealsLoading = true;
            })
            .addCase(fetchSuspensionAppeals.fulfilled, (state, action) => {
                state.appealsLoading = false;
                state.appeals = action.payload?.appeals || [];
                if (action.payload?.counts) {
                    state.appealCounts = action.payload.counts;
                }
            })
            .addCase(fetchSuspensionAppeals.rejected, (state) => {
                state.appealsLoading = false;
            })
            .addCase(reviewSuspensionAppeal.fulfilled, (state, action) => {
                const updated = action.payload;
                if (updated) {
                    const userIdx = state.users.findIndex((u) => u._id === updated._id);
                    if (userIdx !== -1) state.users[userIdx] = updated;
                    const appealIdx = state.appeals.findIndex((a) => a._id === updated._id);
                    if (appealIdx !== -1) state.appeals[appealIdx] = updated;
                }
            });
    },
});

export default adminUsersSlice.reducer;
