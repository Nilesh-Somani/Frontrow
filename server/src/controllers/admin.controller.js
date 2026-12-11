import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import Event from "../models/Event.js";
import User from "../models/User.js";
import Booking from "../models/Booking.js";
import Category from "../models/Category.js";
import RolePermission from "../models/RolePermission.js";
import AuditLog from "../models/AuditLog.js";
import ErrorLog from "../models/ErrorLog.js";
import {
    getOrCreatePlatformSettings,
    updatePlatformSettings as persistPlatformSettings,
} from "../models/PlatformSettings.js";
import { getAvailableRazorpayModes } from "../config/razorpay.js";
import { getAvailableStripeModes } from "../config/stripe.js";
import { getOAuthConfig } from "./oauth.controller.js";
import { previewLogCleanup, executeLogCleanup } from "../services/logCleanup.service.js";
import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { sendNotification } from "../services/notification.service.js";
import { convertAmount } from "../services/currency.service.js";
import sendEmail from "../utils/sendEmail.js";
import {
    PERMISSION_DOMAINS,
    DEFAULT_ROLE_PERMISSIONS,
    getDefaultPermissionsForRole,
    getPendingOrganizerPermissions,
    buildBaseFalsePermissions,
    sanitizePermissionsPayload,
} from "../config/permissions.js";
import { getEffectiveUserPermissions } from "../middleware/permission.middleware.js";
import { validateUsername, normalizeUsername } from "../utils/usernameValidation.js";
import { validatePreferences } from "../utils/preferenceValidation.js";

/**
 * Role hierarchy ranks (higher number = higher authority)
 */
export const ROLE_RANKS = {
    headAdmin: 3,
    admin: 2,
    organizer: 1,
    user: 0,
};

function applySuspensionState(user, { suspend, reason, adminId, adminNote, now = new Date() }) {
    const currentSec = user.security?.toObject ? user.security.toObject() : (user.security || {});
    const currentAppeal = currentSec.suspensionAppeal || {};

    if (suspend) {
        const cleanReason =
            typeof reason === "string" && reason.trim()
                ? reason.trim().slice(0, 500)
                : "Suspended by administrator";

        user.security = {
            ...currentSec,
            accountDeleted: true,
            deletedAt: now,
            suspendedAt: now,
            suspendedBy: adminId || null,
            suspensionReason: cleanReason,
            suspensionAppeal: {
                status: "none",
                message: "",
                submittedAt: null,
                reviewedAt: null,
                reviewedBy: null,
                adminNote: "",
            },
        };

        if (Array.isArray(user.sessions)) {
            user.sessions.forEach((s) => {
                s.isRevoked = true;
            });
            user.markModified("sessions");
        }
    } else {
        const nextAppeal =
            currentAppeal.status === "pending"
                ? {
                      ...currentAppeal,
                      status: "approved",
                      reviewedAt: now,
                      reviewedBy: adminId || null,
                      adminNote:
                          typeof adminNote === "string"
                              ? adminNote.trim().slice(0, 500)
                              : currentAppeal.adminNote || "",
                  }
                : currentAppeal;

        user.security = {
            ...currentSec,
            accountDeleted: false,
            deletedAt: null,
            suspensionReason: "",
            suspendedAt: null,
            suspendedBy: null,
            suspensionAppeal: nextAppeal,
        };
    }

    user.markModified("security");
}

function sendSuspensionStatusEmailNonBlocking(user, { suspended, reason = "", adminNote = "" }) {
    if (!user?.email) return;
    const firstName = user.profile?.firstName || "there";
    if (suspended) {
        const cleanReason = reason || "Suspended by administrator";
        const subject = "Your Frontrow account has been suspended";
        const text = [
            `Hi ${firstName},`,
            "",
            "Your Frontrow account has been suspended by an administrator.",
            `Reason: ${cleanReason}`,
            "",
            "If you believe this was in error, you can sign in to view your suspension details and submit a recovery appeal.",
        ].join("\n");
        const html = `
            <div style="font-family: Arial, sans-serif; max-width: 520px; margin: 0 auto; color: #111827;">
                <h2 style="color: #dc2626;">Account Suspended</h2>
                <p>Hi ${firstName},</p>
                <p>Your Frontrow account has been suspended by an administrator.</p>
                <div style="margin: 16px 0; padding: 12px 16px; background: #fef2f2; border: 1px solid #fecaca; border-radius: 8px; color: #7f1d1d;">
                    <strong>Reason:</strong> ${cleanReason}
                </div>
                <p style="font-size: 13px; color: #4b5563;">If you believe this was a mistake, attempt to sign in to submit an account recovery appeal.</p>
            </div>
        `;
        sendEmail(user.email, subject, text, { html }).catch(() => {});
    } else {
        const subject = "Your Frontrow account has been restored";
        const text = [
            `Hi ${firstName},`,
            "",
            "Good news! Your Frontrow account suspension has been lifted and your account is now active again.",
            ...(adminNote ? [`Administrator note: ${adminNote}`] : []),
            "",
            "You can now sign in normally.",
        ].join("\n");
        const html = `
            <div style="font-family: Arial, sans-serif; max-width: 520px; margin: 0 auto; color: #111827;">
                <h2 style="color: #059669;">Account Restored</h2>
                <p>Hi ${firstName},</p>
                <p>Your Frontrow account has been restored and is active again.</p>
                ${adminNote ? `<p style="padding: 12px; background: #ecfdf5; border: 1px solid #a7f3d0; border-radius: 8px;"><strong>Administrator note:</strong> ${adminNote}</p>` : ""}
                <p style="font-size: 13px; color: #4b5563;">You can now sign in to your account.</p>
            </div>
        `;
        sendEmail(user.email, subject, text, { html }).catch(() => {});
    }
}

/**
 * =========================================================
 * ADMIN: EVENT MODERATION
 * =========================================================
 */

export const getAllEvents = async (req, res, next) => {
    try {
        let { page = 1, limit = 10, search, status, category, organizer, organizerName, sortBy = "date" } = req.query;
        page = Math.max(1, Number(page) || 1);
        limit = Math.min(100, Math.max(1, Number(limit) || 10));

        const filter = { isDeleted: false };
        if (search && search.trim()) {
            const escaped = search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
            filter.title = { $regex: escaped, $options: "i" };
        }
        if (status && status !== "all") {
            filter.approvalStatus = status;
        }
        if (category) {
            if (mongoose.Types.ObjectId.isValid(category)) {
                filter.categories = new mongoose.Types.ObjectId(category);
            } else {
                const matchedCats = await Category.find({
                    $or: [{ slug: category }, { name: category }],
                }).select("_id");
                filter.categories = { $in: matchedCats.map((c) => c._id) };
            }
        }

        const orgFilterInput = String(organizerName || organizer || "").trim();
        if (orgFilterInput && orgFilterInput !== "all") {
            if (mongoose.Types.ObjectId.isValid(orgFilterInput)) {
                filter.organizer = new mongoose.Types.ObjectId(orgFilterInput);
            } else {
                const escapedOrg = orgFilterInput.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
                const orgRegex = new RegExp(escapedOrg, "i");
                const matchedUsers = await User.find({
                    $or: [
                        { "profile.firstName": orgRegex },
                        { "profile.lastName": orgRegex },
                        { email: orgRegex },
                        { "organizerProfile.businessInfo.businessName": orgRegex },
                    ],
                })
                    .select("_id")
                    .lean();
                const matchedIds = matchedUsers.map((u) => u._id);
                filter.$and = [
                    ...(filter.$and || []),
                    {
                        $or: [
                            ...(matchedIds.length > 0 ? [{ organizer: { $in: matchedIds } }] : []),
                            { "organizerSnapshot.name": orgRegex },
                        ],
                    },
                ];
            }
        }

        let events = [];
        if (sortBy === "bookings" || sortBy === "revenue") {
            const aggPipeline = [
                { $match: filter },
                {
                    $addFields: {
                        __bookingsSort: {
                            $ifNull: [
                                "$bookingsCount",
                                { $sum: { $map: { input: { $ifNull: ["$tickets", []] }, as: "t", in: { $ifNull: ["$$t.sold", 0] } } } },
                            ],
                        },
                        __revenueSort: {
                            $sum: {
                                $map: {
                                    input: { $ifNull: ["$tickets", []] },
                                    as: "t",
                                    in: {
                                        $multiply: [
                                            { $ifNull: ["$$t.price", 0] },
                                            { $ifNull: ["$$t.sold", 0] },
                                        ],
                                    },
                                },
                            },
                        },
                    },
                },
                {
                    $sort:
                        sortBy === "revenue"
                            ? { __revenueSort: -1, createdAt: -1 }
                            : { __bookingsSort: -1, createdAt: -1 },
                },
                { $skip: (page - 1) * limit },
                { $limit: limit },
            ];
            const aggResults = await Event.aggregate(aggPipeline);
            events = await Event.populate(aggResults, [
                { path: "organizer", select: "profile.firstName profile.lastName email role" },
                { path: "categories", select: "name slug scope approvalStatus ownerOrganizer" },
            ]);
        } else {
            const sortOrder =
                sortBy === "oldest"
                    ? { date: 1, createdAt: 1 }
                    : sortBy === "newest"
                    ? { createdAt: -1 }
                    : { date: -1, createdAt: -1 };
            events = await Event.find(filter)
                .populate("organizer", "profile.firstName profile.lastName email role")
                .populate("categories", "name slug scope approvalStatus ownerOrganizer")
                .sort(sortOrder)
                .skip((page - 1) * limit)
                .limit(limit);
        }

        const [total, pendingCount, approvedCount, rejectedCount, allActiveCategories, distinctOrganizerIds] = await Promise.all([
            Event.countDocuments(filter),
            Event.countDocuments({ isDeleted: false, approvalStatus: "pending" }),
            Event.countDocuments({ isDeleted: false, approvalStatus: "approved" }),
            Event.countDocuments({ isDeleted: false, approvalStatus: "rejected" }),
            Category.find({ isActive: true })
                .select("_id name slug scope approvalStatus")
                .sort({ name: 1 })
                .lean(),
            Event.distinct("organizer", { isDeleted: false }),
        ]);

        const organizerDocs = distinctOrganizerIds.length
            ? await User.find({ _id: { $in: distinctOrganizerIds } })
                  .select("_id profile.firstName profile.lastName email organizerProfile.businessInfo.businessName")
                  .sort({ "profile.firstName": 1 })
                  .lean()
            : [];

        const organizersList = organizerDocs.map((u) => {
            const personName = `${u.profile?.firstName || ""} ${u.profile?.lastName || ""}`.trim();
            const bizName = u.organizerProfile?.businessInfo?.businessName || "";
            const label = bizName && personName
                ? `${personName} (${bizName})`
                : bizName || personName || u.email || "Organizer";
            return {
                _id: u._id,
                name: personName,
                businessName: bizName,
                email: u.email,
                label,
            };
        });

        const pageCount = Math.ceil(total / limit) || 1;

        return res.status(200).json(
            new ApiResponse(
                200,
                {
                    events,
                    pagination: { total, page, pageCount, limit },
                    stats: {
                        total: pendingCount + approvedCount + rejectedCount,
                        pending: pendingCount,
                        approved: approvedCount,
                        rejected: rejectedCount,
                    },
                    categoriesList: allActiveCategories,
                    organizersList,
                },
                "All events fetched successfully"
            )
        );
    } catch (error) {
        next(error);
    }
};

