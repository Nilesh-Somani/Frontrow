import mongoose from "mongoose";

const notificationSchema = new mongoose.Schema(
    {
        recipient: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
            index: true,
        },
        sender: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            default: null,
        },
        type: {
            type: String,
            required: true,
            enum: [
                "booking_created",
                "booking_confirmed",
                "booking_cancelled",
                "event_created",
                "event_updated",
                "event_cancelled",
                "event_approved",
                "event_rejected",
                "event_invitation",
                "event_review",
                "category_proposed",
                "category_reviewed",
                "organizer_applied",
                "organizer_approved",
                "organizer_rejected",
                "organizer_profile_incomplete",
                "ticket_status_changed",
                "announcement",
                "system",
            ],
            default: "system",
        },
        title: {
            type: String,
            required: true,
            trim: true,
        },
        message: {
            type: String,
            required: true,
            trim: true,
        },
        data: {
            type: mongoose.Schema.Types.Mixed,
            default: {},
        },
        action: {
            type: {
                type: String,
                enum: ["none", "internal-navigation"],
                default: "none",
            },
            destination: {
                type: String,
                default: "",
                trim: true,
            },
        },
        isRead: {
            type: Boolean,
            default: false,
            index: true,
        },
        readAt: {
            type: Date,
            default: null,
        },
    },
    {
        timestamps: true,
    }
);

notificationSchema.index({ recipient: 1, isRead: 1, createdAt: -1 });
notificationSchema.index({ recipient: 1, type: 1, createdAt: -1 });

export default mongoose.model("Notification", notificationSchema);
