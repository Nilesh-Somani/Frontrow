import crypto from "crypto";
import mongoose from "mongoose";

/**
 * NewsletterSubscriber Schema
 *
 * Persists email subscriptions from both Guest visitors (via the Home page
 * "Stay Updated" section) and Authenticated users (via 1-click Home subscribe
 * or Account Notification Settings).
 *
 * Designed for direct consumption by the platform's transactional/broadcast
 * email sender service, with cryptographic `unsubscribeToken` support for
 * RFC 8058 / CAN-SPAM / GDPR 1-click unsubscribe compliance.
 */
const newsletterSubscriberSchema = new mongoose.Schema(
    {
        email: {
            type: String,
            required: true,
            unique: true,
            trim: true,
            lowercase: true,
            index: true,
        },
        user: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            default: null,
            index: true,
        },
        status: {
            type: String,
            enum: ["subscribed", "unsubscribed"],
            default: "subscribed",
            index: true,
        },
        source: {
            type: String,
            enum: ["home_page", "account_settings", "registration", "api"],
            default: "home_page",
        },
        preferences: {
            eventAnnouncements: { type: Boolean, default: true },
            earlyBirdOffers: { type: Boolean, default: true },
            weeklyDigest: { type: Boolean, default: true },
        },
        unsubscribeToken: {
            type: String,
            unique: true,
             index: true,
            default: () => crypto.randomBytes(24).toString("hex"),
        },
        subscribedAt: {
            type: Date,
            default: Date.now,
        },
        unsubscribedAt: {
            type: Date,
            default: null,
        },
    },
    { timestamps: true }
);

newsletterSubscriberSchema.index({
    status: 1,
    "preferences.eventAnnouncements": 1,
});

export default mongoose.model(
    "NewsletterSubscriber",
    newsletterSubscriberSchema
);
