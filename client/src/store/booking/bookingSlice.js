import { createSlice, createAsyncThunk } from "@reduxjs/toolkit";
import axios from "../../api/axios";

/* ---------------- FETCH MY BOOKINGS ---------------- */
export const fetchMyBookings = createAsyncThunk(
    "booking/my",
    async (params = {}, { rejectWithValue }) => {
        try {
            const status = params?.status && params.status !== "all" && params.status !== "All"
                ? params.status.toLowerCase()
                : undefined;
            const endpoint = status
                ? `/bookings/my-bookings/status/${encodeURIComponent(status)}`
                : "/bookings/my-bookings";
            const { data } = await axios.get(endpoint);
            return data.data;
        } catch (err) {
            return rejectWithValue(
                err.response?.data?.message || "Failed to fetch bookings"
            );
        }
    }
);

/* ---------------- FETCH MY TICKET ---------------- */
export const downloadTicket = createAsyncThunk(
    "booking/downloadTicket",
    async (bookingId, { rejectWithValue }) => {
        try {
            const res = await axios.get(
                `/bookings/${bookingId}/ticket`,
                { responseType: "blob" }
            );

            const contentType = String(
                res.headers?.["content-type"] || res.data?.type || ""
            ).toLowerCase();
            const isHtml = contentType.includes("text/html");
            const extension = isHtml ? "html" : "pdf";
            const blob =
                res.data instanceof Blob
                    ? res.data
                    : new Blob([res.data], {
                          type: contentType || (isHtml ? "text/html" : "application/pdf"),
                      });

            // Handle download
            const url = window.URL.createObjectURL(blob);
            const a = document.createElement("a");
            a.href = url;
            a.download = `ticket-${bookingId}.${extension}`;
            document.body.appendChild(a);
            a.click();
            a.remove();
            URL.revokeObjectURL(url);

            return { downloaded: true, format: extension };
        } catch {
            return rejectWithValue("Failed to download ticket");
        }
    }
);

/* ---------------- CANCEL BOOKING ---------------- */
export const cancelBooking = createAsyncThunk(
    "booking/cancel",
    async (bookingId, { rejectWithValue }) => {
        try {
            const { data } = await axios.patch(`/bookings/${bookingId}/cancel`);
            return data.data.booking;
        } catch (err) {
            return rejectWithValue(
                err.response?.data?.message || "Failed to cancel booking"
            );
        }
    }
);

/* ---------------- SLICE ---------------- */
const bookingSlice = createSlice({
    name: "booking",
    initialState: {
        bookings: [],
        loading: false,
        error: null,
    },
    reducers: {},
    extraReducers: (builder) => {
        builder
            .addCase(fetchMyBookings.pending, (state) => {
                state.loading = true;
                state.error = null;
            })
            .addCase(fetchMyBookings.fulfilled, (state, action) => {
                state.loading = false;
                state.bookings = action.payload.bookings || [];
            })
            .addCase(fetchMyBookings.rejected, (state, action) => {
                state.loading = false;
                state.error = action.payload;
            })
            .addCase(cancelBooking.fulfilled, (state, action) => {
                const updated = action.payload;
                if (updated) {
                    const idx = state.bookings.findIndex((b) => b._id === updated._id);
                    if (idx !== -1) {
                        state.bookings[idx] = updated;
                    }
                }
            });
    }
});

export default bookingSlice.reducer;
