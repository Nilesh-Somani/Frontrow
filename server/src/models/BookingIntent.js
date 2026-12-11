import mongoose from "mongoose";

const bookingIntentSchema = new mongoose.Schema(
    {
        user: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
        event: { type: mongoose.Schema.Types.ObjectId, ref: "Event" },
        organizer: { type: mongoose.Schema.Types.ObjectId, ref: "User" },

        ticket: {
            name: String,
            price: Number,
            currency: { type: String, uppercase: true, trim: true },
            originalCurrency: { type: String, uppercase: true, trim: true },
            quantity: Number,
        },
        attendee: Object,
        billingDetails: { type: mongoose.Schema.Types.Mixed, default: {} },
        notes: { type: mongoose.Schema.Types.Mixed, default: {} },
        originalCurrency: { type: String, uppercase: true, trim: true, default: "INR" },
        currencyRateMode: { type: String, enum: ["live", "fixed"], default: "live" },
        exchangeRateApplied: { type: Number, default: 1 },
        attendanceMode: {
            type: String,
            enum: ["physical", "online", "hybrid"],
            required: true,
        },

        razorpayOrderId: String,
        paymentGateway: {
            type: String,
            enum: ["razorpay", "stripe"],
            default: "razorpay",
        },
        gatewayMode: {
            type: String,
            enum: ["test", "live"],
            default: "test",
        },
        paymentMethod: {
            type: String,
            enum: ["card", "upi", "netbanking", "wallet", "emi", "paylater"],
        },

        status: {
            type: String,
            enum: ["created", "paid", "booking_created"],
            default: "created",
        },
    },
    { timestamps: true }
);

export default mongoose.model("BookingIntent", bookingIntentSchema);
