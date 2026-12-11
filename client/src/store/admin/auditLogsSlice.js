import { createAsyncThunk, createSlice } from "@reduxjs/toolkit";
import axios from "../../api/axios";

const ALLOWED_LIMITS = [10, 20, 30, 50];

function normalizePageLimit(val) {
    const n = Number(val);
    if (ALLOWED_LIMITS.includes(n)) return n;
    if (!Number.isFinite(n) || n <= 0) return 20;
    return Math.min(50, Math.max(10, Math.round(n)));
}

export const fetchAuditLogs = createAsyncThunk(
    "auditLogs/fetch",
    async (params = {}, { rejectWithValue }) => {
        try {
            const safeParams = {
                ...params,
                limit: normalizePageLimit(params?.limit),
            };
            const res = await axios.get("/admin/audit-logs", { params: safeParams });
            return res.data.data;
        } catch (err) {
            return rejectWithValue(err.response?.data?.message || "Failed to fetch audit logs");
        }
    }
);

export const fetchAuditLogById = createAsyncThunk(
    "auditLogs/fetchById",
    async (id, { rejectWithValue }) => {
        try {
            const res = await axios.get(`/admin/audit-logs/${id}`);
            return res.data.data.auditLog;
        } catch (err) {
            return rejectWithValue(err.response?.data?.message || "Failed to fetch audit log details");
        }
    }
);

export const toggleAuditLogMark = createAsyncThunk(
    "auditLogs/toggleMark",
    async ({ id, isMarked }, { rejectWithValue }) => {
        try {
            const res = await axios.patch(`/admin/audit-logs/${id}/mark`, {
                isMarked: Boolean(isMarked),
            });
            const data = res.data?.data;
            return {
                auditLog: data?.auditLog || data,
                markedCount: typeof data?.markedCount === "number" ? data.markedCount : undefined,
            };
        } catch (err) {
            return rejectWithValue(err.response?.data?.message || "Failed to update mark status");
        }
    }
);

export const fetchAuditCleanupPreview = createAsyncThunk(
    "auditLogs/fetchCleanupPreview",
    async ({ retentionDays = 30 } = {}, { rejectWithValue }) => {
        try {
            const res = await axios.get("/admin/logs/cleanup-preview", {
                params: { target: "audit", retentionDays },
            });
            return res.data?.data || res.data;
        } catch (err) {
            return rejectWithValue(err.response?.data?.message || "Failed to preview cleanup");
        }
    }
);

export const executeAuditCleanup = createAsyncThunk(
    "auditLogs/executeCleanup",
    async ({ retentionDays = 30 } = {}, { rejectWithValue }) => {
        try {
            const res = await axios.post("/admin/logs/cleanup", {
                target: "audit",
                retentionDays,
                confirmed: true,
            });
            return res.data?.data || res.data;
        } catch (err) {
            return rejectWithValue(err.response?.data?.message || "Failed to clean old audit logs");
        }
    }
);

function syncUpdatedAuditLog(state, updated) {
    if (!updated || !updated._id) return;
    const idx = state.list.findIndex((item) => item._id === updated._id);
    if (idx !== -1) state.list[idx] = updated;
    if (state.currentLog && state.currentLog._id === updated._id) {
        state.currentLog = updated;
    }
}