export const bulkModerateEvents = async (req, res, next) => {
    try {
        const { eventIds = [], action, reason } = req.body || {};
        if (!Array.isArray(eventIds) || eventIds.length === 0) {
            throw new ApiError(400, "At least one event ID is required for bulk moderation");
        }
        if (action !== "approve" && action !== "reject") {
            throw new ApiError(400, "Invalid bulk action. Must be 'approve' or 'reject'");
        }

        const validIds = eventIds
            .filter((id) => mongoose.Types.ObjectId.isValid(id))
            .map((id) => new mongoose.Types.ObjectId(id));

        if (validIds.length === 0) {
            throw new ApiError(400, "No valid event IDs provided");
        }

        const targetEvents = await Event.find({ _id: { $in: validIds }, isDeleted: false });
        const rejectionMsg = (reason || "").trim() || "Event does not meet platform guidelines.";
        const updatedEvents = [];

        for (const event of targetEvents) {
            if (action === "approve" && event.approvalStatus !== "approved") {
                event.approvalStatus = "approved";
                event.approvedAt = new Date();
                event.rejectionMessage = undefined;
                await event.save();
                updatedEvents.push(event);
                sendNotification({
                    recipient: event.organizer,
                    sender: req.user._id,
                    type: "event_approved",
                    title: "Event Approved!",
                    message: `Congratulations! Your event "${event.title}" has been approved and is now live.`,
                    data: { eventId: event._id, slug: event.slug, title: event.title },
                }).catch(() => {});
            } else if (action === "reject" && event.approvalStatus !== "rejected") {
                event.approvalStatus = "rejected";
                event.rejectionMessage = rejectionMsg;
                await event.save();
                updatedEvents.push(event);
                sendNotification({
                    recipient: event.organizer,
                    sender: req.user._id,
                    type: "event_rejected",
                    title: "Event Submission Update",
                    message: `Your event "${event.title}" was rejected. Reason: ${rejectionMsg}`,
                    data: { eventId: event._id, title: event.title, reason: rejectionMsg },
                }).catch(() => {});
            }
        }

        return res.status(200).json(
            new ApiResponse(
                200,
                {
                    updatedCount: updatedEvents.length,
                    action,
                    events: updatedEvents,
                },
                `Bulk ${action} completed for ${updatedEvents.length} event(s)`
            )
        );
    } catch (error) {
        next(error);
    }
};

export const approveEvent = async (req, res, next) => {
    try {
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
            throw new ApiError(400, "Invalid event ID");
        }
        const event = await Event.findById(req.params.id);

        if (!event || event.isDeleted) {
            throw new ApiError(404, "Event not found");
        }

        if (event.approvalStatus === "approved") {
            throw new ApiError(400, "Event is already approved");
        }

        event.approvalStatus = "approved";
        event.approvedAt = new Date();
        event.rejectionMessage = undefined;

        await event.save();

        // If admin opted to promote any pending custom categories on this event to global availability
        if (req.body?.approveCategoriesGlobally === true && Array.isArray(event.categories) && event.categories.length > 0) {
            await Category.updateMany(
                { _id: { $in: event.categories }, approvalStatus: "pending" },
                { $set: { scope: "global", approvalStatus: "approved" } }
            );
        } else if (req.body?.approveCategoriesGlobally === false && Array.isArray(event.categories) && event.categories.length > 0) {
            await Category.updateMany(
                { _id: { $in: event.categories }, approvalStatus: "pending" },
                { $set: { scope: "event", approvalStatus: "rejected", scopedEvent: event._id } }
            );
        }

        // Send real-time notification to organizer
        await sendNotification({
            recipient: event.organizer,
            sender: req.user._id,
            type: "event_approved",
            title: "Event Approved!",
            message: `Congratulations! Your event "${event.title}" has been approved and is now live.`,
            data: { eventId: event._id, slug: event.slug, title: event.title },
        });

        return res.status(200).json(
            new ApiResponse(200, { event }, "Event approved successfully")
        );
    } catch (error) {
        next(error);
    }
};

export const rejectEvent = async (req, res, next) => {
    try {
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
            throw new ApiError(400, "Invalid event ID");
        }
        const { reason } = req.body;
        const rejectionMsg = (reason || req.body.message || "").trim();

        if (!rejectionMsg) {
            throw new ApiError(400, "Rejection reason is required");
        }

        const event = await Event.findById(req.params.id);

        if (!event || event.isDeleted) {
            throw new ApiError(404, "Event not found");
        }

        if (event.approvalStatus === "rejected") {
            throw new ApiError(400, "Event is already rejected");
        }

        event.approvalStatus = "rejected";
        event.rejectionMessage = rejectionMsg;

        await event.save();

        // Send real-time notification to organizer
        await sendNotification({
            recipient: event.organizer,
            sender: req.user._id,
            type: "event_rejected",
            title: "Event Submission Update",
            message: `Your event "${event.title}" was rejected. Reason: ${rejectionMsg}`,
            data: { eventId: event._id, title: event.title, reason: rejectionMsg },
        });

        return res.status(200).json(
            new ApiResponse(200, { event }, "Event rejected successfully")
        );
    } catch (error) {
        next(error);
    }
};

/**
 * =========================================================
 * ADMIN: USER MANAGEMENT
 * =========================================================
 */

export const getAllUsers = async (req, res, next) => {
    try {
        let { page = 1, limit = 10, search, role, profileStatus, status, sortBy = "newest" } = req.query;
        page = Math.max(1, Number(page) || 1);
        limit = Math.min(100, Math.max(1, Number(limit) || 10));

        const filter = {};
        if (search && search.trim()) {
            const escaped = search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
            const regex = new RegExp(escaped, "i");
            filter.$or = [
                { email: regex },
                { userId: regex },
                { "profile.firstName": regex },
                { "profile.lastName": regex },
            ];
        }
        if (role && role !== "all") {
            filter.role = role;
        }
        if (profileStatus) {
            filter.profileStatus = profileStatus;
        }
        if (status === "deleted") {
            filter["security.accountDeleted"] = true;
        } else if (status === "active") {
            filter["security.accountDeleted"] = { $ne: true };
        }

        const sortOrder =
            sortBy === "oldest"
                ? { createdAt: 1 }
                : sortBy === "name"
                ? { "profile.firstName": 1, "profile.lastName": 1, email: 1 }
                : { createdAt: -1 };

        const [users, total, activeCount, deletedCount] = await Promise.all([
            User.find(filter)
                .select("-password")
                .sort(sortOrder)
                .skip((page - 1) * limit)
                .limit(limit),
            User.countDocuments(filter),
            User.countDocuments({ "security.accountDeleted": { $ne: true } }),
            User.countDocuments({ "security.accountDeleted": true }),
        ]);

        const pageCount = Math.ceil(total / limit) || 1;

        return res.status(200).json(
            new ApiResponse(
                200,
                {
                    users,
                    pagination: { total, page, pageCount, limit },
                    stats: {
                        total: activeCount + deletedCount,
                        active: activeCount,
                        deleted: deletedCount,
                    },
                },
                "Users fetched successfully"
            )
        );
    } catch (error) {
        next(error);
    }
};

