import mongoose from "mongoose";

const paymentSchema = new mongoose.Schema({
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    event: { type: mongoose.Schema.Types.ObjectId, ref: "Event" },
    organizer: { type: mongoose.Schema.Types.ObjectId, ref: "User" },

    purpose: {
        type: String,
        enum: ["event_booking", "organizer_registration"],
        default: "event_booking",
    },
    applicationData: mongoose.Schema.Types.Mixed,

    razorpayOrderId: String,
    razorpayPaymentId: String,
    razorpaySignature: String,

    amount: { type: Number, required: true, min: 0 }, // in smallest currency subunit (e.g. paise)
    currency: { type: String, default: "INR", uppercase: true, trim: true },
    originalAmount: { type: Number, min: 0 },
    originalCurrency: { type: String, default: "INR", uppercase: true, trim: true },
    currencyRateMode: { type: String, enum: ["live", "fixed"], default: "live" },
    exchangeRateApplied: { type: Number, default: 1 },

    billingDetails: {
        name: { type: String, trim: true, default: "" },
        email: { type: String, trim: true, lowercase: true, default: "" },
        phone: { type: String, trim: true, default: "" },
        address: { type: String, trim: true, default: "" },
        city: { type: String, trim: true, default: "" },
        state: { type: String, trim: true, default: "" },
        zipCode: { type: String, trim: true, default: "" },
        country: { type: String, trim: true, default: "" },
        taxId: { type: String, trim: true, default: "" },
        businessName: { type: String, trim: true, default: "" },
    },
    notes: { type: mongoose.Schema.Types.Mixed, default: {} },
    gatewayDetails: {
        method: { type: String, default: "" },
        bank: { type: String, default: "" },
        wallet: { type: String, default: "" },
        vpa: { type: String, default: "" },
        card: {
            last4: { type: String, default: "" },
            network: { type: String, default: "" },
            type: { type: String, default: "" },
            issuer: { type: String, default: "" },
        },
        email: { type: String, default: "" },
        contact: { type: String, default: "" },
        fee: { type: Number, default: 0 },
        tax: { type: Number, default: 0 },
        status: { type: String, default: "" },
        acquirerData: { type: mongoose.Schema.Types.Mixed, default: null },
        capturedAt: { type: Date, default: null },
    },

    status: {
        type: String,
        enum: ["created", "paid", "failed"],
        default: "created"
    },

    paymentMethod: {
        type: String,
        enum: ["card", "upi", "netbanking", "wallet", "emi", "paylater"]
    },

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

    refundStatus: {
        type: String,
        enum: ["none", "pending", "processed", "failed"],
        default: "none",
    },
    refundId: String,
    refundAmount: Number,
    refundReason: String,

}, { timestamps: true });

paymentSchema.index({ razorpayOrderId: 1 });
paymentSchema.index({ razorpayPaymentId: 1 });

export default mongoose.model("Payment", paymentSchema);