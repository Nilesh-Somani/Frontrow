// server/src/models/Category.js

import mongoose from "mongoose";
import { validateSingleTypeCategoryName, toCategorySlug } from "../utils/categoryValidation.js";

const categorySchema = new mongoose.Schema(
    {
        name: {
            type: String,
            required: [true, "Category name is required"],
            trim: true,
            minlength: [2, "Category name must be at least 2 characters"],
            maxlength: [40, "Category name cannot exceed 40 characters"],
        },

        slug: {
            type: String,
            required: true,
            lowercase: true,
            trim: true,
        },

        icon: {
            type: String,
            trim: true,
            default: "",
        },

        tags: {
            type: [String],
            default: [],
        },

        description: {
            type: String,
            trim: true,
            maxlength: [200, "Description cannot exceed 200 characters"],
            default: "",
        },

        priority: {
            type: Number,
            default: 50,
        },

        isActive: {
            type: Boolean,
            default: true,
        },

        /**
         * Visibility Scope:
         * - "global": Available across the entire platform (Home, Categories, Events, all Organizers)
         * - "organizer": Available only to the creator organizer (and events they create)
         * - "event": Available only to a specific event
         */
        scope: {
            type: String,
            enum: ["global", "organizer", "event"],
            default: "global",
        },

        /**
         * Admin Approval Status for Global Availability:
         * - "approved": Approved by Admin (or system seed)
         * - "pending": Submitted by an organizer/applicant; usable by that organizer/event immediately while awaiting admin decision for global promotion
         * - "rejected": Not promoted globally; remains usable only within its organizer/event scope
         */
        approvalStatus: {
            type: String,
            enum: ["approved", "pending", "rejected"],
            default: "approved",
        },

        ownerOrganizer: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            default: null,
        },

        scopedEvent: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Event",
            default: null,
        },

        createdBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            default: null,
        },
    },
    {
        timestamps: true,
        versionKey: false,
    }
);

/**
 * =========================
 * Indexes
 * =========================
 */
categorySchema.index({ isActive: 1, scope: 1, approvalStatus: 1 });
categorySchema.index({ slug: 1, scope: 1, ownerOrganizer: 1 });
categorySchema.index(
    { slug: 1 },
    {
        unique: true,
        partialFilterExpression: { scope: "global" },
        name: "unique_global_category_slug",
    }
);

/**
 * =========================
 * Pre-validate Middleware
 * =========================
 * Enforce single-type category name and auto-generate slug
 */
categorySchema.pre("validate", function (next) {
    if (this.name) {
        const check = validateSingleTypeCategoryName(this.name);
        if (!check.isValid) {
            return next(new Error(check.error));
        }
        this.name = check.normalized;
        if (!this.slug) {
            this.slug = check.slug;
        } else {
            this.slug = toCategorySlug(this.slug);
        }
    }
    next();
});

const Category = mongoose.model("Category", categorySchema);

export default Category;