export const bulkUpdateUsers = async (req, res, next) => {
    try {
        const { userIds = [], action, reason } = req.body || {};
        if (!Array.isArray(userIds) || userIds.length === 0) {
            throw new ApiError(400, "At least one user ID is required for bulk update");
        }
        if (action !== "suspend" && action !== "restore") {
            throw new ApiError(400, "Invalid bulk action. Must be 'suspend' or 'restore'");
        }

        const validIds = userIds
            .filter((id) => mongoose.Types.ObjectId.isValid(id))
            .map((id) => new mongoose.Types.ObjectId(id));

        if (validIds.length === 0) {
            throw new ApiError(400, "No valid user IDs provided");
        }

        const callerRank = ROLE_RANKS[req.user.role] ?? 0;
        const targets = await User.find({ _id: { $in: validIds } });
        const updatedUsers = [];
        let skippedCount = 0;
        const now = new Date();
        const shouldSuspend = action === "suspend";

        for (const target of targets) {
            const isSelf = String(target._id) === String(req.user._id);
            const targetRank = ROLE_RANKS[target.role] ?? 0;
            if (isSelf || target.role === "headAdmin" || callerRank <= targetRank) {
                skippedCount += 1;
                continue;
            }

            applySuspensionState(target, {
                suspend: shouldSuspend,
                reason,
                adminId: req.user._id,
                now,
            });
            await target.save();
            sendSuspensionStatusEmailNonBlocking(target, {
                suspended: shouldSuspend,
                reason: target.security?.suspensionReason,
            });
            const safeObj = target.toObject();
            delete safeObj.password;
            updatedUsers.push(safeObj);
        }

        if (updatedUsers.length > 0) {
            AuditLog.create({
                userId: req.user._id,
                action: "ADMIN_ACTION",
                resource: "User",
                description: `Bulk ${action} applied to ${updatedUsers.length} user(s)`,
                details: {
                    actor: req.user.email || String(req.user._id),
                    action,
                    count: String(updatedUsers.length),
                    ...(shouldSuspend && reason ? { reason: String(reason).trim().slice(0, 500) } : {}),
                },
                ipAddress: req.ip || req.connection?.remoteAddress,
                userAgent: typeof req.get === "function" ? req.get("user-agent") : "unknown",
                statusCode: 200,
                success: true,
            }).catch(() => {});
        }

        return res.status(200).json(
            new ApiResponse(
                200,
                {
                    updatedCount: updatedUsers.length,
                    skippedCount,
                    action,
                    users: updatedUsers,
                },
                `Bulk ${action} completed for ${updatedUsers.length} user(s)`
            )
        );
    } catch (error) {
        next(error);
    }
};

export const createAdminAccount = async (req, res, next) => {
    try {
        if (req.user.role !== "headAdmin") {
            throw new ApiError(403, "Only Head Admin can create Admin accounts");
        }

        const {
            firstName,
            middleName,
            lastName,
            email,
            userId,
            password,
            role = "admin",
            permissions = {},
        } = req.body || {};

        if (role !== "admin") {
            throw new ApiError(400, "Account role must be 'admin'");
        }

        if (!firstName?.trim() || !lastName?.trim() || !email?.trim() || !userId?.trim() || !password) {
            throw new ApiError(400, "First name, last name, email, userId, and password are required");
        }

        if (String(password).length < 8) {
            throw new ApiError(400, "Password must be at least 8 characters long");
        }

        const cleanEmail = String(email).trim().toLowerCase();
        const cleanUserId = normalizeUsername(userId);
        const usernameVal = validateUsername(cleanUserId);
        if (!usernameVal.isValid) {
            throw new ApiError(400, usernameVal.error);
        }

        const exists = await User.findOne({
            $or: [{ email: cleanEmail }, { userId: cleanUserId }],
        });
        if (exists) {
            if (exists.userId === cleanUserId) {
                throw new ApiError(409, "User ID is already taken");
            }
            throw new ApiError(409, "Email is already registered");
        }

        // Only the permissions explicitly granted by Head Admin apply (all others explicitly false)
        const explicitPermissions = sanitizePermissionsPayload(
            permissions,
            buildBaseFalsePermissions()
        );

        const hashedPassword = await bcrypt.hash(password, 10);

        const created = await User.create({
            email: cleanEmail,
            userId: cleanUserId,
            password: hashedPassword,
            role,
            permissions: explicitPermissions,
            profileStatus: "completed",
            profile: {
                firstName: firstName.trim(),
                middleName: middleName ? middleName.trim() : undefined,
                lastName: lastName.trim(),
            },
        });

        await AuditLog.create({
            userId: req.user._id,
            action: "ADMIN_ACTION",
            resource: "User",
            resourceId: created._id,
            details: {
                actor: req.user.email || String(req.user._id),
                createdAdminEmail: created.email,
                createdRole: role,
            },
            ipAddress: req.ip || req.connection?.remoteAddress,
            userAgent: req.get("user-agent") || "unknown",
            statusCode: 201,
            success: true,
        }).catch(() => {});

        const safeUser = created.toObject();
        delete safeUser.password;

        return res.status(201).json(
            new ApiResponse(201, { user: safeUser }, "Admin account created successfully")
        );
    } catch (error) {
        if (error.code === 11000) {
            return next(new ApiError(409, "Email or User ID already exists"));
        }
        next(error);
    }
};

export const updateUserSettingsByAdmin = async (req, res, next) => {
    try {
        const targetId = req.params.id;
        if (!mongoose.Types.ObjectId.isValid(targetId)) {
            throw new ApiError(400, "Invalid user ID");
        }
        const user = await User.findById(targetId);
        if (!user) {
            throw new ApiError(404, "User not found");
        }

        if (user.role === "headAdmin" && String(req.user._id) !== String(user._id)) {
            throw new ApiError(403, "Head Admin settings cannot be modified by another user");
        }

        const callerRank = ROLE_RANKS[req.user.role] ?? 0;
        const targetRank = ROLE_RANKS[user.role] ?? 0;
        if (
            String(req.user._id) !== String(user._id) &&
            req.user.role !== "headAdmin" &&
            callerRank <= targetRank
        ) {
            throw new ApiError(403, "You cannot modify settings of accounts with equal or higher authority");
        }

        const { userId, preferences, notifications } = req.body || {};

        if (userId !== undefined) {
            const usernameVal = validateUsername(userId);
            if (!usernameVal.isValid) {
                throw new ApiError(400, usernameVal.error);
            }
            const normalized = usernameVal.normalized;
            if (normalized !== user.userId && (await User.exists({ userId: normalized, _id: { $ne: user._id } }))) {
                throw new ApiError(409, "User ID is already taken");
            }
            user.userId = normalized;
        }

        if (!user.settings) user.settings = {};

        if (preferences) {
            const val = validatePreferences(preferences);
            if (!val.isValid) {
                throw new ApiError(400, val.errors.join("; "));
            }
            user.settings.preferences = {
                ...(user.settings.preferences || {}),
                ...(preferences.language ? { language: preferences.language.trim() } : {}),
                ...(preferences.currency ? { currency: preferences.currency.trim().toUpperCase() } : {}),
                ...(preferences.timezone ? { timezone: preferences.timezone.trim() } : {}),
                ...(preferences.theme ? { theme: preferences.theme.trim().toLowerCase() } : {}),
                ...(preferences.dateFormat ? { dateFormat: preferences.dateFormat.trim() } : {}),
            };
            user.markModified("settings.preferences");
        }

        if (notifications && typeof notifications === "object") {
            user.settings.notifications = {
                ...(user.settings.notifications || {}),
                ...notifications,
            };
            user.markModified("settings.notifications");
        }

        user.markModified("settings");
        await user.save();

        const safeUser = user.toObject();
        delete safeUser.password;

        return res.status(200).json(
            new ApiResponse(200, { user: safeUser }, "User settings updated successfully")
        );
    } catch (error) {
        next(error);
    }
};

export const updateUserRole = async (req, res, next) => {
    try {
        const { role } = req.body;
        if (!["user", "organizer", "admin"].includes(role)) {
            throw new ApiError(400, "Invalid role specified");
        }

        const targetId = req.params.id;
        if (!mongoose.Types.ObjectId.isValid(targetId)) {
            throw new ApiError(400, "Invalid user ID");
        }

        // 1. Prevent editing yourself through User Management
        if (req.user._id.toString() === targetId) {
            throw new ApiError(403, "You cannot modify your own role from User Management");
        }

        const user = await User.findById(targetId);
        if (!user) {
            throw new ApiError(404, "User not found");
        }

        // 2. Head Admin cannot be modified or demoted
        if (user.role === "headAdmin") {
            throw new ApiError(403, "Head Admin accounts cannot be modified or demoted");
        }

        // 3. Admin accounts can only be assigned by Head Admin
        if (role === "admin" && req.user.role !== "headAdmin") {
            throw new ApiError(403, "Only Head Admin can assign Admin role");
        }

        const callerRank = ROLE_RANKS[req.user.role] ?? 0;
        const targetRank = ROLE_RANKS[user.role] ?? 0;
        const newRoleRank = ROLE_RANKS[role] ?? 0;

        // 4. Caller cannot manage accounts with equal or higher authority
        if (callerRank <= targetRank) {
            throw new ApiError(403, "You cannot modify accounts with equal or higher authority");
        }

        // 5. Privilege escalation check: cannot grant a role equal to or higher than caller's own
        if (callerRank <= newRoleRank && req.user.role !== "headAdmin") {
            throw new ApiError(403, "You cannot assign a role equal to or higher than your own");
        }

        // 6. Prevent demoting the last admin
        if (user.role === "admin" && role !== "admin") {
            const adminCount = await User.countDocuments({ role: { $in: ["admin", "headAdmin"] } });
            if (adminCount <= 1) {
                throw new ApiError(400, "Cannot change role of the only administrator");
            }
        }

        user.role = role;
        if (role === "user") {
            user.permissions = {};
        } else if (role === "organizer") {
            user.permissions =
                user.organizerProfile?.status === "approved"
                    ? getDefaultPermissionsForRole("organizer")
                    : getPendingOrganizerPermissions();
        } else {
            user.permissions = getDefaultPermissionsForRole(role);
        }
        user.markModified("permissions");
        await user.save();

        await sendNotification({
            recipient: user._id,
            sender: req.user._id,
            type: "system",
            title: "Role Updated",
            message: `Your account role has been updated to "${role}".`,
            data: { role },
        });

        const safeUser = user.toObject();
        delete safeUser.password;

        return res.status(200).json(
            new ApiResponse(200, { user: safeUser }, "User role updated successfully")
        );
    } catch (error) {
        next(error);
    }
};

