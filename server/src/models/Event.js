import crypto from "crypto";
import mongoose from "mongoose";
import Category from "./Category.js";

const toCategoryObjectId = (val) => {
    if (!val) return val;
    if (mongoose.Types.ObjectId.isValid(val) && /^[0-9a-fA-F]{24}$/.test(String(val))) {
        return new mongoose.Types.ObjectId(val);
    }
    if (typeof val === "object" && val._id) return val._id;
    if (typeof val === "string") {
        const hash = crypto.createHash("md5").update(val.toLowerCase().trim()).digest("hex").slice(0, 24);
        return new mongoose.Types.ObjectId(hash);
    }
    return val;
};

/**
 * Sub-schemas (kept inside same file for consistency & atomicity)
 */

const imageSchema = new mongoose.Schema(
    {
        url: { type: String, required: true },
        alt: { type: String, default: "" },
    },
    { _id: false }
);

const ticketSchema = new mongoose.Schema(
    {
        name: { type: String, required: true, trim: true, maxlength: 100 },
        price: { type: Number, required: true, min: 0 },
        currency: { type: String, default: "INR", uppercase: true, trim: true },
        originalCurrency: { type: String, default: "INR", uppercase: true, trim: true },
        quantity: { type: Number, required: true, min: 0 },
        sold: { type: Number, default: 0, min: 0 },
    },
    { _id: false }
);

const scheduleSchema = new mongoose.Schema(
    {
        time: { type: String, required: true },
        title: { type: String, required: true },
    },
    { _id: false }
);

const physicalLocationSchema = new mongoose.Schema(
    {
        venueId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Venue",
        },

        venueSnapshot: {
            name: { type: String, required: true },
            address: { type: String, required: true },
            city: { type: String },
            state: { type: String },
            country: { type: String },
            coordinates: {
                lat: Number,
                lng: Number,
            },
            parking: String,
            entryNotes: String,
        },
    },
    { _id: false }
);

const onlineLocationSchema = new mongoose.Schema(
    {
        platform: {
            type: String, // Zoom, Google Meet, Custom
        },
        joinUrl: {
            type: String,
        },
        accessNotes: {
            type: String,
        },
    },
    { _id: false }
);

const reviewImageSchema = new mongoose.Schema(
    {
        url: { type: String, required: true, trim: true },
        publicId: { type: String, trim: true, default: "" },
        alt: { type: String, trim: true, default: "" },
    },
    { _id: false }
);

const reviewSchema = new mongoose.Schema(
    {
        user: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
        booking: { type: mongoose.Schema.Types.ObjectId, ref: "Booking", default: null },
        name: { type: String, required: true, trim: true, maxlength: 120 },
        rating: { type: Number, required: true, min: 1, max: 5 },
        comment: { type: String, trim: true, maxlength: 2000, default: "" },
        images: { type: [reviewImageSchema], default: [] },
        isTakenDown: { type: Boolean, default: false },
        takenDownBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
        takenDownAt: { type: Date, default: null },
        takedownReason: { type: String, trim: true, maxlength: 300, default: "" },
    },
    { timestamps: true }
);

const invitationSchema = new mongoose.Schema(
    {
        email: { type: String, required: true, lowercase: true, trim: true },
        user: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
        invitedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
        status: {
            type: String,
            enum: ["pending", "registered", "accepted"],
            default: "pending",
        },
        invitedAt: { type: Date, default: Date.now },
        token: { type: String, trim: true, default: "" },
    },
    { _id: true }
);

const policySchema = new mongoose.Schema(
    {
        refund: { type: String },
        ageLimit: { type: String },
        entry: { type: String },
    },
    { _id: false }
);

/**
 * Main Event Schema
 */

