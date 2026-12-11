import mongoose from "mongoose";

const bookingSchema = new mongoose.Schema({
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    event: { type: mongoose.Schema.Types.ObjectId, ref: "Event", required: true },
    organizer: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },

    ticket: {
        name: { type: String, trim: true },
        price: { type: Number, min: 0, default: 0 },
        quantity: { type: Number, min: 1, default: 1 },
    },

    attendee: {
        first_name: { type: String, trim: true },
        last_name: { type: String, trim: true },
        email: { type: String, trim: true, lowercase: true },
        phone: { type: String, trim: true },
        billing_address: { type: String, trim: true },
        city: { type: String, trim: true },
        state: { type: String, trim: true },
        zip_code: { type: String, trim: true },
    },

    attendanceMode: {
        type: String,
        enum: ["physical", "online", "hybrid"],
        required: true,
    },

    amountPaid: { type: Number, min: 0, default: 0 },
    currency: { type: String, default: "INR", uppercase: true, trim: true },
    originalAmountPaid: { type: Number, min: 0 },
    originalCurrency: { type: String, default: "INR", uppercase: true, trim: true },
    currencyRateMode: { type: String, enum: ["live", "fixed"], default: "live" },
    exchangeRateApplied: { type: Number, default: 1 },

    payment: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Payment",
        required: function () {
            return this.amountPaid > 0;
        },
    },

    qrCode: String,     // base64 or stored file
    qrToken: String,    // AES-256-GCM encrypted QR payload (EH1.<iv>.<tag>.<ct>)
    ticketCode: { type: String, unique: true, sparse: true },
    ticketPdf: String, // stored PDF path

    checkIn: {
        isCheckedIn: { type: Boolean, default: false },
        checkedInAt: { type: Date, default: null },
        checkedInBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
        checkedInByScanner: { type: mongoose.Schema.Types.ObjectId, ref: "ScannerAccess", default: null },
        gateLabel: { type: String, default: "" },
        scanCount: { type: Number, default: 0 },
        lastScannedAt: { type: Date, default: null },
    },

    status: {
        type: String,
        enum: ["confirmed", "cancelled", "refunded"],
        default: "confirmed",
    },

    refundStatus: {
        type: String,
        enum: ["not_applicable", "none", "pending", "processed", "failed"],
        default: "not_applicable",
    },

    historicalSnapshot: {
        title: { type: String },
        date: { type: Date },
        startTime: { type: String },
        locationName: { type: String },
        coverImage: { type: String },
        capturedAt: { type: Date },
    },

}, { timestamps: true });

bookingSchema.index({ user: 1, status: 1, createdAt: -1 });
bookingSchema.index({ organizer: 1, createdAt: -1 });
bookingSchema.index({ event: 1 });

export default mongoose.model("Booking", bookingSchema);