export const toggleUserSuspension = async (req, res, next) => {
    try {
        const targetId = req.params.id;
        if (!mongoose.Types.ObjectId.isValid(targetId)) {
            throw new ApiError(400, "Invalid user ID");
        }

        // 1. Prevent suspending yourself
        if (req.user._id.toString() === targetId) {
            throw new ApiError(403, "You cannot suspend or delete your own account");
        }

        const user = await User.findById(targetId);
        if (!user) {
            throw new ApiError(404, "User not found");
        }

        // 2. Head Admin cannot be suspended or deleted
        if (user.role === "headAdmin") {
            throw new ApiError(403, "Head Admin accounts cannot be suspended or deleted");
        }

        const callerRank = ROLE_RANKS[req.user.role] ?? 0;
        const targetRank = ROLE_RANKS[user.role] ?? 0;

        // 3. Caller cannot manage accounts with equal or higher authority
        if (callerRank <= targetRank) {
            throw new ApiError(403, "You cannot suspend accounts with equal or higher authority");
        }

        const isCurrentlyDeleted = Boolean(user.security?.accountDeleted);
        const shouldSuspend = !isCurrentlyDeleted;
        const now = new Date();
        const reason = req.body?.reason;

        applySuspensionState(user, {
            suspend: shouldSuspend,
            reason,
            adminId: req.user._id,
            now,
        });

        await user.save();

        sendSuspensionStatusEmailNonBlocking(user, {
            suspended: shouldSuspend,
            reason: user.security?.suspensionReason,
        });

        AuditLog.create({
            userId: req.user._id,
            action: "ADMIN_ACTION",
            resource: "User",
            resourceId: user._id,
            description: `${shouldSuspend ? "Suspended" : "Restored"} user account (${user.email})`,
            details: {
                actor: req.user.email || String(req.user._id),
                targetUserId: String(user._id),
                targetEmail: user.email,
                suspended: String(shouldSuspend),
                ...(shouldSuspend ? { reason: user.security?.suspensionReason || "" } : {}),
            },
            ipAddress: req.ip || req.connection?.remoteAddress,
            userAgent: typeof req.get === "function" ? req.get("user-agent") : "unknown",
            statusCode: 200,
            success: true,
        }).catch(() => {});

        const safeUser = user.toObject();
        delete safeUser.password;

        return res.status(200).json(
            new ApiResponse(
                200,
                { user: safeUser },
                `User account ${shouldSuspend ? "suspended" : "reactivated"} successfully`
            )
        );
    } catch (error) {
        next(error);
    }
};

export const getSuspensionAppeals = async (req, res, next) => {
    try {
        const rawStatus = String(req.query?.status || "").trim().toLowerCase();
        const allowedStatuses = ["pending", "approved", "rejected"];
        const statusFilter = allowedStatuses.includes(rawStatus)
            ? rawStatus
            : { $in: allowedStatuses };

        const [appeals, pendingCount, approvedCount, rejectedCount] = await Promise.all([
            User.find({ "security.suspensionAppeal.status": statusFilter })
                .select("-password")
                .sort({ "security.suspensionAppeal.submittedAt": -1, updatedAt: -1 })
                .lean(),
            User.countDocuments({ "security.suspensionAppeal.status": "pending" }),
            User.countDocuments({ "security.suspensionAppeal.status": "approved" }),
            User.countDocuments({ "security.suspensionAppeal.status": "rejected" }),
        ]);

        return res.status(200).json(
            new ApiResponse(
                200,
                {
                    appeals,
                    counts: {
                        pending: pendingCount,
                        approved: approvedCount,
                        rejected: rejectedCount,
                        total: pendingCount + approvedCount + rejectedCount,
                    },
                },
                "Suspension appeals fetched successfully"
            )
        );
    } catch (error) {
        next(error);
    }
};

export const reviewSuspensionAppeal = async (req, res, next) => {
    try {
        const targetId = req.params.id;
        if (!mongoose.Types.ObjectId.isValid(targetId)) {
            throw new ApiError(400, "Invalid user ID");
        }

        const { action, adminNote } = req.body || {};
        if (action !== "approve" && action !== "reject") {
            throw new ApiError(400, "Invalid appeal review action. Must be 'approve' or 'reject'");
        }

        if (req.user._id.toString() === targetId) {
            throw new ApiError(403, "You cannot review your own appeal");
        }

        const user = await User.findById(targetId);
        if (!user) {
            throw new ApiError(404, "User not found");
        }

        if (user.role === "headAdmin") {
            throw new ApiError(403, "Head Admin accounts cannot be modified");
        }

        const callerRank = ROLE_RANKS[req.user.role] ?? 0;
        const targetRank = ROLE_RANKS[user.role] ?? 0;
        if (callerRank <= targetRank) {
            throw new ApiError(403, "You cannot review appeals for accounts with equal or higher authority");
        }

        const currentAppeal = user.security?.suspensionAppeal || {};
        if ((!currentAppeal.status || currentAppeal.status === "none") && !user.security?.accountDeleted) {
            throw new ApiError(400, "No suspension appeal found for this user");
        }

        const cleanNote =
            typeof adminNote === "string" ? adminNote.trim().slice(0, 500) : "";
        const now = new Date();

        if (action === "approve") {
            applySuspensionState(user, {
                suspend: false,
                adminId: req.user._id,
                adminNote: cleanNote,
                now,
            });
            // Ensure appeal status is marked approved even if status wasn't "pending"
            user.security.suspensionAppeal = {
                ...(user.security.suspensionAppeal || {}),
                status: "approved",
                reviewedAt: now,
                reviewedBy: req.user._id,
                adminNote: cleanNote,
            };
            user.markModified("security");
            await user.save();

            sendSuspensionStatusEmailNonBlocking(user, {
                suspended: false,
                adminNote: cleanNote,
            });

            sendNotification({
                recipient: user._id,
                sender: req.user._id,
                type: "system",
                title: "Account Restored",
                message: cleanNote
                    ? `Your suspension appeal was approved. Note: ${cleanNote}`
                    : "Your suspension appeal was approved and your account has been restored.",
                data: { appealStatus: "approved", adminNote: cleanNote },
            }).catch(() => {});
        } else {
            const currentSec = user.security?.toObject ? user.security.toObject() : (user.security || {});
            user.security = {
                ...currentSec,
                suspensionAppeal: {
                    ...(currentSec.suspensionAppeal || {}),
                    status: "rejected",
                    reviewedAt: now,
                    reviewedBy: req.user._id,
                    adminNote: cleanNote,
                },
            };
            user.markModified("security");
            await user.save();

            if (user.email) {
                const firstName = user.profile?.firstName || "there";
                const subject = "Update on your Frontrow account appeal";
                const text = [
                    `Hi ${firstName},`,
                    "",
                    "Your account suspension appeal has been reviewed and was rejected.",
                    ...(cleanNote ? [`Administrator note: ${cleanNote}`] : []),
                    "",
                    "You may submit a follow-up appeal with additional context if needed.",
                ].join("\n");
                sendEmail(user.email, subject, text).catch(() => {});
            }
        }

        AuditLog.create({
            userId: req.user._id,
            action: "ADMIN_ACTION",
            resource: "User",
            resourceId: user._id,
            description: `${action === "approve" ? "Approved" : "Rejected"} suspension appeal for ${user.email}`,
            details: {
                actor: req.user.email || String(req.user._id),
                targetUserId: String(user._id),
                targetEmail: user.email,
                appealAction: action,
                adminNote: cleanNote,
            },
            ipAddress: req.ip || req.connection?.remoteAddress,
            userAgent: typeof req.get === "function" ? req.get("user-agent") : "unknown",
            statusCode: 200,
            success: true,
        }).catch(() => {});

        const safeUser = user.toObject();
        delete safeUser.password;

        return res.status(200).json(
            new ApiResponse(
                200,
                { user: safeUser },
                action === "approve"
                    ? "Appeal approved and user account restored"
                    : "Appeal rejected"
            )
        );
    } catch (error) {
        next(error);
    }
};

/**
 * =========================================================
 * ADMIN: ORGANIZER APPLICATIONS
 * =========================================================
 */

