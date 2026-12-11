// server/src/controllers/category.controller.js

import mongoose from "mongoose";
import Category from "../models/Category.js";
import Event from "../models/Event.js";
import User from "../models/User.js";
import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import {
    validateSingleTypeCategoryName,
    CURATED_SINGLE_TYPE_CATEGORIES,
} from "../utils/categoryValidation.js";
import { sendNotification } from "../services/notification.service.js";
import { checkUserPermission } from "../middleware/permission.middleware.js";

function escapeRegex(value) {
    return String(value || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * @desc    Create a new category (Admin creates global category; Organizer/User creates custom scoped category pending global review)
 * @route   POST /api/categories
 * @access  Authenticated (Admin, Organizer, User)
 */
export const createCategory = async (req, res, next) => {
    try {
        const { name, description = "", icon = "", tags = [], scope: requestedScope, eventId = null } = req.body;

        const validation = validateSingleTypeCategoryName(name);
        if (!validation.isValid) {
            throw new ApiError(400, validation.error, validation.suggestedParts);
        }

        const normalizedName = validation.normalized;
        const slug = validation.slug;
        const isAdmin =
            req.user?.role === "headAdmin" ||
            (await checkUserPermission(req.user, "categories_manage"));

        const escapedName = escapeRegex(normalizedName);

        // 1. Check if an approved global category already exists with this name/slug
        const existingGlobal = await Category.findOne({
            $or: [
                { slug, scope: "global" },
                { name: new RegExp(`^${escapedName}$`, "i"), scope: "global" },
            ],
        });

        if (existingGlobal) {
            if (isAdmin) {
                throw new ApiError(409, "Category already exists globally");
            }
            // For organizer/applicant: return the existing global category so they can select it immediately
            return res.status(200).json(
                new ApiResponse(
                    200,
                    existingGlobal,
                    "This category is already available globally and has been selected"
                )
            );
        }

        // 2. If organizer/user is creating, check if they already created this custom category
        if (!isAdmin && req.user?._id) {
            const existingOwn = await Category.findOne({
                $or: [{ slug }, { name: new RegExp(`^${escapedName}$`, "i") }],
                ownerOrganizer: req.user._id,
            });

            if (existingOwn) {
                return res.status(200).json(
                    new ApiResponse(200, existingOwn, "Custom category already available in your account")
                );
            }
        }

        // 3. Create the category with appropriate scope & approvalStatus
        const targetScope = isAdmin
            ? "global"
            : requestedScope === "event"
            ? "event"
            : "organizer";
        const targetApprovalStatus = isAdmin ? "approved" : "pending";

        const category = await Category.create({
            name: normalizedName,
            slug,
            description: description.trim() || `${normalizedName} events and experiences`,
            icon: icon.trim(),
            tags: Array.isArray(tags) ? tags : [],
            priority: isAdmin ? 65 : 40,
            scope: targetScope,
            approvalStatus: targetApprovalStatus,
            ownerOrganizer: isAdmin ? null : req.user?._id || null,
            scopedEvent: !isAdmin && eventId ? eventId : null,
            createdBy: req.user?._id || null,
        });

        // 4. Notify admins if an organizer/user proposed a new custom category
        if (!isAdmin && req.user?._id) {
            User.find({ role: { $in: ["admin", "headAdmin"] } })
                .select("_id")
                .then((admins) => {
                    admins.forEach((admin) => {
                        sendNotification({
                            recipient: admin._id,
                            sender: req.user._id,
                            type: "category_proposed",
                            title: "New Custom Category Proposed",
                            message: `Category "${normalizedName}" was added by ${req.user.profile?.firstName || "an organizer"} and can be approved for global use.`,
                            data: { categoryId: category._id, name: normalizedName, scope: targetScope },
                        }).catch(() => {});
                    });
                })
                .catch(() => {});
        }

        return res.status(201).json(
            new ApiResponse(
                201,
                category,
                isAdmin
                    ? "Global category created successfully"
                    : "Custom category added for your events and submitted for global admin review"
            )
        );
    } catch (error) {
        next(error);
    }
};

/**
 * @desc    Get categories with live Best-Criteria engagement metrics
 * @route   GET /api/categories
 * @access  Public (optionalAuth enriches with organizer's own custom categories)
 */
export const getAllCategories = async (req, res, next) => {
    try {
        const isAdmin =
            req.user?.role === "headAdmin" ||
            (req.user ? await checkUserPermission(req.user, "categories_manage") : false);
        const includeAllForAdmin = isAdmin && req.query.all === "true";

        // Auto-seed curated single-type categories if DB has none yet
        const globalCount = await Category.countDocuments({ scope: "global" });
        if (globalCount === 0) {
            for (const seed of CURATED_SINGLE_TYPE_CATEGORIES) {
                await Category.findOneAndUpdate(
                    { slug: seed.slug, scope: "global" },
                    {
                        $setOnInsert: {
                            name: seed.name,
                            slug: seed.slug,
                            description: seed.description,
                            tags: seed.tags || [],
                            priority: seed.priority || 50,
                            scope: "global",
                            approvalStatus: "approved",
                            isActive: true,
                        },
                    },
                    { upsert: true, new: true }
                );
            }
        }

        // Visibility filter:
        // - Guests/Users: approved global categories
        // - Authenticated User/Organizer: approved global categories + their own custom categories
        // - Admin with ?all=true: all active categories
        let query = { isActive: true };
        if (!includeAllForAdmin) {
            const orConditions = [
                { scope: "global", approvalStatus: "approved" },
                { scope: { $exists: false } },
            ];
            if (req.user?._id) {
                orConditions.push({ ownerOrganizer: req.user._id });
            }
            if (req.query.eventId && mongoose.Types.ObjectId.isValid(req.query.eventId)) {
                orConditions.push({ scopedEvent: req.query.eventId });
            }
            query = { isActive: true, $or: orConditions };
        }

        const categories = await Category.find(query).select("-__v").lean();

        // Compute live engagement metrics from approved public events for Best-Category ranking
        const now = new Date();
        const approvedEvents = await Event.find({
            approvalStatus: "approved",
            eventType: "public",
            isDeleted: false,
        })
            .select("categories date bookingsCount viewCount")
            .lean();

        const statsByCatKey = new Map();
        const ensureStat = (key) => {
            const k = String(key).toLowerCase();
            if (!statsByCatKey.has(k)) {
                statsByCatKey.set(k, {
                    eventCount: 0,
                    upcomingEventsCount: 0,
                    bookingsCount: 0,
                    viewCount: 0,
                });
            }
            return statsByCatKey.get(k);
        };

        for (const ev of approvedEvents) {
            const isUpcoming = ev.date && new Date(ev.date) >= now;
            const bookings = Number(ev.bookingsCount) || 0;
            const views = Number(ev.viewCount) || 0;

            for (const catRef of ev.categories || []) {
                const key = typeof catRef === "object" && catRef?._id ? String(catRef._id) : String(catRef);
                const s = ensureStat(key);
                s.eventCount += 1;
                if (isUpcoming) s.upcomingEventsCount += 1;
                s.bookingsCount += bookings;
                s.viewCount += views;
            }
        }

        const curatedPriorityMap = new Map(
            CURATED_SINGLE_TYPE_CATEGORIES.map((c) => [c.slug, c.priority || 50])
        );

        const enrichedCategories = categories.map((cat) => {
            const byId = statsByCatKey.get(String(cat._id).toLowerCase());
            const bySlug = statsByCatKey.get(String(cat.slug || "").toLowerCase());
            const byName = statsByCatKey.get(String(cat.name || "").toLowerCase());

            const eventCount = (byId?.eventCount || 0) + (bySlug?.eventCount || 0) + (byName?.eventCount || 0);
            const upcomingEventsCount =
                (byId?.upcomingEventsCount || 0) +
                (bySlug?.upcomingEventsCount || 0) +
                (byName?.upcomingEventsCount || 0);
            const bookingsCount =
                (byId?.bookingsCount || 0) + (bySlug?.bookingsCount || 0) + (byName?.bookingsCount || 0);
            const viewCount = (byId?.viewCount || 0) + (bySlug?.viewCount || 0) + (byName?.viewCount || 0);

            const basePriority = cat.priority || curatedPriorityMap.get(cat.slug) || 50;
            // Best Criteria Score:
            // Prioritizes active upcoming events, total events, bookings, and views, with curated priority tie-breaker
            const popularityScore =
                upcomingEventsCount * 25 +
                eventCount * 12 +
                bookingsCount * 5 +
                viewCount * 1 +
                basePriority;

            return {
                ...cat,
                scope: cat.scope || "global",
                approvalStatus: cat.approvalStatus || "approved",
                priority: basePriority,
                eventCount,
                upcomingEventsCount,
                bookingsCount,
                viewCount,
                popularityScore,
            };
        });

        // Sort by best criteria score descending (with alphabetical tie-breaker)
        enrichedCategories.sort((a, b) => {
            if (b.popularityScore !== a.popularityScore) {
                return b.popularityScore - a.popularityScore;
            }
            return String(a.name).localeCompare(String(b.name));
        });

        return res.status(200).json(
            new ApiResponse(
                200,
                { categories: enrichedCategories, count: enrichedCategories.length },
                "Categories fetched successfully"
            )
        );
    } catch (error) {
        next(error);
    }
};

/**
 * @desc    Review a custom category submitted by an organizer (Approve Globally or Keep Scoped to Organizer/Event)
 * @route   PATCH /api/categories/:id/review
 * @access  Admin
 */
export const reviewCategoryScope = async (req, res, next) => {
    try {
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
            throw new ApiError(400, "Invalid category ID");
        }
        const { decision = "approve_global", scope = "organizer" } = req.body;
        const category = await Category.findById(req.params.id);

        if (!category) {
            throw new ApiError(404, "Category not found");
        }

        if (decision === "approve_global") {
            category.scope = "global";
            category.approvalStatus = "approved";
            category.isActive = true;
        } else {
            // Keep available only for that organizer or that event
            category.scope = scope === "event" ? "event" : "organizer";
            category.approvalStatus = "rejected";
        }

        await category.save();

        if (category.ownerOrganizer) {
            sendNotification({
                recipient: category.ownerOrganizer,
                sender: req.user._id,
                type: "category_reviewed",
                title:
                    decision === "approve_global"
                        ? "Custom Category Approved Globally!"
                        : "Custom Category Scope Updated",
                message:
                    decision === "approve_global"
                        ? `Your custom category "${category.name}" has been approved by an administrator and is now available globally across Frontrow.`
                        : `Your custom category "${category.name}" will remain private to your ${category.scope === "event" ? "event" : "organizer account"}.`,
                data: { categoryId: category._id, scope: category.scope, approvalStatus: category.approvalStatus },
            }).catch(() => {});
        }

        return res.status(200).json(
            new ApiResponse(
                200,
                category,
                decision === "approve_global"
                    ? `Category "${category.name}" approved for global availability`
                    : `Category "${category.name}" kept scoped to ${category.scope}`
            )
        );
    } catch (error) {
        next(error);
    }
};

/**
 * @desc    Get single category by ID
 * @route   GET /api/categories/:id
 * @access  Public
 */
export const getCategoryById = async (req, res, next) => {
    try {
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
            throw new ApiError(400, "Invalid category ID");
        }

        const category = await Category.findById(req.params.id).select("-__v");

        if (!category) {
            throw new ApiError(404, "Category not found");
        }

        const isAdmin =
            req.user?.role === "headAdmin" ||
            (req.user ? await checkUserPermission(req.user, "categories_manage") : false);

        if (!isAdmin) {
            if (!category.isActive) {
                throw new ApiError(404, "Category not found");
            }
            const isPublicGlobal =
                !category.scope ||
                (category.scope === "global" && category.approvalStatus === "approved");
            const isOwner =
                Boolean(req.user?._id && category.ownerOrganizer && String(category.ownerOrganizer) === String(req.user._id));

            if (!isPublicGlobal && !isOwner) {
                throw new ApiError(403, "You are not authorized to view this private category");
            }
        }

        return res.status(200).json(new ApiResponse(200, category, "Category fetched successfully"));
    } catch (error) {
        next(error);
    }
};