const eventSchema = new mongoose.Schema(
    {
        /* ================= BASIC INFO ================= */
        title: {
            type: String,
            required: true,
            trim: true,
            maxlength: 150,
        },

        slug: {
            type: String,
            unique: true,
            sparse: true,
            lowercase: true,
            trim: true,
        },

        description: {
            type: String,
            required: true,
            maxlength: 5000,
        },

        categories: [
            {
                type: mongoose.Schema.Types.ObjectId,
                ref: "Category",
                set: toCategoryObjectId,
            },
        ],

        tags: {
            type: [String],
            default: [],
        },

        eventType: {
            type: String,
            enum: ["public", "private"],
            default: "public",
        },

        /* ================= DATE & TIME ================= */
        date: {
            type: Date,
            required: true,
        },

        startTime: {
            type: String,
            default: "10:00 AM",
        },

        durationHours: {
            type: Number,
            min: 0,
        },

        timezone: {
            type: String,
            default: "Asia/Kolkata",
        },

        currency: {
            type: String,
            default: "INR",
            uppercase: true,
            trim: true,
        },

        originalCurrency: {
            type: String,
            default: "INR",
            uppercase: true,
            trim: true,
        },

        currencyRateMode: {
            type: String,
            enum: ["live", "fixed"],
            default: "live",
        },

        lockedExchangeRates: {
            type: mongoose.Schema.Types.Mixed,
            default: null,
        },

        exchangeRatesLockedAt: {
            type: Date,
            default: null,
        },

        payoutConfig: {
            useDefaultMethod: { type: Boolean, default: true },
            primaryMethod: {
                type: String,
                enum: ["bank", "upi", "razorpay_linked"],
                default: "bank",
            },
            bank: {
                accountHolder: { type: String, trim: true, default: "" },
                accountNumber: { type: String, trim: true, default: "" },
                ifsc: { type: String, trim: true, uppercase: true, default: "" },
                bankName: { type: String, trim: true, default: "" },
            },
            upi: {
                vpa: { type: String, trim: true, default: "" },
                accountHolder: { type: String, trim: true, default: "" },
            },
            payoutSchedule: {
                type: String,
                enum: ["after_event", "during_event", "per_booking"],
                default: "after_event",
            },
            duringEventAdvancePercent: { type: Number, min: 10, max: 90, default: 50 },
            platformFeePercent: { type: Number, default: 10 },
        },

        startsAt: {
            type: Date,
        },

        endsAt: {
            type: Date,
        },

        /* ================= LOCATION ================= */
        location: {
            mode: {
                type: String,
                enum: ["physical", "online", "hybrid"],
                default: "physical",
            },

            physical: physicalLocationSchema,

            online: onlineLocationSchema,
        },

        /* ================= IMAGES ================= */
        images: {
            cover: {
                type: imageSchema,
                default: () => ({ url: "https://images.unsplash.com/photo-1507874457470-272b3c8d8ee2", alt: "Cover" }),
            },
            card: {
                type: imageSchema,
                default: () => ({ url: "https://images.unsplash.com/photo-1507874457470-272b3c8d8ee2", alt: "Card" }),
            },
            gallery: {
                type: [imageSchema],
                default: [],
            },
        },

        /* ================= TICKETS & CAPACITY ================= */
        tickets: {
            type: [ticketSchema],
            validate: {
                validator: (v) => v.length > 0,
                message: "At least one ticket type is required",
            },
        },

        capacity: {
            type: Number,
            min: 1,
        },

        allowWaitList: {
            type: Boolean,
            default: false,
        },

        /* ================= CONTENT ================= */
        highlights: {
            type: [String],
            default: [],
        },

        schedule: {
            type: [scheduleSchema],
            default: [],
        },

        rating: {
            type: Number,
            min: 0,
            max: 5,
            default: 0,
        },

        bookingsCount: {
            type: Number,
            default: 0,
        },

        viewCount: {
            type: Number,
            default: 0,
            min: 0,
        },

        reviews: {
            type: [reviewSchema],
            default: [],
        },

        invitations: {
            type: [invitationSchema],
            default: [],
        },

        /* ================= RECURRING SERIES / EDITIONS ================= */
        seriesId: {
            type: String,
            trim: true,
            index: true,
        },

        editionNumber: {
            type: Number,
            min: 1,
            default: 1,
        },

        editionLabel: {
            type: String,
            trim: true,
            maxlength: 60,
            default: "",
        },

        parentEvent: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Event",
            default: null,
        },

        policies: policySchema,

        /* ================= ORGANIZER ================= */
        organizer: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
            index: true,
        },

        organizerSnapshot: {
            name: String,
            bio: String,
            website: String,
        },

        /* ================= ADMIN MODERATION ================= */
        approvalStatus: {
            type: String,
            enum: ["pending", "approved", "rejected"],
            default: "pending",
        },

        rejectionMessage: {
            type: String,
            maxlength: 500,
        },

        approvedAt: {
            type: Date,
        },

        /* ================= SYSTEM ================= */
        isDeleted: {
            type: Boolean,
            default: false,
        },
    },
    {
        timestamps: true,
    }
);

export function computeAverageRating(reviews = []) {
    if (!Array.isArray(reviews) || reviews.length === 0) return 0;
    const active = reviews.filter((r) => {
        const score = Number(r?.rating);
        return !r?.isTakenDown && Number.isFinite(score) && score >= 1 && score <= 5;
    });
    if (active.length === 0) return 0;
    const sum = active.reduce((acc, r) => acc + Number(r.rating), 0);
    return Number((sum / active.length).toFixed(1));
}

/**
 * Auto-generate slug before save
 */
eventSchema.pre("save", async function (next) {
    if (this.isModified("reviews") && (this.reviews.length > 0 || !this.isNew)) {
        this.rating = computeAverageRating(this.reviews);
    }

    if (!this.isModified("title") && this.slug) {
        return next();
    }

    const baseSlug = this.title
        .toLowerCase()
        .trim()
        .replace(/[^\w\s-]/g, "")
        .replace(/[\s_-]+/g, "-")
        .replace(/^-+|-+$/g, "") || "event";

    let candidate = baseSlug;
    let count = 0;
    const EventModel = this.constructor;

    while (await EventModel.exists({ slug: candidate, _id: { $ne: this._id } })) {
        count++;
        candidate = `${baseSlug}-${count}`;
    }

    this.slug = candidate;
    next();
});

eventSchema.pre("validate", function (next) {
    const resolvedCurrency = String(this.originalCurrency || this.currency || "INR").trim().toUpperCase();
    this.originalCurrency = resolvedCurrency;
    this.currency = resolvedCurrency;

    if (Array.isArray(this.tickets)) {
        for (const t of this.tickets) {
            const ticketCurr = String(t.originalCurrency || t.currency || resolvedCurrency).trim().toUpperCase();
            t.originalCurrency = ticketCurr;
            t.currency = ticketCurr;
            if (typeof t.sold === "number" && typeof t.quantity === "number" && t.sold > t.quantity) {
                return next(new Error(`Ticket "${t.name}" sold count (${t.sold}) cannot exceed quantity (${t.quantity})`));
            }
        }
    }
    if (this.startsAt && this.endsAt && new Date(this.endsAt) < new Date(this.startsAt)) {
        return next(new Error("Event end time (endsAt) cannot be earlier than start time (startsAt)"));
    }
    next();
});



/**
 * Indexes for performance
 */
eventSchema.index({ title: "text", description: "text" });
eventSchema.index({ date: 1, approvalStatus: 1, eventType: 1 });
eventSchema.index({ bookingsCount: -1, viewCount: -1 });
eventSchema.index({ tags: 1 });
eventSchema.index({ categories: 1 });

export default mongoose.model("Event", eventSchema);