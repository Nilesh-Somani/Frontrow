import mongoose from "mongoose";
import { getAvailableRazorpayModes } from "../config/razorpay.js";

function resolveDefaultRazorpayMode() {
    const envMode = String(process.env.RAZORPAY_MODE || "").trim().toLowerCase();
    if (envMode === "live" && getAvailableRazorpayModes().modes?.live?.enabled) {
        return "live";
    }
    return "test";
}

const logCleanupSummarySchema = new mongoose.Schema(
    {
        errorLogsDeleted: { type: Number, default: 0 },
        auditLogsDeleted: { type: Number, default: 0 },
        preservedErrorLogs: { type: Number, default: 0 },
        preservedAuditLogs: { type: Number, default: 0 },
    },
    { _id: false }
);

const enabledPaymentMethodsSchema = new mongoose.Schema(
    {
        card: { type: Boolean, default: true },
        upi: { type: Boolean, default: true },
        netbanking: { type: Boolean, default: true },
        wallet: { type: Boolean, default: true },
        emi: { type: Boolean, default: false },
        paylater: { type: Boolean, default: false },
    },
    { _id: false }
);

const platformSettingsSchema = new mongoose.Schema(
    {
        key: {
            type: String,
            default: "global",
            unique: true,
        },
        googleAuthEnabled: {
            type: Boolean,
            default: true,
        },
        paymentPlatform: {
            type: String,
            enum: ["razorpay", "stripe", "both"],
            default: "razorpay",
        },
        razorpayMode: {
            type: String,
            enum: ["test", "live"],
            default: resolveDefaultRazorpayMode,
        },
        stripeMode: {
            type: String,
            enum: ["test", "live"],
            default: "test",
        },
        enabledPaymentMethods: {
            type: enabledPaymentMethodsSchema,
            default: () => ({
                card: true,
                upi: true,
                netbanking: true,
                wallet: true,
                emi: false,
                paylater: false,
            }),
        },
        errorLogRetentionDays: {
            type: Number,
            default: 30,
            min: 7,
            max: 365,
        },
        auditLogRetentionDays: {
            type: Number,
            default: 30,
            min: 7,
            max: 365,
        },
        autoCleanLogsEnabled: {
            type: Boolean,
            default: true,
        },
        lastLogCleanupAt: {
            type: Date,
            default: null,
        },
        lastLogCleanupSummary: {
            type: logCleanupSummarySchema,
            default: () => ({
                errorLogsDeleted: 0,
                auditLogsDeleted: 0,
                preservedErrorLogs: 0,
                preservedAuditLogs: 0,
            }),
        },
        updatedBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            default: null,
        },
    },
    { timestamps: true }
);

export async function getOrCreatePlatformSettings() {
    let settings = await PlatformSettings.findOne({ key: "global" });
    if (!settings) {
        try {
            settings = await PlatformSettings.create({
                key: "global",
                razorpayMode: resolveDefaultRazorpayMode(),
            });
        } catch (err) {
            if (err?.code === 11000) {
                settings = await PlatformSettings.findOne({ key: "global" });
            } else {
                throw err;
            }
        }
    }
    return settings;
}

const ALLOWED_UPDATE_FIELDS = [
    "googleAuthEnabled",
    "paymentPlatform",
    "razorpayMode",
    "stripeMode",
    "enabledPaymentMethods",
    "errorLogRetentionDays",
    "auditLogRetentionDays",
    "autoCleanLogsEnabled",
    "lastLogCleanupAt",
    "lastLogCleanupSummary",
];

export async function updatePlatformSettings(updates = {}, adminUserId = null) {
    const settings = await getOrCreatePlatformSettings();

    for (const field of ALLOWED_UPDATE_FIELDS) {
        if (updates && Object.prototype.hasOwnProperty.call(updates, field) && updates[field] !== undefined) {
            if (field === "enabledPaymentMethods" && updates[field] && typeof updates[field] === "object") {
                const current = settings.enabledPaymentMethods?.toObject
                    ? settings.enabledPaymentMethods.toObject()
                    : (settings.enabledPaymentMethods || {});
                settings.enabledPaymentMethods = {
                    ...current,
                    ...updates[field],
                };
                settings.markModified("enabledPaymentMethods");
            } else {
                settings[field] = updates[field];
            }
        }
    }

    if (adminUserId) {
        settings.updatedBy = adminUserId;
    }

    await settings.save();
    return settings;
}

platformSettingsSchema.statics.getOrCreatePlatformSettings = getOrCreatePlatformSettings;
platformSettingsSchema.statics.updatePlatformSettings = updatePlatformSettings;

const PlatformSettings = mongoose.model("PlatformSettings", platformSettingsSchema);

export default PlatformSettings;