export const getOrganizerApplications = async (req, res, next) => {
    try {
        let { page = 1, limit = 50, status = "pending" } = req.query;
        page = Math.max(1, Number(page));
        limit = Math.min(100, Math.max(1, Number(limit)));

        const filter = status
            ? {
                  $or: [
                      { "organizerProfile.isCompleted": true, "organizerProfile.status": status },
                      { role: "organizer", "organizerProfile.status": status },
                  ],
              }
            : {
                  $or: [
                      { "organizerProfile.isCompleted": true },
                      { role: "organizer" },
                  ],
              };

        const applications = await User.find(filter)
            .select("-password")
            .sort({ updatedAt: -1 })
            .skip((page - 1) * limit)
            .limit(limit)
            .lean();

        const applicantIds = applications.map((a) => a._id);
        const customCategories = await Category.find({
            ownerOrganizer: { $in: applicantIds },
            scope: { $ne: "global" },
        })
            .select("name slug scope approvalStatus ownerOrganizer")
            .lean();

        const catsByOwner = new Map();
        for (const cat of customCategories) {
            const k = String(cat.ownerOrganizer);
            if (!catsByOwner.has(k)) catsByOwner.set(k, []);
            catsByOwner.get(k).push(cat);
        }

        const enrichedApplications = applications.map((app) => ({
            ...app,
            customCategories: catsByOwner.get(String(app._id)) || [],
        }));

        const total = await User.countDocuments(filter);
        const pageCount = Math.ceil(total / limit);

        return res.status(200).json(
            new ApiResponse(
                200,
                { applications: enrichedApplications, pagination: { total, page, pageCount, limit } },
                "Organizer applications fetched successfully"
            )
        );
    } catch (error) {
        next(error);
    }
};

export const approveOrganizerApplication = async (req, res, next) => {
    try {
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
            throw new ApiError(400, "Invalid applicant ID");
        }
        const user = await User.findById(req.params.id);
        if (!user) {
            throw new ApiError(404, "Applicant not found");
        }

        user.role = "organizer";
        user.permissions = getDefaultPermissionsForRole("organizer");
        user.markModified("permissions");
        if (user.organizerProfile) {
            user.organizerProfile.status = "approved";
        }
        await user.save();

        if (req.body?.approveCategoriesGlobally === true) {
            await Category.updateMany(
                { ownerOrganizer: user._id, approvalStatus: "pending" },
                { $set: { scope: "global", approvalStatus: "approved" } }
            );
        } else if (req.body?.approveCategoriesGlobally === false) {
            await Category.updateMany(
                { ownerOrganizer: user._id, approvalStatus: "pending" },
                { $set: { scope: "organizer", approvalStatus: "rejected" } }
            );
        }

        await sendNotification({
            recipient: user._id,
            sender: req.user._id,
            type: "organizer_approved",
            title: "Organizer Application Approved!",
            message: "Your application to become an event organizer has been approved. You can now create and manage events.",
            data: { status: "approved" },
        });

        const safeUser = user.toObject();
        delete safeUser.password;

        return res.status(200).json(
            new ApiResponse(200, { user: safeUser }, "Organizer application approved")
        );
    } catch (error) {
        next(error);
    }
};

export const rejectOrganizerApplication = async (req, res, next) => {
    try {
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
            throw new ApiError(400, "Invalid applicant ID");
        }
        const { message = "Application does not meet platform criteria" } = req.body;
        const user = await User.findById(req.params.id);
        if (!user) {
            throw new ApiError(404, "Applicant not found");
        }

        if (user.organizerProfile) {
            user.organizerProfile.status = "rejected";
        }
        await user.save();

        await sendNotification({
            recipient: user._id,
            sender: req.user._id,
            type: "organizer_rejected",
            title: "Organizer Application Update",
            message: `Your organizer application was rejected. Reason: ${message}`,
            data: { status: "rejected", message },
        });

        const safeUser = user.toObject();
        delete safeUser.password;

        return res.status(200).json(
            new ApiResponse(200, { user: safeUser }, "Organizer application rejected")
        );
    } catch (error) {
        next(error);
    }
};

/**
 * =========================================================
 * ADMIN: PERMISSION MATRIX MANAGEMENT
 * =========================================================
 */

export const getPermissions = async (req, res, next) => {
    try {
        // 1. Ensure shared "user" role permission document exists & has all canonical keys
        let userRoleDoc = await RolePermission.findOne({ role: "user" });
        const userDefaults = DEFAULT_ROLE_PERMISSIONS.user;

        if (!userRoleDoc) {
            userRoleDoc = await RolePermission.create({
                role: "user",
                system: true,
                permissions: { ...userDefaults },
            });
        } else {
            const sanitized = sanitizePermissionsPayload(userRoleDoc.permissions, userDefaults);
            const hasDiff = Object.keys(sanitized).some(
                (k) => userRoleDoc.permissions?.[k] !== sanitized[k]
            );
            if (hasDiff) {
                userRoleDoc = await RolePermission.findOneAndUpdate(
                    { role: "user" },
                    { $set: { permissions: sanitized } },
                    { new: true }
                );
            }
        }

        // 2. Fetch individual organizer accounts with their separate effective permissions
        const organizerUsers = await User.find({ role: "organizer" })
            .select("userId email role profile.firstName profile.lastName profile.avatar organizerProfile.businessInfo.businessName organizerProfile.status security.accountDeleted createdAt permissions")
            .sort({ createdAt: -1 });

        const organizers = await Promise.all(
            organizerUsers.map(async (u) => ({
                _id: u._id,
                userId: u.userId,
                email: u.email,
                role: u.role,
                profile: u.profile,
                organizerProfile: u.organizerProfile,
                security: u.security,
                createdAt: u.createdAt,
                permissions: await getEffectiveUserPermissions(u),
            }))
        );

        // 3. Fetch individual admin accounts (strictly excluding headAdmin)
        const adminUsers = await User.find({ role: "admin" })
            .select("userId email role profile.firstName profile.lastName profile.avatar security.accountDeleted createdAt permissions")
            .sort({ createdAt: -1 });

        const admins = await Promise.all(
            adminUsers.map(async (u) => ({
                _id: u._id,
                userId: u.userId,
                email: u.email,
                role: u.role,
                profile: u.profile,
                security: u.security,
                createdAt: u.createdAt,
                permissions: await getEffectiveUserPermissions(u),
            }))
        );

        return res.status(200).json(
            new ApiResponse(
                200,
                {
                    userRole: {
                        role: "user",
                        permissions: sanitizePermissionsPayload(userRoleDoc.permissions, userDefaults),
                    },
                    organizers,
                    admins,
                    domains: PERMISSION_DOMAINS,
                    roles: [userRoleDoc],
                },
                "Permissions fetched successfully"
            )
        );
    } catch (error) {
        next(error);
    }
};

export const updateAccountPermissions = async (req, res, next) => {
    try {
        const targetId = req.params.userId || req.body?.userId || req.body?.targetUserId;
        const { permissions, resetToDefault } = req.body || {};

        if (!targetId) {
            throw new ApiError(400, "Target userId is required");
        }
        if (!mongoose.Types.ObjectId.isValid(targetId)) {
            throw new ApiError(400, "Invalid target user ID");
        }
        if (!resetToDefault && (!permissions || typeof permissions !== "object")) {
            throw new ApiError(400, "Permissions object is required");
        }

        if (String(req.user._id) === String(targetId)) {
            throw new ApiError(403, "You cannot modify your own permissions");
        }

        const targetUser = await User.findById(targetId).select("-password");
        if (!targetUser) {
            throw new ApiError(404, "Target account not found");
        }

        if (targetUser.role === "headAdmin") {
            throw new ApiError(403, "Head Admin permissions are absolute and cannot be modified");
        }

        if (targetUser.role === "user") {
            throw new ApiError(
                400,
                "User role permissions are shared across all user accounts. Update the shared User role permissions instead."
            );
        }

        if (!["organizer", "admin"].includes(targetUser.role)) {
            throw new ApiError(400, "Target account role does not support per-account permissions");
        }

        const callerRank = ROLE_RANKS[req.user.role] ?? 0;
        const targetRank = ROLE_RANKS[targetUser.role] ?? 0;
        if (req.user.role !== "headAdmin" && callerRank < targetRank) {
            throw new ApiError(403, "You cannot modify permissions of accounts with higher authority");
        }

        const oldPerms = await getEffectiveUserPermissions(targetUser);
        const cleanPermissions = resetToDefault
            ? getDefaultPermissionsForRole(targetUser.role)
            : sanitizePermissionsPayload(permissions, oldPerms);

        const changedKeys = Object.keys(cleanPermissions).filter(
            (k) => cleanPermissions[k] !== oldPerms[k]
        );

        targetUser.permissions = cleanPermissions;
        targetUser.markModified("permissions");
        await targetUser.save();

        await AuditLog.create({
            userId: req.user._id,
            action: "ADMIN_ACTION",
            resource: "Admin",
            details: {
                actor: req.user.email || String(req.user._id),
                targetUserId: String(targetUser._id),
                targetEmail: targetUser.email,
                targetRole: String(targetUser.role),
                changedKeys: changedKeys.length > 0 ? changedKeys.join(", ") : "no_change",
            },
            ipAddress: req.ip || req.connection?.remoteAddress,
            userAgent: req.get("user-agent") || "unknown",
            statusCode: 200,
            success: true,
        }).catch((err) => console.error("Audit permission change failed:", err.message));

        if (changedKeys.length > 0) {
            await sendNotification({
                recipient: targetUser._id,
                sender: req.user._id,
                type: "system",
                title: "Account Permissions Updated",
                message: "Your account permissions were updated by an administrator.",
                data: { updatedKeys: changedKeys },
            }).catch(() => {});
        }

        const account = {
            _id: targetUser._id,
            userId: targetUser.userId,
            email: targetUser.email,
            role: targetUser.role,
            profile: targetUser.profile,
            organizerProfile: targetUser.organizerProfile,
            security: targetUser.security,
            createdAt: targetUser.createdAt,
            permissions: cleanPermissions,
        };

        return res.status(200).json(
            new ApiResponse(200, { account }, "Account permissions updated successfully")
        );
    } catch (error) {
        next(error);
    }
};