const auditLogsSlice = createSlice({
    name: "auditLogs",
    initialState: {
        list: [],
        total: 0,
        page: 1,
        limit: 20,
        totalPages: 1,
        markedCount: 0,
        retentionDays: 30,
        currentLog: null,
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
        clearCurrentLog: (state) => {
            state.currentLog = null;
        },
        clearAuditCleanupPreview: (state) => {
            state.cleanupPreview = null;
            state.cleanupError = null;
        },
    },
    extraReducers: (builder) => {
        builder
            .addCase(fetchAuditLogs.pending, (state) => {
                state.loading = true;
                state.error = null;
            })
            .addCase(fetchAuditLogs.fulfilled, (state, action) => {
                state.loading = false;
                state.list = action.payload.auditLogs || [];
                state.total = action.payload.total || 0;
                state.page = action.payload.page || 1;
                state.limit = normalizePageLimit(action.payload.limit);
                state.totalPages = action.payload.totalPages || 1;
                if (typeof action.payload.markedCount === "number") {
                    state.markedCount = action.payload.markedCount;
                }
                if (typeof action.payload.retentionDays === "number") {
                    state.retentionDays = action.payload.retentionDays;
                }
            })
            .addCase(fetchAuditLogs.rejected, (state, action) => {
                state.loading = false;
                state.error = action.payload;
            })
            .addCase(fetchAuditLogById.fulfilled, (state, action) => {
                state.currentLog = action.payload;
            })
            .addCase(toggleAuditLogMark.pending, (state, action) => {
                const { id, isMarked } = action.meta.arg || {};
                if (!id) return;
                const nextMarked = Boolean(isMarked);
                const listItem = state.list.find((l) => l._id === id);
                const prevMarked = listItem
                    ? Boolean(listItem.isMarked)
                    : state.currentLog?._id === id
                    ? Boolean(state.currentLog.isMarked)
                    : !nextMarked;
                state.markingIds[id] = true;
                state.markRollback[action.meta.requestId] = {
                    id,
                    prevMarked,
                    prevMarkedCount: state.markedCount,
                };
                if (listItem) listItem.isMarked = nextMarked;
                if (state.currentLog && state.currentLog._id === id) {
                    state.currentLog.isMarked = nextMarked;
                }
                if (prevMarked !== nextMarked) {
                    state.markedCount = Math.max(0, state.markedCount + (nextMarked ? 1 : -1));
                }
            })
            .addCase(toggleAuditLogMark.fulfilled, (state, action) => {
                const { id } = action.meta.arg || {};
                if (id) delete state.markingIds[id];
                delete state.markRollback[action.meta.requestId];
                if (action.payload?.auditLog) {
                    syncUpdatedAuditLog(state, action.payload.auditLog);
                }
                if (typeof action.payload?.markedCount === "number") {
                    state.markedCount = action.payload.markedCount;
                }
            })
            .addCase(toggleAuditLogMark.rejected, (state, action) => {
                const { id } = action.meta.arg || {};
                if (id) delete state.markingIds[id];
                const snapshot = state.markRollback[action.meta.requestId];
                if (snapshot) {
                    const listItem = state.list.find((l) => l._id === snapshot.id);
                    if (listItem) listItem.isMarked = snapshot.prevMarked;
                    if (state.currentLog && state.currentLog._id === snapshot.id) {
                        state.currentLog.isMarked = snapshot.prevMarked;
                    }
                    state.markedCount = snapshot.prevMarkedCount;
                    delete state.markRollback[action.meta.requestId];
                }
            })
            .addCase(fetchAuditCleanupPreview.pending, (state) => {
                state.cleanupPreviewLoading = true;
                state.cleanupError = null;
            })
            .addCase(fetchAuditCleanupPreview.fulfilled, (state, action) => {
                state.cleanupPreviewLoading = false;
                state.cleanupPreview = action.payload;
            })
            .addCase(fetchAuditCleanupPreview.rejected, (state, action) => {
                state.cleanupPreviewLoading = false;
                state.cleanupError = action.payload;
            })
            .addCase(executeAuditCleanup.pending, (state) => {
                state.cleanupExecuting = true;
                state.cleanupError = null;
            })
            .addCase(executeAuditCleanup.fulfilled, (state) => {
                state.cleanupExecuting = false;
                state.cleanupPreview = null;
            })
            .addCase(executeAuditCleanup.rejected, (state, action) => {
                state.cleanupExecuting = false;
                state.cleanupError = action.payload;
            });
    },
});

export const { clearCurrentLog, clearAuditCleanupPreview } = auditLogsSlice.actions;
export default auditLogsSlice.reducer;
