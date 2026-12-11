import mongoose from "mongoose";

const auditLogSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    action: {
      type: String,
      enum: [
        "AUTH_LOGIN",
        "AUTH_LOGOUT",
        "AUTH_REGISTER",
        "EVENT_CREATE",
        "EVENT_UPDATE",
        "EVENT_DELETE",
        "EVENT_APPROVE",
        "EVENT_REJECT",
        "BOOKING_CREATE",
        "PAYMENT_VERIFY",
        "USER_PROFILE_UPDATE",
        "USER_PASSWORD_CHANGE",
        "ADMIN_ACTION",
        "ROLE_CHANGE",
        "update",
        "UNKNOWN",
        "GENERAL_REQUEST",
      ],
      required: true,
    },
    resource: {
      type: String,
      enum: [
        "User",
        "Event",
        "Booking",
        "Payment",
        "Admin",
        "Category",
        "Venue",
        "Notification",
        "Settings",
        "System",
        "system",
        "Unknown",
      ],
      required: true,
    },
    resourceId: mongoose.Schema.Types.ObjectId,
    description: {
      type: String,
      trim: true,
    },
    status: {
      type: String,
      trim: true,
    },
    details: {
      type: Map,
      of: String,
    },
    ipAddress: String,
    userAgent: String,
    statusCode: Number,
    success: {
      type: Boolean,
      default: true,
    },
    errorMessage: String,
    isMarked: {
      type: Boolean,
      default: false,
      index: true,
    },
    markedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    markedAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

auditLogSchema.index({ userId: 1, createdAt: -1 });
auditLogSchema.index({ action: 1, createdAt: -1 });
auditLogSchema.index({ isMarked: 1, createdAt: -1 });
auditLogSchema.index({ resourceId: 1 });

const AuditLog = mongoose.model("AuditLog", auditLogSchema);

export default AuditLog;