export const updateRolePermissions = async (req, res, next) => {
    try {
        // Delegate to per-account handler if userId/targetUserId is supplied
        if (req.body?.userId || req.body?.targetUserId) {
            return updateAccountPermissions(req, res, next);
        }

        const { role = "user", permissions, resetToDefault } = req.body || {};
        if (!resetToDefault && (!permissions || typeof permissions !== "object")) {
            throw new ApiError(400, "Permissions object is required");
        }

        if (role === "headAdmin") {
            throw new ApiError(403, "Head Admin permissions are absolute and cannot be modified");
        }

        if (role !== "user") {
            throw new ApiError(
                400,
                "Permissions for organizer and admin roles are configured per account"
            );
        }

        if (req.user.role === "user") {
            throw new ApiError(403, "You cannot modify permissions for your own role");
        }

        const existing = await RolePermission.findOne({ role: "user" });
        const oldPerms = existing?.permissions
            ? sanitizePermissionsPayload(existing.permissions, DEFAULT_ROLE_PERMISSIONS.user)
            : { ...DEFAULT_ROLE_PERMISSIONS.user };

        const cleanPermissions = resetToDefault
            ? { ...DEFAULT_ROLE_PERMISSIONS.user }
            : sanitizePermissionsPayload(permissions, oldPerms);

        const changedKeys = Object.keys(cleanPermissions).filter(
            (k) => cleanPermissions[k] !== oldPerms[k]
        );

        const updated = await RolePermission.findOneAndUpdate(
            { role: "user" },
            { $set: { role: "user", system: true, permissions: cleanPermissions } },
            { new: true, upsert: true }
        );

        // Audit the permission change (immutable record)
        await AuditLog.create({
            userId: req.user._id,
            action: "ADMIN_ACTION",
            resource: "Admin",
            details: {
                actor: req.user.email || String(req.user._id),
                targetRole: "user",
                changedKeys: changedKeys.length > 0 ? changedKeys.join(", ") : "no_change",
            },
            ipAddress: req.ip || req.connection?.remoteAddress,
            userAgent: req.get("user-agent") || "unknown",
            statusCode: 200,
            success: true,
        }).catch((err) => console.error("Audit permission change failed:", err.message));

        return res.status(200).json(
            new ApiResponse(
                200,
                {
                    rolePermission: updated,
                    userRole: { role: "user", permissions: cleanPermissions },
                },
                "User role permissions updated successfully"
            )
        );
    } catch (error) {
        next(error);
    }
};

/**
 * =========================================================
 * ADMIN: AUDIT LOGS MANAGEMENT (STRICTLY READ-ONLY / IMMUTABLE)
 * =========================================================
 */
export const getAuditLogs = async (req, res, next) => {
    try {
        let {
            page = 1,
            limit = 20,
            search = "",
            action = "",
            resource = "",
            status = "",
            marked,
            dateFrom = "",
            dateTo = "",
            sortBy = "newest",
        } = req.query;

        page = Math.max(1, Number(page) || 1);
        limit = Math.min(50, Math.max(1, Number(limit) || 20));

        const filter = {};

        if (action && action !== "all") {
            filter.action = action;
        }

        if (resource && resource !== "all") {
            filter.resource = resource;
        }

        if (status === "success") {
            filter.success = true;
        } else if (status === "failed") {
            filter.success = false;
        }

        if (marked === "true" || marked === true) {
            filter.isMarked = true;
        } else if (marked === "false" || marked === false) {
            filter.isMarked = { $ne: true };
        }

        if (dateFrom || dateTo) {
            filter.createdAt = {};
            if (dateFrom) filter.createdAt.$gte = new Date(dateFrom);
            if (dateTo) {
                const toDate = new Date(dateTo);
                toDate.setHours(23, 59, 59, 999);
                filter.createdAt.$lte = toDate;
            }
        }

        if (search && search.trim()) {
            const escaped = search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
            const searchRegex = new RegExp(escaped, "i");
            filter.$or = [
                { ipAddress: searchRegex },
                { userAgent: searchRegex },
                { errorMessage: searchRegex },
                { action: searchRegex },
                { resource: searchRegex },
            ];
        }

        const sort = sortBy === "oldest" ? { createdAt: 1 } : { createdAt: -1 };

        const [auditLogs, total, markedCount, settings] = await Promise.all([
            AuditLog.find(filter)
                .sort(sort)
                .skip((page - 1) * limit)
                .limit(limit)
                .populate("userId", "userId email role profile.firstName profile.lastName")
                .populate("markedBy", "userId email role profile.firstName profile.lastName"),
            AuditLog.countDocuments(filter),
            AuditLog.countDocuments({ isMarked: true }),
            getOrCreatePlatformSettings(),
        ]);

        const totalPages = Math.ceil(total / limit) || 1;
        const retentionDays = settings.auditLogRetentionDays;

        return res.status(200).json(
            new ApiResponse(
                200,
                {
                    auditLogs,
                    total,
                    page,
                    limit,
                    totalPages,
                    markedCount,
                    retentionDays,
                    meta: {
                        markedCount,
                        retentionDays,
                        autoCleanLogsEnabled: settings.autoCleanLogsEnabled,
                        maxLimit: 50,
                    },
                },
                "Audit logs fetched successfully"
            )
        );
    } catch (error) {
        next(error);
    }
};

export const getAuditLogById = async (req, res, next) => {
    try {
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
            throw new ApiError(400, "Invalid audit log ID");
        }
        const auditLog = await AuditLog.findById(req.params.id)
            .populate("userId", "userId email role profile.firstName profile.lastName")
            .populate("markedBy", "userId email role profile.firstName profile.lastName");

        if (!auditLog) {
            throw new ApiError(404, "Audit log record not found");
        }

        return res.status(200).json(
            new ApiResponse(200, { auditLog }, "Audit log record fetched successfully")
        );
    } catch (error) {
        next(error);
    }
};

export const toggleAuditLogMark = async (req, res, next) => {
    try {
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
            throw new ApiError(400, "Invalid audit log ID");
        }

        const auditLog = await AuditLog.findById(req.params.id);
        if (!auditLog) {
            throw new ApiError(404, "Audit log record not found");
        }

        let nextMarked;
        if (req.body && typeof req.body.isMarked === "boolean") {
            nextMarked = req.body.isMarked;
        } else if (req.body && req.body.marked !== undefined) {
            nextMarked = req.body.marked === true || req.body.marked === "true";
        } else {
            nextMarked = !Boolean(auditLog.isMarked);
        }

        auditLog.isMarked = nextMarked;
        auditLog.markedBy = nextMarked ? req.user._id : null;
        auditLog.markedAt = nextMarked ? new Date() : null;
        await auditLog.save();

        await auditLog.populate([
            { path: "userId", select: "userId email role profile.firstName profile.lastName" },
            { path: "markedBy", select: "userId email role profile.firstName profile.lastName" },
        ]);

        return res.status(200).json(
            new ApiResponse(
                200,
                { auditLog },
                nextMarked ? "Audit log marked for preservation" : "Audit log mark removed"
            )
        );
    } catch (error) {
        next(error);
    }
};

/**
 * =========================================================
 * ADMIN: WEBSITE / PLATFORM SETTINGS & LOG CLEANUP
 * =========================================================
 */
const PAYMENT_METHOD_KEYS = ["card", "upi", "netbanking", "wallet", "emi", "paylater"];

export const getPlatformSettings = async (req, res, next) => {
    try {
        const settings = await getOrCreatePlatformSettings();
        return res.status(200).json(
            new ApiResponse(
                200,
                {
                    settings,
                    paymentGateway: getAvailableRazorpayModes(),
                    stripeGateway: getAvailableStripeModes(),
                    oauthProviders: {
                        google: {
                            configured: Boolean(getOAuthConfig("google", req)?.configured),
                        },
                    },
                    environment: process.env.NODE_ENV || "development",
                },
                "Platform settings fetched successfully"
            )
        );
    } catch (error) {
        next(error);
    }
};

