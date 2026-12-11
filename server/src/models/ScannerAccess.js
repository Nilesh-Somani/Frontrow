import mongoose from "mongoose";

/**
 * Dedicated Gate Scanner Staff Credential Model.
 * Intentionally separate from the `User` collection so temporary/permanent
 * gate scanning workers are NEVER counted as real user accounts and strictly
 * receive ticket-verification-only access scoped to their organizer/event.
 */
const scannerAccessSchema = new mongoose.Schema(
    {
        organizer: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
            index: true,
        },
        name: {
            type: String,
            required: true,
            trim: true,
            maxlength: 80,
        },
        gateLabel: {
            type: String,
            trim: true,
            maxlength: 60,
            default: "",
        },
        accessCode: {
            type: String,
            required: true,
            unique: true,
            lowercase: true,
            trim: true,
        },
        passcodeHash: {
            type: String,
            required: true,
            select: false,
        },
        scope: {
            type: String,
            enum: ["temporary", "permanent"],
            default: "temporary",
            required: true,
        },
        event: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Event",
            default: null,
        },
        expiresAt: {
            type: Date,
            default: null,
        },
        isActive: {
            type: Boolean,
            default: true,
        },
        revokedAt: {
            type: Date,
            default: null,
        },
        lastUsedAt: {
            type: Date,
            default: null,
        },
        scanCount: {
            type: Number,
            default: 0,
            min: 0,
        },
    },
    { timestamps: true }
);

scannerAccessSchema.index({ organizer: 1, scope: 1, isActive: 1 });
scannerAccessSchema.index({ event: 1, isActive: 1 });

export default mongoose.model("ScannerAccess", scannerAccessSchema);
