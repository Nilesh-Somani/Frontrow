import { createAsyncThunk, createSlice } from "@reduxjs/toolkit";
import axios from "../../api/axios";

const ALLOWED_LIMITS = [10, 20, 30, 50];

function normalizePageLimit(val) {
    const n = Number(val);
    if (ALLOWED_LIMITS.includes(n)) return n;
    if (!Number.isFinite(n) || n <= 0) return 20;
    return Math.min(50, Math.max(10, Math.round(n)));
}

export const fetchErrors = createAsyncThunk(
    "errors/fetch",
    async (params = {}, { rejectWithValue }) => {
        try {
            const safeParams = {
                ...params,
                limit: normalizePageLimit(params?.limit),
            };
            const res = await axios.get("/errors", { params: safeParams });
            return res.data.data;
        } catch (err) {
            return rejectWithValue(err.response?.data?.message || "Failed to fetch errors");
        }
    }
);

export const fetchErrorById = createAsyncThunk(
    "errors/fetchById",
    async (id, { rejectWithValue }) => {
        try {
            const res = await axios.get(`/errors/${id}`);
            return res.data.data.error;
        } catch (err) {
            return rejectWithValue(err.response?.data?.message || "Failed to fetch error details");
        }
    }
);

export const updateErrorStatus = createAsyncThunk(
    "errors/updateStatus",
    async ({ id, status }, { rejectWithValue }) => {
        try {
            const res = await axios.patch(`/errors/${id}/status`, { status });
            return res.data.data.error || res.data.data;
        } catch (err) {
            return rejectWithValue(err.response?.data?.message || "Failed to update error status");
        }
    }
);

export const resolveError = createAsyncThunk(
    "errors/resolve",
    async (id, { rejectWithValue }) => {
        try {
            const res = await axios.patch(`/errors/${id}/resolve`);
            return res.data.data.error || res.data.data;
        } catch (err) {
            return rejectWithValue(err.response?.data?.message || "Failed to resolve error");
        }
    }
);

export const toggleErrorMark = createAsyncThunk(
    "errors/toggleMark",
    async ({ id, isMarked }, { rejectWithValue }) => {
        try {
            const res = await axios.patch(`/errors/${id}/mark`, { isMarked: Boolean(isMarked) });
            const data = res.data?.data;
            return {
                error: data?.error || data,
                markedCount: typeof data?.markedCount === "number" ? data.markedCount : undefined,
            };
        } catch (err) {
            return rejectWithValue(err.response?.data?.message || "Failed to update mark status");
        }
    }
);

export const fetchErrorCleanupPreview = createAsyncThunk(
    "errors/fetchCleanupPreview",
    async ({ retentionDays = 30 } = {}, { rejectWithValue }) => {
        try {
            const res = await axios.get("/admin/logs/cleanup-preview", {
                params: { target: "error", retentionDays },
            });
            return res.data?.data || res.data;
        } catch (err) {
            return rejectWithValue(err.response?.data?.message || "Failed to preview cleanup");
        }
    }
);

export const executeErrorCleanup = createAsyncThunk(
    "errors/executeCleanup",
    async ({ retentionDays = 30 } = {}, { rejectWithValue }) => {
        try {
            const res = await axios.post("/admin/logs/cleanup", {
                target: "error",
                retentionDays,
                confirmed: true,
            });
            return res.data?.data || res.data;
        } catch (err) {
            return rejectWithValue(err.response?.data?.message || "Failed to clean old error logs");
        }
    }
);

function syncUpdatedError(state, updated) {
    if (!updated || !updated._id) return;
    const idx = state.list.findIndex((e) => e._id === updated._id);
    if (idx !== -1) state.list[idx] = updated;
    if (state.currentError && state.currentError._id === updated._id) {
        state.currentError = updated;
    }
}