export const updatePlatformSettings = async (req, res, next) => {
    try {
        const {
            googleAuthEnabled,
            paymentPlatform,
            razorpayMode,
            stripeMode,
            enabledPaymentMethods,
            errorLogRetentionDays,
            auditLogRetentionDays,
            autoCleanLogsEnabled,
        } = req.body || {};

        const currentSettings = await getOrCreatePlatformSettings();
        const updates = {};
        const paymentGateway = getAvailableRazorpayModes();
        const stripeGateway = getAvailableStripeModes();

        if (googleAuthEnabled !== undefined) {
            if (typeof googleAuthEnabled !== "boolean") {
                throw new ApiError(400, "googleAuthEnabled must be a boolean");
            }
            updates.googleAuthEnabled = googleAuthEnabled;
        }

        if (paymentPlatform !== undefined) {
            if (!["razorpay", "stripe", "both"].includes(paymentPlatform)) {
                throw new ApiError(400, "paymentPlatform must be 'razorpay', 'stripe', or 'both'");
            }
            updates.paymentPlatform = paymentPlatform;
        }

        if (razorpayMode !== undefined) {
            if (razorpayMode !== "test" && razorpayMode !== "live") {
                throw new ApiError(400, "razorpayMode must be 'test' or 'live'");
            }
            if (razorpayMode === "live" && !paymentGateway.modes?.live?.enabled) {
                throw new ApiError(
                    400,
                    "Razorpay Live keys are not configured on the server. Add RAZORPAY_LIVE_KEY_ID and RAZORPAY_LIVE_KEY_SECRET before enabling Live mode."
                );
            }
            updates.razorpayMode = razorpayMode;
        }

        if (stripeMode !== undefined) {
            if (stripeMode !== "test" && stripeMode !== "live") {
                throw new ApiError(400, "stripeMode must be 'test' or 'live'");
            }
            updates.stripeMode = stripeMode;
        }

        const effectivePlatform =
            paymentPlatform !== undefined ? paymentPlatform : currentSettings.paymentPlatform || "razorpay";
        const effectiveStripeMode =
            stripeMode !== undefined ? stripeMode : currentSettings.stripeMode || "test";
        if (
            (effectiveStripeMode === "live" ||
                ((effectivePlatform === "stripe" || effectivePlatform === "both") && effectiveStripeMode === "live")) &&
            !stripeGateway.modes?.live?.enabled
        ) {
            throw new ApiError(
                400,
                "Stripe Live keys are not configured on the server. Add STRIPE_LIVE_SECRET_KEY (or live STRIPE_SECRET_KEY) before enabling Stripe Live mode."
            );
        }

        if (enabledPaymentMethods !== undefined) {
            if (
                !enabledPaymentMethods ||
                typeof enabledPaymentMethods !== "object" ||
                Array.isArray(enabledPaymentMethods)
            ) {
                throw new ApiError(400, "enabledPaymentMethods must be an object");
            }

            const currentMethods = currentSettings.enabledPaymentMethods?.toObject
                ? currentSettings.enabledPaymentMethods.toObject()
                : (currentSettings.enabledPaymentMethods || {});

            const mergedMethods = {
                card: currentMethods.card ?? true,
                upi: currentMethods.upi ?? true,
                netbanking: currentMethods.netbanking ?? true,
                wallet: currentMethods.wallet ?? true,
                emi: currentMethods.emi ?? false,
                paylater: currentMethods.paylater ?? false,
            };

            for (const key of PAYMENT_METHOD_KEYS) {
                if (Object.prototype.hasOwnProperty.call(enabledPaymentMethods, key)) {
                    if (typeof enabledPaymentMethods[key] !== "boolean") {
                        throw new ApiError(400, `enabledPaymentMethods.${key} must be a boolean`);
                    }
                    mergedMethods[key] = enabledPaymentMethods[key];
                }
            }

            const hasAtLeastOneMethod = PAYMENT_METHOD_KEYS.some((key) => mergedMethods[key] === true);
            if (!hasAtLeastOneMethod) {
                throw new ApiError(400, "At least one payment method must remain enabled");
            }

            updates.enabledPaymentMethods = mergedMethods;
        }

        if (errorLogRetentionDays !== undefined) {
            const parsedErrorDays = Number(errorLogRetentionDays);
            if (!Number.isInteger(parsedErrorDays) || parsedErrorDays < 7 || parsedErrorDays > 365) {
                throw new ApiError(400, "errorLogRetentionDays must be an integer between 7 and 365");
            }
            updates.errorLogRetentionDays = parsedErrorDays;
        }

        if (auditLogRetentionDays !== undefined) {
            const parsedAuditDays = Number(auditLogRetentionDays);
            if (!Number.isInteger(parsedAuditDays) || parsedAuditDays < 7 || parsedAuditDays > 365) {
                throw new ApiError(400, "auditLogRetentionDays must be an integer between 7 and 365");
            }
            updates.auditLogRetentionDays = parsedAuditDays;
        }

        if (autoCleanLogsEnabled !== undefined) {
            if (typeof autoCleanLogsEnabled !== "boolean") {
                throw new ApiError(400, "autoCleanLogsEnabled must be a boolean");
            }
            updates.autoCleanLogsEnabled = autoCleanLogsEnabled;
        }

        const settings = await persistPlatformSettings(updates, req.user._id);

        await AuditLog.create({
            userId: req.user._id,
            action: "update",
            resource: "system",
            resourceId: settings._id,
            description: "Updated platform website settings",
            details: {
                actor: req.user.email || String(req.user._id),
                googleAuthEnabled: String(settings.googleAuthEnabled),
                paymentPlatform: String(settings.paymentPlatform),
                razorpayMode: String(settings.razorpayMode),
                stripeMode: String(settings.stripeMode),
                errorLogRetentionDays: String(settings.errorLogRetentionDays),
                auditLogRetentionDays: String(settings.auditLogRetentionDays),
                autoCleanLogsEnabled: String(settings.autoCleanLogsEnabled),
            },
            ipAddress: req.ip || req.connection?.remoteAddress,
            userAgent: typeof req.get === "function" ? req.get("user-agent") : "unknown",
            statusCode: 200,
            success: true,
        }).catch((err) => console.error("Audit settings update failed:", err.message));

        return res.status(200).json(
            new ApiResponse(
                200,
                {
                    settings,
                    paymentGateway: getAvailableRazorpayModes(),
                    stripeGateway: getAvailableStripeModes(),
                    oauthProviders: {
                        google: {
                            configured: Boolean(getOAuthConfig("google", req)?.configured),
                        },
                    },
                    environment: process.env.NODE_ENV || "development",
                },
                "Platform settings updated successfully"
            )
        );
    } catch (error) {
        next(error);
    }
};

export const getLogsCleanupPreview = async (req, res, next) => {
    try {
        const { target = "both", retentionDays } = req.query || {};
        const preview = await previewLogCleanup({
            target,
            errorRetentionDays: retentionDays,
            auditRetentionDays: retentionDays,
        });

        return res.status(200).json(
            new ApiResponse(200, preview, "Log cleanup preview calculated successfully")
        );
    } catch (error) {
        next(error);
    }
};

export const runLogsCleanup = async (req, res, next) => {
    try {
        const { target = "both", retentionDays, confirmed } = req.body || {};

        if (confirmed !== true) {
            throw new ApiError(
                400,
                "Admin confirmation (confirmed: true) is required before executing log cleanup"
            );
        }

        const result = await executeLogCleanup({
            target,
            errorRetentionDays: retentionDays,
            auditRetentionDays: retentionDays,
            initiatedBy: req.user._id,
            reason: "manual",
        });

        return res.status(200).json(
            new ApiResponse(200, result, "Log cleanup completed successfully")
        );
    } catch (error) {
        next(error);
    }
};

/**
 * =========================================================
 * ADMIN: ATTENDEE MANAGEMENT
 * =========================================================
 */

export const getAllAttendees = async (req, res, next) => {
    try {
        let { page = 1, limit = 50, search, eventTitle, status } = req.query;
        page = Math.max(1, Number(page));
        limit = Math.min(100, Math.max(1, Number(limit)));

        const query = {};
        if (status) {
            query.status = status;
        }

        const bookings = await Booking.find(query)
            .populate("event", "title date location")
            .populate("user", "profile.firstName profile.lastName email")
            .populate("organizer", "profile.firstName profile.lastName")
            .sort({ createdAt: -1 });

        // Transform into attendee items
        let attendees = bookings.map((b) => ({
            _id: b._id,
            bookingId: b._id,
            name: `${b.attendee?.first_name || b.user?.profile?.firstName || ""} ${b.attendee?.last_name || b.user?.profile?.lastName || ""}`.trim() || "Attendee",
            email: b.attendee?.email || b.user?.email || "N/A",
            phone: b.attendee?.phone || "N/A",
            eventTitle: b.event?.title || "Unknown Event",
            eventId: b.event?._id,
            status: b.status,
            ticketName: b.ticket?.name || "General",
            ticketQty: b.ticket?.quantity || 1,
            amount: b.amountPaid,
            createdAt: b.createdAt,
            user: b.user,
            event: b.event,
        }));

        if (search) {
            const q = search.toLowerCase();
            attendees = attendees.filter(
                (a) =>
                    a.name.toLowerCase().includes(q) ||
                    a.email.toLowerCase().includes(q) ||
                    a.eventTitle.toLowerCase().includes(q)
            );
        }

        if (eventTitle) {
            attendees = attendees.filter((a) => a.eventTitle === eventTitle);
        }

        const total = attendees.length;
        const confirmed = attendees.filter((a) => a.status === "confirmed").length;
        const pending = attendees.filter((a) => a.status === "pending").length;
        const cancelled = attendees.filter((a) => a.status === "cancelled").length;
        const totalRevenue =
            Math.round(
                attendees
                    .filter((a) => a.status === "confirmed")
                    .reduce((sum, a) => sum + Number(a.amount || 0), 0) * 100
            ) / 100;
        const pageCount = Math.ceil(total / limit);
        const paginatedAttendees = attendees.slice((page - 1) * limit, page * limit);

        return res.status(200).json(
            new ApiResponse(
                200,
                {
                    attendees: paginatedAttendees,
                    pagination: { total, page, pageCount, limit },
                    stats: { total, confirmed, pending, cancelled, totalRevenue },
                },
                "Attendees fetched successfully"
            )
        );
    } catch (error) {
        next(error);
    }
};

