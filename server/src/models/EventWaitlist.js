import mongoose from "mongoose";

const eventWaitlistSchema = new mongoose.Schema(
    {
        event: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Event",
            required: true,
            index: true,
        },
        user: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
            index: true,
        },
        ticketName: {
            type: String,
            required: true,
            trim: true,
        },
        quantity: {
            type: Number,
            default: 1,
            min: 1,
            max: 20,
        },
        name: {
            type: String,
            trim: true,
        },
        email: {
            type: String,
            trim: true,
        },
        position: {
            type: Number,
            required: true,
            min: 1,
        },
        status: {
            type: String,
            enum: ["waiting", "notified", "converted", "left"],
            default: "waiting",
            index: true,
        },
        notifiedAt: {
            type: Date,
            default: null,
        },
        expiresAt: {
            type: Date,
            default: null,
        },
    },
    { timestamps: true }
);

eventWaitlistSchema.index({ event: 1, ticketName: 1, status: 1, position: 1 });
eventWaitlistSchema.index(
    { event: 1, user: 1, ticketName: 1 },
    {
        unique: true,
        partialFilterExpression: { status: { $in: ["waiting", "notified"] } },
    }
);

export default mongoose.model("EventWaitlist", eventWaitlistSchema);
