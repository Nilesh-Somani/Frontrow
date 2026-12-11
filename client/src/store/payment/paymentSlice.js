import { createSlice, createAsyncThunk } from "@reduxjs/toolkit";
import axios from "../../api/axios";
import {
    setPendingPayment,
    clearPendingPayment,
    setLastBookingId,
} from "../../utils/storage";

/* ---------------- PAYMENT CONFIG ---------------- */
export const fetchPaymentConfig = createAsyncThunk(
    "payment/fetchConfig",
    async (_, { rejectWithValue }) => {
        try {
            const { data } = await axios.get("/payments/config");
            return data.data;
        } catch (err) {
            return rejectWithValue(
                err.response?.data?.message || "Failed to load payment gateway config"
            );
        }
    }
);

/* ---------------- CREATE ORDER ---------------- */
export const createOrder = createAsyncThunk(
    "payment/createOrder",
    async (payload, { rejectWithValue }) => {
        try {
            const { data } = await axios.post(
                "/payments/create-order",
                payload
            );
            return data.data;
        } catch (err) {
            return rejectWithValue(
                err.response?.data?.message || "Failed to create order"
            );
        }
    }
);

/* ---------------- VERIFY PAYMENT ---------------- */
export const verifyPayment = createAsyncThunk(
    "payment/verify",
    async (payload, { rejectWithValue }) => {
        try {
            const { data } = await axios.post(
                "/payments/verify",
                payload
            );
            return data.data;
        } catch (err) {
            return rejectWithValue(
                err.response?.data?.message || "Payment verification failed"
            );
        }
    }
);

/* ---------------- SLICE ---------------- */
const paymentSlice = createSlice({
    name: "payment",
    initialState: {
        loading: false,
        error: null,
        success: false,
        order: null,
        paymentId: null,
        lastBookingId: null,
        pendingPayment: null,
        gatewayConfig: null,
    },
    reducers: {
        resetPaymentState(state) {
            state.loading = false;
            state.error = null;
            state.success = false;
            state.order = null;
            state.paymentId = null;
            state.pendingPayment = null;
            clearPendingPayment();
        }
    },
    extraReducers: (builder) => {
        builder
            .addCase(fetchPaymentConfig.fulfilled, (state, action) => {
                state.gatewayConfig = action.payload;
            })
            .addCase(createOrder.pending, (state) => {
                state.loading = true;
                state.error = null;
            })
            .addCase(createOrder.fulfilled, (state, action) => {
                state.loading = false;
                if (action.payload?.isFree || action.payload?.free) {
                    const freeBookingId = action.payload.bookingId || action.payload.booking?._id || null;
                    state.pendingPayment = null;
                    state.lastBookingId = freeBookingId;
                    state.success = true;
                    clearPendingPayment();
                    if (freeBookingId) setLastBookingId(freeBookingId);
                    return;
                }

                state.pendingPayment = {
                    orderId: action.payload.orderId || action.payload.sessionId,
                    gateway: action.payload.gateway || action.meta.arg?.gateway || "razorpay",
                    eventId: action.meta.arg.eventId,
                    ticketName: action.meta.arg.ticketName,
                    quantity: action.meta.arg.quantity,
                };

                setPendingPayment(state.pendingPayment);
            })
            .addCase(createOrder.rejected, (state, action) => {
                state.loading = false;
                state.error = action.payload;
            })
            .addCase(verifyPayment.pending, (state) => {
                state.loading = true;
                state.error = null;
                state.success = false;
            })
            .addCase(verifyPayment.fulfilled, (state, action) => {
                state.loading = false;
                state.success = true;
                const verifiedBookingId = action.payload?.booking?._id || null;
                state.lastBookingId = verifiedBookingId;
                state.pendingPayment = null;
                clearPendingPayment();

                if (verifiedBookingId) {
                    setLastBookingId(verifiedBookingId);
                }
            })
            .addCase(verifyPayment.rejected, (state, action) => {
                state.loading = false;
                state.error = action.payload;
            });
    }
});

export const { resetPaymentState } = paymentSlice.actions;
export default paymentSlice.reducer;