export const getAllOrganizers = async (req, res, next) => {
    try {
        const organizers = await User.find({
            role: "organizer",
            "organizerProfile.status": "approved",
            "security.accountDeleted": { $ne: true },
        })
            .select("-password")
            .sort({ createdAt: -1 });

        return res.status(200).json(
            new ApiResponse(200, { organizers }, "Organizers fetched successfully")
        );
    } catch (error) {
        next(error);
    }
};

/**
 * GET /api/admin/dashboard-overview
 * Authoritative metrics, charts, recent admin actions, and system alerts for AdminDashboard.
 */
export const getAdminDashboardOverview = async (req, res, next) => {
    try {
        const [
            totalUsers,
            activeOrganizers,
            pendingApps,
            standardUsersCount,
            adminsCount,
            pendingEvents,
            approvedEvents,
            rejectedEvents,
            confirmedBookings,
            recentAudits,
            unresolvedErrorsList,
            pendingCategoriesCount,
            topEventsRaw,
        ] = await Promise.all([
            User.countDocuments({ "security.accountDeleted": { $ne: true } }),
            User.countDocuments({
                role: "organizer",
                "organizerProfile.status": "approved",
                "security.accountDeleted": { $ne: true },
            }),
            User.countDocuments({
                "organizerProfile.status": "pending",
                "organizerProfile.isCompleted": true,
                "security.accountDeleted": { $ne: true },
            }),
            User.countDocuments({ role: "user", "security.accountDeleted": { $ne: true } }),
            User.countDocuments({
                role: { $in: ["admin", "headAdmin"] },
                "security.accountDeleted": { $ne: true },
            }),
            Event.countDocuments({ isDeleted: false, approvalStatus: "pending" }),
            Event.countDocuments({ isDeleted: false, approvalStatus: "approved" }),
            Event.countDocuments({ isDeleted: false, approvalStatus: "rejected" }),
            Booking.find({ status: "confirmed" })
                .select("amountPaid currency event")
                .lean(),
            AuditLog.find({
                action: { $nin: ["UNKNOWN", "GENERAL_REQUEST"] },
                "details.method": { $ne: "GET" },
            })
                .populate("userId", "profile.firstName profile.lastName email role userId")
                .sort({ createdAt: -1 })
                .limit(10)
                .lean(),
            ErrorLog.find({ status: { $ne: "resolved" }, isResolved: { $ne: true } })
                .sort({ createdAt: -1 })
                .limit(8)
                .select("_id message severity status createdAt source route")
                .lean(),
            Category.countDocuments({ isActive: true, approvalStatus: "pending" }),
            Event.find({ isDeleted: false })
                .select("_id title originalCurrency currency tickets bookingsCount approvalStatus")
                .sort({ bookingsCount: -1, createdAt: -1 })
                .limit(6)
                .lean(),
        ]);

        // Compute authoritative platform revenue normalized in INR
        let totalRevenueInr = 0;
        for (const b of confirmedBookings) {
            const amt = Number(b.amountPaid || 0);
            if (amt <= 0) continue;
            const conv = convertAmount(amt, (b.currency || "INR").toUpperCase(), "INR");
            totalRevenueInr += conv !== null ? conv : amt;
        }

        const revenueByEvent = topEventsRaw.map((ev) => {
            const rawRev = (ev.tickets || []).reduce(
                (sum, t) => sum + Number(t.price || 0) * Number(t.sold || 0),
                0
            );
            const fromCurr = (ev.originalCurrency || ev.currency || "INR").toUpperCase();
            const conv = convertAmount(rawRev, fromCurr, "INR");
            return {
                _id: ev._id,
                title: ev.title,
                revenueInr: Math.round((conv !== null ? conv : rawRev) * 100) / 100,
                bookingsCount: Number(ev.bookingsCount || 0),
                approvalStatus: ev.approvalStatus,
            };
        });

        const totalEvents = pendingEvents + approvedEvents + rejectedEvents;

        const systemAlerts = [];
        for (const err of unresolvedErrorsList) {
            systemAlerts.push({
                id: `err_${err._id}`,
                severity:
                    err.severity === "fatal" || err.severity === "error"
                        ? "critical"
                        : err.severity === "warn"
                        ? "warning"
                        : "info",
                title: `${String(err.severity || "Error").toUpperCase()} System Error`,
                message: err.message || "Unresolved application error",
                link: "/admin/error-logs",
                timestamp: err.createdAt,
            });
        }
        if (pendingEvents > 0) {
            systemAlerts.push({
                id: "alert_pending_events",
                severity: "info",
                title: `${pendingEvents} Event${pendingEvents === 1 ? "" : "s"} Awaiting Moderation`,
                message: "Review newly submitted events before they go live.",
                link: "/admin/events",
                timestamp: new Date(),
            });
        }
        if (pendingApps > 0) {
            systemAlerts.push({
                id: "alert_pending_apps",
                severity: "info",
                title: `${pendingApps} Organizer Application${pendingApps === 1 ? "" : "s"} Pending`,
                message: "Applicants are waiting for organizer approval.",
                link: "/admin/applications",
                timestamp: new Date(),
            });
        }
        if (pendingCategoriesCount > 0) {
            systemAlerts.push({
                id: "alert_pending_categories",
                severity: "info",
                title: `${pendingCategoriesCount} Custom Categor${pendingCategoriesCount === 1 ? "y" : "ies"} Proposed`,
                message: "Organizers submitted custom categories ready for review.",
                link: "/admin/events",
                timestamp: new Date(),
            });
        }

        const recentAdminActions = recentAudits.map((log) => {
            const detailsObj =
                log.details instanceof Map
                    ? Object.fromEntries(log.details.entries())
                    : log.details && typeof log.details === "object"
                    ? log.details
                    : {};
            const rawPath = detailsObj.path || "";
            const rawMethod = detailsObj.method || "";

            let resolvedAction = log.action || "ADMIN_ACTION";
            if (resolvedAction === "UNKNOWN" && rawMethod && rawPath) {
                resolvedAction = `${rawMethod} ${rawPath}`;
            }

            let resolvedResource = log.resource || "System";
            if (resolvedResource === "Unknown" && rawPath) {
                if (rawPath.includes("/event")) resolvedResource = "Event";
                else if (rawPath.includes("/user") || rawPath.includes("/auth")) resolvedResource = "User";
                else if (rawPath.includes("/booking")) resolvedResource = "Booking";
                else if (rawPath.includes("/payment")) resolvedResource = "Payment";
                else if (rawPath.includes("/categor")) resolvedResource = "Category";
                else if (rawPath.includes("/venue")) resolvedResource = "Venue";
                else if (rawPath.includes("/notification")) resolvedResource = "Notification";
                else if (rawPath.includes("/admin")) resolvedResource = "Admin";
                else resolvedResource = "System";
            }

            let resolvedDescription = log.description;
            if (!resolvedDescription) {
                if (detailsObj.createdAdminEmail) {
                    resolvedDescription = `Created ${detailsObj.createdRole || "admin"} account (${detailsObj.createdAdminEmail})`;
                } else if (detailsObj.targetEmail) {
                    resolvedDescription = `Updated permissions for ${detailsObj.targetEmail}`;
                } else if (detailsObj.targetRole) {
                    resolvedDescription = `Updated role permissions (${detailsObj.targetRole})`;
                } else if (rawMethod && rawPath) {
                    resolvedDescription = `${rawMethod} ${rawPath}`;
                } else {
                    resolvedDescription = `${resolvedAction} on ${resolvedResource}`;
                }
            }

            const actorName = log.userId
                ? `${log.userId.profile?.firstName || ""} ${log.userId.profile?.lastName || ""}`.trim() ||
                  log.userId.email ||
                  log.userId.userId ||
                  "Admin"
                : detailsObj.actor || "System";

            return {
                _id: log._id,
                action: resolvedAction,
                resource: resolvedResource,
                description: resolvedDescription,
                status: log.status || (log.success === false ? "FAILED" : "SUCCESS"),
                actorName,
                actorRole: log.userId?.role || "system",
                timestamp: log.createdAt,
            };
        });

        return res.status(200).json(
            new ApiResponse(
                200,
                {
                    stats: {
                        totalUsers,
                        activeOrganizers,
                        pendingApps,
                        totalEvents,
                        pendingEvents,
                        approvedEvents,
                        rejectedEvents,
                        totalBookings: confirmedBookings.length,
                        totalRevenue: Math.round(totalRevenueInr * 100) / 100,
                        revenueCurrency: "INR",
                        unresolvedErrors: unresolvedErrorsList.length,
                        pendingCategories: pendingCategoriesCount,
                    },
                    charts: {
                        eventsByStatus: {
                            approved: approvedEvents,
                            pending: pendingEvents,
                            rejected: rejectedEvents,
                        },
                        userRoles: {
                            users: standardUsersCount,
                            organizers: activeOrganizers,
                            admins: adminsCount,
                        },
                        revenueByEvent,
                    },
                    recentAdminActions,
                    systemAlerts: systemAlerts.slice(0, 10),
                },
                "Admin dashboard overview retrieved successfully"
            )
        );
    } catch (error) {
        next(error);
    }
};
