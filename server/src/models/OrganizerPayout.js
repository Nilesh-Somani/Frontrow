import mongoose from "mongoose";

const organizerPayoutSchema = new mongoose.Schema({
    organizer: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        unique: true,
        required: true
    },

    razorpayAccountId: String, // acct_xxxxx
    status: {
        type: String,
        enum: ["pending", "verified", "rejected"],
        default: "pending"
    },

    primaryMethod: {
        type: String,
        enum: ["bank", "upi", "razorpay_linked"],
        default: "bank",
    },

    payoutSchedule: {
        type: String,
        enum: ["after_event", "during_event", "per_booking"],
        default: "after_event",
    },

    duringEventAdvancePercent: {
        type: Number,
        min: 10,
        max: 90,
        default: 50,
    },

    platformFeePercent: {
        type: Number,
        default: 10,
    },

    bank: {
        accountHolder: String,
        accountNumber: String,
        ifsc: String,
        bankName: String,
    },

    upi: {
        vpa: String,
        accountHolder: String,
    },

}, { timestamps: true });

export default mongoose.model("OrganizerPayout", organizerPayoutSchema);