/**
 * @desc    Update category
 * @route   PUT /api/categories/:id
 * @access  Admin
 */
export const updateCategory = async (req, res, next) => {
    try {
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
            throw new ApiError(400, "Invalid category ID");
        }

        const { name, description, icon, scope, approvalStatus } = req.body;

        const category = await Category.findById(req.params.id);

        if (!category) {
            throw new ApiError(404, "Category not found");
        }

        if (name) {
            const check = validateSingleTypeCategoryName(name);
            if (!check.isValid) {
                throw new ApiError(400, check.error);
            }
            category.name = check.normalized;
            category.slug = check.slug;
        }
        if (description !== undefined) category.description = description;
        if (icon !== undefined) category.icon = icon;
        if (scope && ["global", "organizer", "event"].includes(scope)) category.scope = scope;
        if (approvalStatus && ["approved", "pending", "rejected"].includes(approvalStatus)) {
            category.approvalStatus = approvalStatus;
        }

        await category.save();

        return res.status(200).json(new ApiResponse(200, category, "Category updated successfully"));
    } catch (error) {
        next(error);
    }
};

/**
 * @desc    Delete category
 * @route   DELETE /api/categories/:id
 * @access  Admin
 */
export const deleteCategory = async (req, res, next) => {
    try {
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
            throw new ApiError(400, "Invalid category ID");
        }

        const category = await Category.findByIdAndDelete(req.params.id);

        if (!category) {
            throw new ApiError(404, "Category not found");
        }

        return res.status(200).json(new ApiResponse(200, null, "Category deleted successfully"));
    } catch (error) {
        next(error);
    }
};