const errorSlice = createSlice({
    name: "errors",
    initialState: {
        list: [],
        total: 0,
        page: 1,
        limit: 20,
        totalPages: 1,
        statusCounts: { pending: 0, in_progress: 0, resolved: 0, total: 0 },
        markedCount: 0,
        retentionDays: 30,
        currentError: null,
        loading: false,
        error: null,
        markingIds: {},
        markRollback: {},
        cleanupPreview: null,
        cleanupPreviewLoading: false,
        cleanupExecuting: false,
        cleanupError: null,
    },
    reducers: {
        clearCurrentError: (state) => {
            state.currentError = null;
        },
        clearCleanupPreview: (state) => {
            state.cleanupPreview = null;
            state.cleanupError = null;
        },
    },
    extraReducers: (builder) => {
        builder
            .addCase(fetchErrors.pending, (state) => {
                state.loading = true;
                state.error = null;
            })
            .addCase(fetchErrors.fulfilled, (state, action) => {
                state.loading = false;
                state.list = action.payload.errors || [];
                state.total = action.payload.total || 0;
                state.page = action.payload.page || 1;
                state.limit = normalizePageLimit(action.payload.limit);
                state.totalPages = action.payload.totalPages || 1;
                if (action.payload.statusCounts) {
                    state.statusCounts = action.payload.statusCounts;
                }
                if (typeof action.payload.markedCount === "number") {
                    state.markedCount = action.payload.markedCount;
                } else if (typeof action.payload.statusCounts?.marked === "number") {
                    state.markedCount = action.payload.statusCounts.marked;
                }
                if (typeof action.payload.retentionDays === "number") {
                    state.retentionDays = action.payload.retentionDays;
                }
            })
            .addCase(fetchErrors.rejected, (state, action) => {
                state.loading = false;
                state.error = action.payload;
            })
            .addCase(fetchErrorById.fulfilled, (state, action) => {
                state.currentError = action.payload;
            })
            .addCase(updateErrorStatus.fulfilled, (state, action) => {
                syncUpdatedError(state, action.payload);
            })
            .addCase(resolveError.fulfilled, (state, action) => {
                syncUpdatedError(state, action.payload);
            })
            .addCase(toggleErrorMark.pending, (state, action) => {
                const { id, isMarked } = action.meta.arg || {};
                if (!id) return;
                const nextMarked = Boolean(isMarked);
                const listItem = state.list.find((e) => e._id === id);
                const prevMarked = listItem
                    ? Boolean(listItem.isMarked)
                    : state.currentError?._id === id
                    ? Boolean(state.currentError.isMarked)
                    : !nextMarked;
                state.markingIds[id] = true;
                state.markRollback[action.meta.requestId] = {
                    id,
                    prevMarked,
                    prevMarkedCount: state.markedCount,
                };
                if (listItem) listItem.isMarked = nextMarked;
                if (state.currentError && state.currentError._id === id) {
                    state.currentError.isMarked = nextMarked;
                }
                if (prevMarked !== nextMarked) {
                    state.markedCount = Math.max(0, state.markedCount + (nextMarked ? 1 : -1));
                }
            })
            .addCase(toggleErrorMark.fulfilled, (state, action) => {
                const { id } = action.meta.arg || {};
                if (id) delete state.markingIds[id];
                delete state.markRollback[action.meta.requestId];
                if (action.payload?.error) {
                    syncUpdatedError(state, action.payload.error);
                }
                if (typeof action.payload?.markedCount === "number") {
                    state.markedCount = action.payload.markedCount;
                }
            })
            .addCase(toggleErrorMark.rejected, (state, action) => {
                const { id } = action.meta.arg || {};
                if (id) delete state.markingIds[id];
                const snapshot = state.markRollback[action.meta.requestId];
                if (snapshot) {
                    const listItem = state.list.find((e) => e._id === snapshot.id);
                    if (listItem) listItem.isMarked = snapshot.prevMarked;
                    if (state.currentError && state.currentError._id === snapshot.id) {
                        state.currentError.isMarked = snapshot.prevMarked;
                    }
                    state.markedCount = snapshot.prevMarkedCount;
                    delete state.markRollback[action.meta.requestId];
                }
            })
            .addCase(fetchErrorCleanupPreview.pending, (state) => {
                state.cleanupPreviewLoading = true;
                state.cleanupError = null;
            })
            .addCase(fetchErrorCleanupPreview.fulfilled, (state, action) => {
                state.cleanupPreviewLoading = false;
                state.cleanupPreview = action.payload;
            })
            .addCase(fetchErrorCleanupPreview.rejected, (state, action) => {
                state.cleanupPreviewLoading = false;
                state.cleanupError = action.payload;
            })
            .addCase(executeErrorCleanup.pending, (state) => {
                state.cleanupExecuting = true;
                state.cleanupError = null;
            })
            .addCase(executeErrorCleanup.fulfilled, (state) => {
                state.cleanupExecuting = false;
                state.cleanupPreview = null;
            })
            .addCase(executeErrorCleanup.rejected, (state, action) => {
                state.cleanupExecuting = false;
                state.cleanupError = action.payload;
            });
    },
});

export const { clearCurrentError, clearCleanupPreview } = errorSlice.actions;
export default errorSlice.reducer;
