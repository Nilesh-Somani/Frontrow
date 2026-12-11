import { createSlice, createAsyncThunk } from "@reduxjs/toolkit";
import axios from "../../api/axios";

export const fetchNotifications = createAsyncThunk(
    "notifications/fetchAll",
    async (params = {}, { rejectWithValue }) => {
        try {
            const { data } = await axios.get("/notifications", { params });
            return data.data;
        } catch (err) {
            return rejectWithValue(
                err.response?.data?.message || "Failed to fetch notifications"
            );
        }
    }
);

export const fetchUnreadCount = createAsyncThunk(
    "notifications/fetchUnreadCount",
    async (_, { rejectWithValue }) => {
        try {
            const { data } = await axios.get("/notifications/unread-count");
            return data.data;
        } catch (err) {
            return rejectWithValue(
                err.response?.data?.message || "Failed to fetch unread count"
            );
        }
    }
);

export const markAsRead = createAsyncThunk(
    "notifications/markAsRead",
    async (notificationId, { rejectWithValue }) => {
        try {
            const { data } = await axios.patch(`/notifications/${notificationId}/read`);
            return data.data;
        } catch (err) {
            return rejectWithValue(
                err.response?.data?.message || "Failed to mark as read"
            );
        }
    }
);

export const markAllAsRead = createAsyncThunk(
    "notifications/markAllAsRead",
    async (_, { rejectWithValue }) => {
        try {
            const { data } = await axios.patch("/notifications/read-all");
            return data.data;
        } catch (err) {
            return rejectWithValue(
                err.response?.data?.message || "Failed to mark all as read"
            );
        }
    }
);

export const deleteNotification = createAsyncThunk(
    "notifications/delete",
    async (notificationId, { rejectWithValue }) => {
        try {
            await axios.delete(`/notifications/${notificationId}`);
            return notificationId;
        } catch (err) {
            return rejectWithValue(
                err.response?.data?.message || "Failed to delete notification"
            );
        }
    }
);

const initialState = {
    items: [],
    unreadCount: 0,
    loading: false,
    error: null,
};

const notificationsSlice = createSlice({
    name: "notifications",
    initialState,
    reducers: {
        setNotifications(state, action) {
            state.items = action.payload || [];
            state.unreadCount = (action.payload || []).filter((n) => !n.isRead).length;
        },
        notificationReceived(state, action) {
            const raw = action.payload;
            const newNotif = raw?.notification || raw;
            if (!newNotif?._id) return;

            const existingIdx = state.items.findIndex((n) => String(n._id) === String(newNotif._id));
            if (existingIdx !== -1) {
                const wasRead = Boolean(state.items[existingIdx].isRead);
                state.items[existingIdx] = { ...state.items[existingIdx], ...newNotif };
                if (wasRead && !newNotif.isRead) {
                    state.unreadCount += 1;
                } else if (!wasRead && newNotif.isRead) {
                    state.unreadCount = Math.max(0, state.unreadCount - 1);
                }
            } else {
                state.items.unshift(newNotif);
                if (!newNotif.isRead) {
                    state.unreadCount += 1;
                }
            }
        },
        markAllRead(state) {
            state.items.forEach((n) => {
                n.isRead = true;
            });
            state.unreadCount = 0;
        },
    },
    extraReducers: (builder) => {
        builder
            // Fetch notifications
            .addCase(fetchNotifications.pending, (state) => {
                state.loading = true;
                state.error = null;
            })
            .addCase(fetchNotifications.fulfilled, (state, action) => {
                state.loading = false;
                state.items = action.payload?.notifications || [];
                state.unreadCount = action.payload?.unreadCount ?? 0;
            })
            .addCase(fetchNotifications.rejected, (state, action) => {
                state.loading = false;
                state.error = action.payload;
            })
            // Fetch unread count
            .addCase(fetchUnreadCount.fulfilled, (state, action) => {
                state.unreadCount = action.payload?.unreadCount ?? 0;
            })
            // Mark as read
            .addCase(markAsRead.fulfilled, (state, action) => {
                const updated = action.payload?.notification;
                if (updated && updated._id) {
                    const idx = state.items.findIndex((n) => String(n._id) === String(updated._id));
                    if (idx !== -1) {
                        state.items[idx] = { ...state.items[idx], ...updated, isRead: true };
                    }
                }
                if (typeof action.payload?.unreadCount === "number") {
                    state.unreadCount = action.payload.unreadCount;
                } else {
                    state.unreadCount = Math.max(0, state.unreadCount - 1);
                }
            })
            // Mark all read
            .addCase(markAllAsRead.fulfilled, (state, action) => {
                state.items.forEach((n) => {
                    n.isRead = true;
                });
                state.unreadCount = action.payload?.unreadCount ?? 0;
            })
            // Delete notification
            .addCase(deleteNotification.fulfilled, (state, action) => {
                const id = action.payload;
                const item = state.items.find((n) => n._id === id);
                if (item && !item.isRead) {
                    state.unreadCount = Math.max(0, state.unreadCount - 1);
                }
                state.items = state.items.filter((n) => n._id !== id);
            });
    },
});

export const { setNotifications, notificationReceived, markAllRead } = notificationsSlice.actions;
export default notificationsSlice.reducer;