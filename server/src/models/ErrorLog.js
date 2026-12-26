import mongoose from "mongoose";

export const ERROR_LOG_STATUSES = ["pending", "in_progress", "resolved"];

const errorLogSchema = new mongoose.Schema(
    {
        message: { type: String, required: true },

        statusCode: { type: Number },

        stack: { type: String },

        route: { type: String },              // req.originalUrl
        method: { type: String },             // GET / POST
        controller: { type: String },          // manually tagged
        service: { type: String },             // eg: "venue.create"

        user: {
            id: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
            role: { type: String },
            email: { type: String },
        },

        request: {
            body: { type: Object },
            params: { type: Object },
            query: { type: Object },
        },

        environment: {
            type: String,
            enum: ["development", "test", "staging", "production"],
            default: () => process.env.NODE_ENV || "development",
        },

        severity: {
            type: String,
            enum: ["error", "warn", "info", "fatal"],
            default: "error",
        },

        status: {
            type: String,
            enum: ERROR_LOG_STATUSES,
            default: "pending",
            index: true,
        },

        isResolved: { type: Boolean, default: false },
        resolvedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
        resolvedAt: { type: Date },

        isMarked: { type: Boolean, default: false, index: true },
        markedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
        markedAt: { type: Date, default: null },
    },
    { timestamps: true }
);

errorLogSchema.pre("validate", function () {
    if (this.isModified("isResolved") && !this.isModified("status")) {
        this.status = this.isResolved ? "resolved" : "pending";
    } else if (!this.status && typeof this.isResolved === "boolean") {
        this.status = this.isResolved ? "resolved" : "pending";
    }
    this.isResolved = this.status === "resolved";
});

errorLogSchema.index({ createdAt: -1 });
errorLogSchema.index({ severity: 1, createdAt: -1 });
errorLogSchema.index({ status: 1, createdAt: -1 });
errorLogSchema.index({ isResolved: 1, createdAt: -1 });
errorLogSchema.index({ isMarked: 1, createdAt: -1 });
errorLogSchema.index({ route: 1 });

export default mongoose.model("ErrorLog", errorLogSchema);
