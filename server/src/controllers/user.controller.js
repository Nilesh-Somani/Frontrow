// server/src/controllers/user.controller.js
import mongoose from "mongoose";
import qrcode from "qrcode";
import bcrypt from "bcryptjs";
import User from "../models/User.js";
import Event from "../models/Event.js";
import Booking from "../models/Booking.js";
import OrganizerPayout from "../models/OrganizerPayout.js";
import Notification from "../models/Notification.js";
import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import {
    sendNotification,
    checkAndSendOrganizerProfileReminder,
    subscribeToNewsletter,
    unsubscribeFromNewsletter,
} from "../services/notification.service.js";
import { generateBase32Secret, generateTOTPUri, verifyTOTP } from "../utils/totp.js";
import { validatePreferences } from "../utils/preferenceValidation.js";
import { getEffectiveUserPermissions } from "../middleware/permission.middleware.js";
import { validateUsername, normalizeUsername } from "../utils/usernameValidation.js";
import { computeOrganizerLockState } from "../utils/organizerLock.js";
import { validatePostalCode } from "../utils/billingCrypto.js";
import { isStrictObjectId } from "../utils/objectId.js";

export const sanitizeUser = (user) => {
    const obj = user.toObject ? user.toObject() : { ...user };
    delete obj.password;
    if (obj.security) {
        delete obj.security.twoFactorSecret;
        delete obj.security.temp2FASecret;
        delete obj.security.passwordHistory;
    }
    if (obj.settings) {
        delete obj.settings.paymentMethods;
    }
    obj.oauth = {
        googleConnected: Boolean(obj.oauth?.googleId),
        googleEmail: obj.oauth?.googleEmail || "",
        providers: Array.isArray(obj.oauth?.providers)
            ? obj.oauth.providers.filter((p) => p === "google")
            : [],
    };
    if (Array.isArray(obj.sessions)) {
        obj.sessions = obj.sessions.map((s) => {
            const { tokenHash, ...cleanSession } = s;
            return cleanSession;
        });
    }
    if (obj.role === "organizer") {
        obj.organizerLockState = computeOrganizerLockState(obj);
    }
    return obj;
};

/* ---------- GET ME ---------- */
export const getMe = async (req, res, next) => {
    try {
        if (req.user?.isScannerAccount) {
            return res.status(200).json(new ApiResponse(200, req.user, "Scanner profile fetched successfully"));
        }

        const user = await User.findById(req.user._id).select("-password");
        if (!user) throw new ApiError(404, "User not found");

        // Detect organizer profile completion & send daily reminder if incomplete
        if (user.role === "organizer") {
            await checkAndSendOrganizerProfileReminder(user);
        }

        const sanitized = sanitizeUser(user);
        sanitized.permissions = await getEffectiveUserPermissions(user);

        return res.status(200).json(new ApiResponse(200, sanitized, "User fetched successfully"));
    } catch (error) {
        next(error);
    }
};

/* ---------- CENTRALIZED PRIVACY & PUBLIC PROFILE SERIALIZER ---------- */
export const getEffectiveVisibility = (privacy = {}) => {
    const privObj = privacy?.toObject ? privacy.toObject() : (privacy || {});
    const pv = privObj.profileVisibility || {};

    return {
        // Basic Info (default: true)
        avatar: pv.avatar !== undefined ? Boolean(pv.avatar) : true,
        displayName: pv.displayName !== undefined ? Boolean(pv.displayName) : true,
        bio: pv.bio !== undefined ? Boolean(pv.bio) : true,

        // Contact Info (Conservative defaults: false, respects legacy showEmail/showPhone if set)
        email: pv.email !== undefined ? Boolean(pv.email) : Boolean(privObj.showEmail),
        phone: pv.phone !== undefined ? Boolean(pv.phone) : Boolean(privObj.showPhone),

        // Personal Info
        location: pv.location !== undefined ? Boolean(pv.location) : true,
        website: pv.website !== undefined ? Boolean(pv.website) : true,
        dateOfBirth: pv.dateOfBirth !== undefined ? Boolean(pv.dateOfBirth) : false,

        // Organizer Info
        businessName: pv.businessName !== undefined ? Boolean(pv.businessName) : true,
        businessBio: pv.businessBio !== undefined ? Boolean(pv.businessBio) : true,
        businessWebsite: pv.businessWebsite !== undefined ? Boolean(pv.businessWebsite) : true,
        businessLocation: pv.businessLocation !== undefined ? Boolean(pv.businessLocation) : true,
        businessEmail: pv.businessEmail !== undefined ? Boolean(pv.businessEmail) : Boolean(privObj.showEmail),
        businessPhone: pv.businessPhone !== undefined ? Boolean(pv.businessPhone) : Boolean(privObj.showPhone),
        eventTypes: pv.eventTypes !== undefined ? Boolean(pv.eventTypes) : true,
    };
};

export const mergePrivacySettings = (currentPrivacy = {}, incomingPrivacy = {}) => {
    const currObj = currentPrivacy?.toObject ? currentPrivacy.toObject() : { ...currentPrivacy };
    const currPv = currObj.profileVisibility || {};
    const incomingPv = incomingPrivacy.profileVisibility || {};

    const mergedPv = {
        ...currPv,
        ...incomingPv,
    };

    // Keep legacy showEmail/showPhone synchronized
    let showEmail = currObj.showEmail !== undefined ? currObj.showEmail : false;
    let showPhone = currObj.showPhone !== undefined ? currObj.showPhone : false;

    if (incomingPrivacy.showEmail !== undefined) {
        showEmail = Boolean(incomingPrivacy.showEmail);
        mergedPv.email = showEmail;
    } else if (incomingPv.email !== undefined) {
        showEmail = Boolean(incomingPv.email);
    }

    if (incomingPrivacy.showPhone !== undefined) {
        showPhone = Boolean(incomingPrivacy.showPhone);
        mergedPv.phone = showPhone;
    } else if (incomingPv.phone !== undefined) {
        showPhone = Boolean(incomingPv.phone);
    }

    const isProfilePublic = incomingPrivacy.isProfilePublic !== undefined
        ? Boolean(incomingPrivacy.isProfilePublic)
        : (currObj.isProfilePublic !== undefined ? currObj.isProfilePublic : true);

    return {
        ...currObj,
        ...incomingPrivacy,
        isProfilePublic,
        showEmail,
        showPhone,
        profileVisibility: mergedPv,
    };
};

export const serializePublicProfile = (targetUser, viewer) => {
    const viewerId = viewer?._id?.toString() || viewer?.id?.toString();
    const isOwner = Boolean(viewerId && viewerId === targetUser._id.toString());
    const isAdmin = Boolean(viewer?.role && ["admin", "headAdmin"].includes(viewer.role));

    // Master privacy check: If profile is private and viewer is neither owner nor admin
    if (!targetUser.privacy?.isProfilePublic && !isOwner && !isAdmin) {
        throw new ApiError(403, "This profile is private");
    }

    const effectiveVisibility = getEffectiveVisibility(targetUser.privacy);
    const p = targetUser.profile || {};
    const addr = p.address || {};
    const org = targetUser.organizerProfile || {};
    const b = org.businessInfo || {};
    const pi = org.personalInfo || {};

    // Allowlisted profile DTO
    const publicProfile = {};

    if (effectiveVisibility.avatar && p.avatar) {
        publicProfile.avatar = p.avatar;
    }
    if (effectiveVisibility.displayName) {
        publicProfile.firstName = p.firstName || "";
        publicProfile.lastName = p.lastName || "";
        if (p.middleName) {
            publicProfile.middleName = p.middleName;
        }
    } else {
        publicProfile.firstName = "";
        publicProfile.lastName = "";
    }

    if (effectiveVisibility.bio && p.bio) {
        publicProfile.bio = p.bio;
    }
    if (effectiveVisibility.website && p.website) {
        publicProfile.website = p.website;
    }
    if (effectiveVisibility.location && (addr.city || addr.state || addr.country)) {
        publicProfile.address = {
            city: addr.city || "",
            state: addr.state || "",
            country: addr.country || "",
        };
    }
    // Phone is strictly guarded by effective visibility (NEVER bypassed for owner)
    if (effectiveVisibility.phone && p.phone) {
        publicProfile.phone = p.phone;
    }

    const dto = {
        _id: targetUser._id,
        userId: targetUser.userId,
        // Administrative roles report "user" to prevent revealing internal permission hierarchy
        role: targetUser.role === "organizer" ? "organizer" : "user",
        profile: publicProfile,
        profileStatus: targetUser.profileStatus,
        createdAt: targetUser.createdAt,
        isOwner,
        visibility: effectiveVisibility,
    };

    // Email is strictly guarded by effective visibility (NEVER bypassed for owner)
    if (effectiveVisibility.email && targetUser.email) {
        dto.email = targetUser.email;
    }

    // Public Organizer details (if organizer)
    if (targetUser.role === "organizer" && targetUser.organizerProfile) {
        const publicOrg = {
            isCompleted: Boolean(org.isCompleted),
            status: org.status || "pending",
            businessInfo: {},
        };

        if (effectiveVisibility.businessName && b.businessName) {
            publicOrg.businessInfo.businessName = b.businessName;
        }
        if (b.businessType) {
            publicOrg.businessInfo.businessType = b.businessType;
        }
        if (effectiveVisibility.businessWebsite && b.website) {
            publicOrg.businessInfo.website = b.website;
        }
        if (effectiveVisibility.businessLocation && b.address) {
            publicOrg.businessInfo.address = b.address;
        }
        if (effectiveVisibility.businessPhone && b.phone) {
            publicOrg.businessInfo.phone = b.phone;
        }
        if (effectiveVisibility.businessEmail && b.email) {
            publicOrg.businessInfo.email = b.email;
        }
        if (effectiveVisibility.businessBio && org.experience) {
            publicOrg.experience = org.experience;
        }
        if (effectiveVisibility.eventTypes && org.eventTypes?.length) {
            publicOrg.eventTypes = org.eventTypes;
        }
        if (effectiveVisibility.dateOfBirth && pi.dateOfBirth) {
            publicOrg.personalInfo = {
                dateOfBirth: pi.dateOfBirth,
            };
        }
        if (org.venueInfo && org.venueInfo.name) {
            publicOrg.venueInfo = {
                name: org.venueInfo.name || "",
                type: org.venueInfo.type || "",
                address: effectiveVisibility.businessLocation ? (org.venueInfo.address || "") : "",
                capacity: org.venueInfo.capacity || null,
                photos: org.venueInfo.photos || [],
                description: org.venueInfo.description || "",
            };
        }

        dto.organizerProfile = publicOrg;
    }

    return dto;
};

/* ---------- GET PUBLIC PROFILE ---------- */
export const getPublicProfile = async (req, res, next) => {
    try {
        const { identifier } = req.params;
        if (!identifier || !identifier.trim()) {
            throw new ApiError(400, "User identifier is required");
        }

        const cleanId = identifier.trim();
        let query;
        if (isStrictObjectId(cleanId)) {
            query = { $or: [{ _id: cleanId }, { userId: cleanId }] };
        } else {
            query = { userId: cleanId };
        }

        const targetUser = await User.findOne(query);

        if (!targetUser || targetUser.security?.accountDeleted) {
            throw new ApiError(404, "User profile not found or unavailable");
        }

        const dto = serializePublicProfile(targetUser, req.user);

        return res.status(200).json(
            new ApiResponse(200, dto, "Public profile retrieved successfully")
        );
    } catch (error) {
        next(error);
    }
};

/* ---------- PROFILE ---------- */
export const updateProfile = async (req, res, next) => {
    try {
        const user = await User.findById(req.user._id);
        if (!user) throw new ApiError(404, "User not found");

        const { address, privacy, avatarMeta, dateOfBirth } = req.body || {};
        const currentProfile = user.profile?.toObject ? user.profile.toObject() : (user.profile || {});

        const ALLOWED_PROFILE_FIELDS = ["firstName", "middleName", "lastName", "phone", "bio", "website", "avatar"];
        const safeProfilePatch = {};
        for (const field of ALLOWED_PROFILE_FIELDS) {
            if (req.body && req.body[field] !== undefined) {
                safeProfilePatch[field] = req.body[field];
            }
        }

        const ALLOWED_ADDRESS_FIELDS = ["street", "city", "state", "zipCode", "country"];
        const safeAddressPatch = {};
        if (address && typeof address === "object") {
            for (const field of ALLOWED_ADDRESS_FIELDS) {
                if (address[field] !== undefined) {
                    safeAddressPatch[field] = address[field];
                }
            }
        }

        let nextDob = currentProfile.dateOfBirth ?? null;
        if (dateOfBirth !== undefined) {
            if (!dateOfBirth) {
                nextDob = null;
            } else {
                const parsedDob = new Date(dateOfBirth);
                if (Number.isNaN(parsedDob.getTime())) {
                    throw new ApiError(400, "Invalid date of birth");
                }
                if (parsedDob > new Date()) {
                    throw new ApiError(400, "Date of birth cannot be in the future");
                }
                nextDob = parsedDob;
            }
        }

        let avatarHistory = Array.isArray(currentProfile.avatarHistory)
            ? [...currentProfile.avatarHistory]
            : [];

        const incomingAvatar = safeProfilePatch.avatar;
        if (typeof incomingAvatar === "string" && incomingAvatar.trim()) {
            const cleanUrl = incomingAvatar.trim();
            const incomingHash = avatarMeta?.hash ? String(avatarMeta.hash).trim() : "";
            const incomingPublicId = avatarMeta?.publicId ? String(avatarMeta.publicId).trim() : "";

            const dupIndex = avatarHistory.findIndex(
                (entry) =>
                    (incomingHash && entry.hash === incomingHash) ||
                    entry.url === cleanUrl
            );

            if (dupIndex >= 0) {
                // Promote reused version to most recent slot
                const existing = avatarHistory[dupIndex];
                avatarHistory.splice(dupIndex, 1);
                avatarHistory.unshift({
                    ...existing,
                    url: existing.url || cleanUrl,
                    publicId: existing.publicId || incomingPublicId,
                    hash: existing.hash || incomingHash,
                    uploadedAt: new Date(),
                });
            } else {
                avatarHistory.unshift({
                    url: cleanUrl,
                    publicId: incomingPublicId,
                    hash: incomingHash,
                    uploadedAt: new Date(),
                });
            }
            avatarHistory = avatarHistory.slice(0, 10);
        }

        user.profile = {
            ...currentProfile,
            ...safeProfilePatch,
            dateOfBirth: nextDob,
            avatarHistory,
            address: {
                ...(currentProfile.address || {}),
                ...safeAddressPatch,
            },
        };
        user.profileStatus = "completed";
        user.markModified("profile");

        if (privacy && typeof privacy === "object") {
            user.privacy = mergePrivacySettings(user.privacy, privacy);
            user.markModified("privacy");
        }

        await user.save();
        return res.status(200).json(new ApiResponse(200, sanitizeUser(user), "Profile updated successfully"));
    } catch (error) {
        next(error);
    }
};

export const useAvatarVersion = async (req, res, next) => {
    try {
        const { versionId } = req.params;
        const user = await User.findById(req.user._id);
        if (!user) throw new ApiError(404, "User not found");

        const history = user.profile?.avatarHistory || [];
        const match = history.find((item) => item._id?.toString() === versionId);
        if (!match) {
            throw new ApiError(404, "Avatar version not found in history");
        }

        user.profile.avatar = match.url;
        match.uploadedAt = new Date();
        user.markModified("profile");
        await user.save();

        return res.status(200).json(new ApiResponse(200, sanitizeUser(user), "Previous avatar restored successfully"));
    } catch (error) {
        next(error);
    }
};

export const deleteAvatarVersion = async (req, res, next) => {
    try {
        const { versionId } = req.params;
        const user = await User.findById(req.user._id);
        if (!user) throw new ApiError(404, "User not found");

        const history = user.profile?.avatarHistory || [];
        const match = history.find((item) => item._id?.toString() === versionId);
        if (!match) {
            throw new ApiError(404, "Avatar version not found in history");
        }

        user.profile.avatarHistory = history.filter((item) => item._id?.toString() !== versionId);
        if (user.profile.avatar === match.url) {
            user.profile.avatar = "";
        }
        user.markModified("profile");
        await user.save();

        return res.status(200).json(new ApiResponse(200, sanitizeUser(user), "Avatar version removed from history"));
    } catch (error) {
        next(error);
    }
};

/* ---------- SETTINGS ---------- */
export const updateSettings = async (req, res, next) => {
    try {
        const user = await User.findById(req.user._id);
        if (!user) throw new ApiError(404, "User not found");

        const { userId, preferences, notifications, billing, privacy } = req.body;

        if (userId !== undefined) {
            const usernameVal = validateUsername(userId);
            if (!usernameVal.isValid) {
                throw new ApiError(400, usernameVal.error);
            }
            const normalizedUserId = usernameVal.normalized;
            if (normalizedUserId !== user.userId && (await User.exists({ userId: normalizedUserId, _id: { $ne: user._id } }))) {
                throw new ApiError(409, "User ID is already taken");
            }
            user.userId = normalizedUserId;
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
                ...(preferences.numberFormat ? { numberFormat: preferences.numberFormat.trim() } : {}),
            };
            user.markModified("settings.preferences");
        }

        if (notifications) {
            user.settings.notifications = {
                ...(user.settings.notifications || {}),
                ...notifications,
                inApp: {
                    ...(user.settings.notifications?.inApp || {}),
                    ...(notifications.inApp || {}),
                },
                email: {
                    ...(user.settings.notifications?.email || {}),
                    ...(notifications.email || {}),
                },
                sms: {
                    ...(user.settings.notifications?.sms || {}),
                    ...(notifications.sms || {}),
                },
                push: {
                    ...(user.settings.notifications?.push || {}),
                    ...(notifications.push || {}),
                },
            };
            user.markModified("settings.notifications");

            if (notifications.email?.marketing !== undefined && user.email) {
                try {
                    if (notifications.email.marketing) {
                        await subscribeToNewsletter({
                            email: user.email,
                            userId: user._id,
                            source: "account_settings",
                        });
                    } else {
                        await unsubscribeFromNewsletter({
                            email: user.email,
                            userId: user._id,
                        });
                    }
                } catch {
                    // Non-blocking sync with NewsletterSubscriber
                }
            }
        }

        if (billing) {
            const { paymentMethods: _pm, ...cleanBilling } = billing;
            if (cleanBilling.zip && String(cleanBilling.zip).trim()) {
                const zipCheck = validatePostalCode(cleanBilling.zip, cleanBilling.country || user.settings?.billing?.country);
                if (!zipCheck.isValid) {
                    throw new ApiError(400, zipCheck.error);
                }
            }
            user.settings.billing = {
                ...(user.settings.billing || {}),
                ...cleanBilling,
            };
            user.markModified("settings.billing");
        }

        if (privacy && typeof privacy === "object") {
            user.privacy = mergePrivacySettings(user.privacy, privacy);
            user.markModified("privacy");
        }

        user.markModified("settings");
        await user.save();
        return res.status(200).json(new ApiResponse(200, sanitizeUser(user), "Settings updated successfully"));
    } catch (error) {
        if (error.code === 11000) {
            if (error.keyPattern?.userId || /userId/.test(error.message)) {
                return next(new ApiError(409, "User ID is already taken"));
            }
            if (error.keyPattern?.email || /email/.test(error.message)) {
                return next(new ApiError(409, "Email is already registered"));
            }
            return next(new ApiError(409, "Conflicting user data"));
        }
        next(error);
    }
};

/* ---------- ORGANIZER ---------- */
export const updateOrganizerProfile = async (req, res, next) => {
    try {
        const user = await User.findById(req.user._id);
        if (!user) throw new ApiError(404, "User not found");
        if (user.role !== "organizer") {
            throw new ApiError(403, "Only organizers can update organizer profile");
        }

        const existingOrg = user.organizerProfile?.toObject
            ? user.organizerProfile.toObject()
            : (user.organizerProfile || {});

        const body = req.body || {};
        const nextOrg = { ...existingOrg };

        if (body.experience !== undefined) {
            nextOrg.experience = body.experience;
        }
        if (Array.isArray(body.eventTypes)) {
            nextOrg.eventTypes = body.eventTypes;
        }
        if (body.personalInfo && typeof body.personalInfo === "object") {
            nextOrg.personalInfo = {
                ...(existingOrg.personalInfo || {}),
                ...(body.personalInfo.dateOfBirth !== undefined
                    ? { dateOfBirth: body.personalInfo.dateOfBirth }
                    : {}),
            };
        }
        if (body.businessInfo && typeof body.businessInfo === "object") {
            const ALLOWED_BUSINESS_FIELDS = ["businessName", "businessType", "address", "phone", "email", "website"];
            const safeBusinessPatch = {};
            for (const field of ALLOWED_BUSINESS_FIELDS) {
                if (body.businessInfo[field] !== undefined) {
                    safeBusinessPatch[field] = body.businessInfo[field];
                }
            }
            nextOrg.businessInfo = {
                ...(existingOrg.businessInfo || {}),
                ...safeBusinessPatch,
            };
        }
        if (body.venueInfo && typeof body.venueInfo === "object") {
            const ALLOWED_VENUE_FIELDS = ["name", "type", "address", "capacity", "costPerDay", "description", "photos"];
            const safeVenuePatch = {};
            for (const field of ALLOWED_VENUE_FIELDS) {
                if (body.venueInfo[field] !== undefined) {
                    safeVenuePatch[field] = body.venueInfo[field];
                }
            }
            nextOrg.venueInfo = {
                ...(existingOrg.venueInfo || {}),
                ...safeVenuePatch,
            };
        }

        // Preserve authoritative moderation/approval fields server-side
        user.organizerProfile = nextOrg;

        const org = user.organizerProfile;
        const isCompleted = Boolean(
            org.businessInfo?.businessName?.trim() &&
            org.businessInfo?.phone?.trim() &&
            org.businessInfo?.address?.trim()
        );

        user.organizerProfile.isCompleted = isCompleted;
        if (isCompleted) {
            user.profileStatus = "completed";
        }
        user.markModified("organizerProfile");

        if (isCompleted) {
            await Notification.updateMany(
                { recipient: user._id, type: "organizer_profile_incomplete" },
                { $set: { isRead: true, readAt: new Date() } }
            );
        }

        await user.save();
        return res.status(200).json(new ApiResponse(200, sanitizeUser(user), "Organizer profile updated successfully"));
    } catch (error) {
        next(error);
    }
};

/* ---------- PASSWORD ---------- */
export const updatePassword = async (req, res, next) => {
    try {
        const { currentPassword, newPassword } = req.body;
        if (!currentPassword || !newPassword || newPassword.length < 8) {
            throw new ApiError(400, "Current password and a new password of at least 8 characters are required");
        }

        const user = await User.findById(req.user._id).select("+password +security.passwordHistory");
        if (!user || !(await bcrypt.compare(currentPassword, user.password))) {
            throw new ApiError(401, "Current password is incorrect");
        }

        // Block reusing current password or any of the last 3 previous passwords
        const previousHashes = Array.isArray(user.security?.passwordHistory)
            ? user.security.passwordHistory.slice(0, 3)
            : [];
        const candidates = [user.password, ...previousHashes].filter(Boolean);
        for (const oldHash of candidates) {
            if (await bcrypt.compare(newPassword, oldHash)) {
                throw new ApiError(400, "New password cannot reuse any of your last 3 passwords");
            }
        }

        const nextHistory = [user.password, ...previousHashes].filter(Boolean).slice(0, 3);
        if (!user.security) user.security = {};
        user.security.passwordHistory = nextHistory;
        user.password = await bcrypt.hash(newPassword, 10);
        user.markModified("security");
        await user.save();
        return res.status(200).json(new ApiResponse(200, null, "Password updated successfully"));
    } catch (error) {
        next(error);
    }
};

/* ---------- REAL 2FA TOTP (Section 17) ---------- */
export const setupTwoFactor = async (req, res, next) => {
    try {
        const user = await User.findById(req.user._id);
        if (!user) throw new ApiError(404, "User not found");

        const secret = generateBase32Secret(20);
        const otpauthUrl = generateTOTPUri(user.email, secret, "Frontrow");
        const qrCodeUrl = await qrcode.toDataURL(otpauthUrl);

        user.security.temp2FASecret = secret;
        await user.save();

        return res.status(200).json(
            new ApiResponse(200, { secret, qrCodeUrl }, "2FA setup initiated successfully")
        );
    } catch (error) {
        next(error);
    }
};

export const verifyTwoFactor = async (req, res, next) => {
    try {
        const { token } = req.body;
        if (!token) {
            throw new ApiError(400, "Verification code is required");
        }

        const user = await User.findById(req.user._id).select("+security.temp2FASecret");
        if (!user || !user.security?.temp2FASecret) {
            throw new ApiError(400, "No pending 2FA setup found. Please initiate setup first.");
        }

        const isValid = verifyTOTP(user.security.temp2FASecret, token);
        if (!isValid) {
            throw new ApiError(400, "Invalid verification code. Please check your authenticator app.");
        }

        user.security.twoFactorEnabled = true;
        user.security.twoFactorSecret = user.security.temp2FASecret;
        user.security.temp2FASecret = undefined;
        await user.save();

        return res.status(200).json(
            new ApiResponse(200, sanitizeUser(user), "Two-factor authentication enabled successfully")
        );
    } catch (error) {
        next(error);
    }
};

export const disableTwoFactor = async (req, res, next) => {
    try {
        const { password } = req.body;
        if (!password) {
            throw new ApiError(400, "Password is required to disable two-factor authentication");
        }

        const user = await User.findById(req.user._id);
        if (!user || !(await bcrypt.compare(password, user.password))) {
            throw new ApiError(401, "Incorrect password");
        }

        user.security.twoFactorEnabled = false;
        user.security.twoFactorSecret = undefined;
        user.security.temp2FASecret = undefined;
        await user.save();

        return res.status(200).json(
            new ApiResponse(200, sanitizeUser(user), "Two-factor authentication disabled successfully")
        );
    } catch (error) {
        next(error);
    }
};

export const updateTwoFactor = async (req, res, next) => {
    try {
        const enabled = Boolean(req.body?.enabled);
        const { password, token } = req.body || {};

        const user = await User.findById(req.user._id).select("+security.twoFactorSecret +security.temp2FASecret");
        if (!user) throw new ApiError(404, "User not found");
        if (!user.security) user.security = {};

        if (!enabled) {
            if (!password && !token) {
                throw new ApiError(
                    400,
                    "Password or 2FA verification code is required to disable two-factor authentication"
                );
            }
            let verified = false;
            if (password) {
                verified = await bcrypt.compare(String(password), user.password);
            } else if (token && user.security.twoFactorSecret) {
                verified = verifyTOTP(user.security.twoFactorSecret, token);
            }
            if (!verified) {
                throw new ApiError(401, "Invalid password or verification code");
            }
            user.security.twoFactorEnabled = false;
            user.security.twoFactorSecret = undefined;
            user.security.temp2FASecret = undefined;
        } else {
            if (!user.security.twoFactorSecret) {
                if (token && user.security.temp2FASecret && verifyTOTP(user.security.temp2FASecret, token)) {
                    user.security.twoFactorSecret = user.security.temp2FASecret;
                    user.security.temp2FASecret = undefined;
                } else {
                    throw new ApiError(
                        400,
                        "Complete 2FA authenticator setup and verification before enabling two-factor authentication"
                    );
                }
            }
            user.security.twoFactorEnabled = true;
        }

        user.markModified("security");
        await user.save();
        return res.status(200).json(new ApiResponse(200, sanitizeUser(user), "Two-factor settings updated"));
    } catch (error) {
        next(error);
    }
};

/* ---------- ACTIVE SESSIONS (Section 18) ---------- */
export const getSessions = async (req, res, next) => {
    try {
        const user = await User.findById(req.user._id);
        if (!user) throw new ApiError(404, "User not found");

        const rawSessions = user.sessions || [];
        const seen = new Set();
        const deduplicated = [];

        for (const s of rawSessions) {
            if (s.isRevoked) continue;
            if (s.expiresAt && new Date(s.expiresAt) < new Date()) continue;
            const key = s.sessionId || `${s.browser}-${s.os}-${s.device}-${s.ip}`;
            if (!seen.has(key)) {
                seen.add(key);
                deduplicated.push(s);
            }
        }

        const sessions = deduplicated.map((s) => ({
            sessionId: s.sessionId,
            browser: s.browser || "Web Browser",
            os: s.os || "Computer",
            device: s.device || "Desktop",
            ip: s.ip || "127.0.0.1",
            userAgent: s.userAgent,
            lastActive: s.lastActive,
            createdAt: s.createdAt,
            expiresAt: s.expiresAt,
            isCurrent: s.sessionId === req.sessionId,
        }));

        return res.status(200).json(
            new ApiResponse(200, { sessions }, "Sessions fetched successfully")
        );
    } catch (error) {
        next(error);
    }
};

export const sessionHeartbeat = async (req, res, next) => {
    try {
        if (!req.user || !req.sessionId) {
            throw new ApiError(401, "Not authorized");
        }

        const now = new Date();
        await User.updateOne(
            { _id: req.user._id, "sessions.sessionId": req.sessionId },
            { $set: { "sessions.$.lastActive": now } }
        ).exec();

        return res.status(200).json(
            new ApiResponse(200, { lastActive: now, sessionId: req.sessionId }, "Heartbeat recorded successfully")
        );
    } catch (error) {
        next(error);
    }
};

export const revokeSession = async (req, res, next) => {
    try {
        const { sessionId } = req.params;
        const user = await User.findById(req.user._id);
        if (!user) throw new ApiError(404, "User not found");

        user.sessions = (user.sessions || []).filter((s) => s.sessionId !== sessionId);
        user.markModified("sessions");
        await user.save();

        return res.status(200).json(
            new ApiResponse(200, null, "Session revoked successfully")
        );
    } catch (error) {
        next(error);
    }
};

export const revokeOtherSessions = async (req, res, next) => {
    try {
        const user = await User.findById(req.user._id);
        if (!user) throw new ApiError(404, "User not found");

        user.sessions = (user.sessions || []).filter((s) => s.sessionId === req.sessionId);
        user.markModified("sessions");
        await user.save();

        return res.status(200).json(
            new ApiResponse(200, null, "Other sessions revoked successfully")
        );
    } catch (error) {
        next(error);
    }
};

/* ---------- BILLING & PAYMENT METHODS (Section 16) ---------- */
export const getBilling = async (req, res, next) => {
    try {
        const user = await User.findById(req.user._id);
        if (!user) throw new ApiError(404, "User not found");

        const billing = user.settings?.billing || {};
        return res.status(200).json(
            new ApiResponse(200, { billing }, "Billing information fetched successfully")
        );
    } catch (error) {
        next(error);
    }
};

export const updateBilling = async (req, res, next) => {
    try {
        const user = await User.findById(req.user._id);
        if (!user) throw new ApiError(404, "User not found");

        const { address, city, state, zip, country, taxId, businessName } = req.body;
        if (zip !== undefined && String(zip).trim()) {
            const zipCheck = validatePostalCode(zip, country ?? user.settings?.billing?.country);
            if (!zipCheck.isValid) {
                throw new ApiError(400, zipCheck.error);
            }
        }

        if (!user.settings) user.settings = {};
        user.settings.billing = {
            ...(user.settings.billing || {}),
            ...(address !== undefined ? { address } : {}),
            ...(city !== undefined ? { city } : {}),
            ...(state !== undefined ? { state } : {}),
            ...(zip !== undefined ? { zip } : {}),
            ...(country !== undefined ? { country } : {}),
            ...(taxId !== undefined ? { taxId } : {}),
            ...(businessName !== undefined ? { businessName } : {}),
        };
        user.markModified("settings.billing");
        user.markModified("settings");
        await user.save();

        return res.status(200).json(
            new ApiResponse(200, { billing: user.settings.billing }, "Billing information updated successfully")
        );
    } catch (error) {
        next(error);
    }
};

const VALID_ADDRESS_LABELS = ["Main", "Home", "Office", "Work", "Billing", "Other"];

/**
 * Normalizes a saved address label & validates required fields.
 */
function parseAddressPayload(body = {}) {
    const rawLabel = String(body.label || "Main").trim();
    const label = VALID_ADDRESS_LABELS.includes(rawLabel) ? rawLabel : "Other";
    const customLabel =
        label === "Other"
            ? String(body.customLabel || (rawLabel !== "Other" ? rawLabel : "")).trim().slice(0, 40)
            : "";

    const street = String(body.street || "").trim();
    const city = String(body.city || "").trim();
    const state = String(body.state || "").trim();
    const zipCode = String(body.zipCode || "").trim();
    const country = String(body.country || "").trim();

    if (!street || !city || !state || !zipCode) {
        throw new ApiError(400, "Street, city, state, and zip code are required");
    }

    const zipCheck = validatePostalCode(zipCode, country);
    if (!zipCheck.isValid) {
        throw new ApiError(400, zipCheck.error);
    }

    return { label, customLabel, street, city, state, zipCode, country };
}

export const getSavedAddresses = async (req, res, next) => {
    try {
        const user = await User.findById(req.user._id);
        if (!user) throw new ApiError(404, "User not found");

        return res.status(200).json(
            new ApiResponse(200, { addresses: user.settings?.addresses || [] }, "Saved addresses fetched successfully")
        );
    } catch (error) {
        next(error);
    }
};

export const addSavedAddress = async (req, res, next) => {
    try {
        const parsed = parseAddressPayload(req.body);
        const user = await User.findById(req.user._id);
        if (!user) throw new ApiError(404, "User not found");

        if (!user.settings) user.settings = {};
        if (!Array.isArray(user.settings.addresses)) user.settings.addresses = [];

        const shouldBeDefault = Boolean(req.body?.isDefault) || user.settings.addresses.length === 0;
        if (shouldBeDefault) {
            user.settings.addresses.forEach((addr) => {
                addr.isDefault = false;
            });
        }

        user.settings.addresses.push({
            ...parsed,
            isDefault: shouldBeDefault,
        });
        user.markModified("settings.addresses");
        await user.save();

        return res.status(201).json(
            new ApiResponse(201, { addresses: user.settings.addresses }, "Address saved successfully")
        );
    } catch (error) {
        next(error);
    }
};

export const updateSavedAddress = async (req, res, next) => {
    try {
        const { id } = req.params;
        const user = await User.findById(req.user._id);
        if (!user) throw new ApiError(404, "User not found");

        const target = user.settings?.addresses?.find((a) => a._id.toString() === id);
        if (!target) throw new ApiError(404, "Saved address not found");

        const parsed = parseAddressPayload({
            label: req.body?.label ?? target.label,
            customLabel: req.body?.customLabel ?? target.customLabel,
            street: req.body?.street ?? target.street,
            city: req.body?.city ?? target.city,
            state: req.body?.state ?? target.state,
            zipCode: req.body?.zipCode ?? target.zipCode,
            country: req.body?.country ?? target.country,
        });

        Object.assign(target, parsed);

        if (req.body?.isDefault === true) {
            user.settings.addresses.forEach((a) => {
                a.isDefault = a._id.toString() === id;
            });
        }

        user.markModified("settings.addresses");
        await user.save();

        return res.status(200).json(
            new ApiResponse(200, { addresses: user.settings.addresses }, "Address updated successfully")
        );
    } catch (error) {
        next(error);
    }
};

export const setDefaultSavedAddress = async (req, res, next) => {
    try {
        const { id } = req.params;
        const user = await User.findById(req.user._id);
        if (!user) throw new ApiError(404, "User not found");

        let found = false;
        (user.settings?.addresses || []).forEach((a) => {
            if (a._id.toString() === id) {
                a.isDefault = true;
                found = true;
            } else {
                a.isDefault = false;
            }
        });

        if (!found) throw new ApiError(404, "Saved address not found");

        user.markModified("settings.addresses");
        await user.save();

        return res.status(200).json(
            new ApiResponse(200, { addresses: user.settings.addresses }, "Default address updated")
        );
    } catch (error) {
        next(error);
    }
};

export const removeSavedAddress = async (req, res, next) => {
    try {
        const { id } = req.params;
        const user = await User.findById(req.user._id);
        if (!user) throw new ApiError(404, "User not found");

        const current = user.settings?.addresses || [];
        const targetExists = current.some((a) => a._id.toString() === id);
        if (!targetExists) throw new ApiError(404, "Saved address not found");

        const wasDefault = current.some((a) => a._id.toString() === id && a.isDefault);
        user.settings.addresses = current.filter((a) => a._id.toString() !== id);

        if (wasDefault && user.settings.addresses.length > 0) {
            user.settings.addresses[0].isDefault = true;
        }

        user.markModified("settings.addresses");
        await user.save();

        return res.status(200).json(
            new ApiResponse(200, { addresses: user.settings.addresses }, "Saved address removed successfully")
        );
    } catch (error) {
        next(error);
    }
};

/* ---------- SAVED EVENTS / BOOKMARKS ---------- */
export const getSavedEvents = async (req, res, next) => {
    try {
        const user = await User.findById(req.user._id)
            .populate({
                path: "savedEvents",
                match: { isDeleted: false },
                select: "title slug date startTime durationHours timezone currency originalCurrency currencyRateMode lockedExchangeRates location images tickets categories rating bookingsCount approvalStatus eventType",
                populate: { path: "categories", select: "name slug" },
            })
            .select("savedEvents")
            .lean();

        const savedEvents = (user?.savedEvents || []).filter(Boolean);
        return res.status(200).json(
            new ApiResponse(
                200,
                {
                    savedEvents,
                    savedEventIds: savedEvents.map((e) => String(e._id)),
                },
                "Saved events fetched successfully"
            )
        );
    } catch (error) {
        next(error);
    }
};

export const toggleSavedEvent = async (req, res, next) => {
    try {
        const { eventId } = req.params;
        if (!isStrictObjectId(eventId)) {
            throw new ApiError(400, "Invalid event ID");
        }

        const event = await Event.findOne({ _id: eventId, isDeleted: false }).select("_id title");
        if (!event) {
            throw new ApiError(404, "Event not found");
        }

        const user = await User.findById(req.user._id);
        if (!user) throw new ApiError(404, "User not found");

        const existingIds = (user.savedEvents || []).map((id) => String(id));
        const isAlreadySaved = existingIds.includes(String(eventId));

        if (isAlreadySaved) {
            user.savedEvents = (user.savedEvents || []).filter((id) => String(id) !== String(eventId));
        } else {
            user.savedEvents = [...(user.savedEvents || []), event._id];
        }
        user.markModified("savedEvents");
        await user.save();

        const populated = await User.findById(req.user._id)
            .populate({
                path: "savedEvents",
                match: { isDeleted: false },
                select: "title slug date startTime durationHours timezone currency originalCurrency currencyRateMode lockedExchangeRates location images tickets categories rating bookingsCount approvalStatus eventType",
                populate: { path: "categories", select: "name slug" },
            })
            .select("savedEvents")
            .lean();

        const savedEvents = (populated?.savedEvents || []).filter(Boolean);

        return res.status(200).json(
            new ApiResponse(
                200,
                {
                    saved: !isAlreadySaved,
                    savedEvents,
                    savedEventIds: savedEvents.map((e) => String(e._id)),
                },
                !isAlreadySaved ? "Event saved to your bookmarks" : "Event removed from bookmarks"
            )
        );
    } catch (error) {
        next(error);
    }
};

/* ---------- RECENT ACTIVITIES FEED ---------- */
const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;
const ACTIVITY_FEED_LIMIT = 30;

export const getUserActivity = async (req, res, next) => {
    try {
        const userId = req.user._id;
        const cutoffDate = new Date(Date.now() - THIRTY_DAYS_MS);
        const [bookings, notifications, userDoc] = await Promise.all([
            Booking.find({
                user: userId,
                $or: [
                    { updatedAt: { $gte: cutoffDate } },
                    { createdAt: { $gte: cutoffDate } },
                    { "checkIn.checkedInAt": { $gte: cutoffDate } },
                ],
            })
                .populate("event", "title slug date images")
                .sort({ updatedAt: -1 })
                .limit(ACTIVITY_FEED_LIMIT)
                .lean(),
            Notification.find({
                recipient: userId,
                createdAt: { $gte: cutoffDate },
            })
                .sort({ createdAt: -1 })
                .limit(ACTIVITY_FEED_LIMIT)
                .lean(),
            User.findById(userId)
                .populate("savedEvents", "title slug date")
                .select("savedEvents updatedAt")
                .lean(),
        ]);

        const activities = [];

        for (const b of bookings) {
            const eventTitle = b.event?.title || b.historicalSnapshot?.title || "Event";
            const slug = b.event?.slug || "";
            const eventId = b.event?._id || null;

            if (b.status === "cancelled") {
                activities.push({
                    id: `bk_cancel_${b._id}`,
                    type: "booking_cancelled",
                    title: "Booking Cancelled",
                    description: `Cancelled ${b.ticket?.quantity || 1} × ${b.ticket?.name || "Ticket"} for "${eventTitle}"`,
                    timestamp: b.updatedAt || b.createdAt,
                    eventId,
                    eventSlug: slug,
                    bookingId: b._id,
                });
            } else {
                activities.push({
                    id: `bk_confirm_${b._id}`,
                    type: "booking_confirmed",
                    title: "Ticket Booked",
                    description: `Reserved ${b.ticket?.quantity || 1} × ${b.ticket?.name || "Ticket"} for "${eventTitle}"`,
                    timestamp: b.createdAt,
                    eventId,
                    eventSlug: slug,
                    bookingId: b._id,
                });
            }

            if (b.checkIn?.isCheckedIn && b.checkIn?.checkedInAt) {
                activities.push({
                    id: `bk_checkin_${b._id}`,
                    type: "ticket_checked_in",
                    title: "Event Check-In",
                    description: `Checked in to "${eventTitle}"${b.checkIn.gateLabel ? ` at ${b.checkIn.gateLabel}` : ""}`,
                    timestamp: b.checkIn.checkedInAt,
                    eventId,
                    eventSlug: slug,
                    bookingId: b._id,
                });
            }
        }

        for (const n of notifications) {
            activities.push({
                id: `notif_${n._id}`,
                type: n.type || "notification",
                title: n.title || "Notification",
                description: n.message || "",
                timestamp: n.createdAt,
                eventId: n.data?.eventId || null,
                eventSlug: n.data?.slug || "",
                isRead: Boolean(n.isRead),
            });
        }

        for (const ev of userDoc?.savedEvents || []) {
            if (!ev) continue;
            activities.push({
                id: `saved_${ev._id}`,
                type: "event_saved",
                title: "Event Bookmarked",
                description: `Saved "${ev.title}" to your wishlist`,
                timestamp: userDoc.updatedAt || new Date(),
                eventId: ev._id,
                eventSlug: ev.slug || "",
            });
        }

        const recentActivities = activities
            .filter((item) => item.timestamp && new Date(item.timestamp) >= cutoffDate)
            .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp))
            .slice(0, ACTIVITY_FEED_LIMIT);

        return res.status(200).json(
            new ApiResponse(
                200,
                {
                    activities: recentActivities,
                    windowDays: 30,
                    limit: ACTIVITY_FEED_LIMIT,
                },
                "Recent activity feed fetched successfully"
            )
        );
    } catch (error) {
        next(error);
    }
};

export const getOrganizerActivity = async (req, res, next) => {
    try {
        const organizerId = req.user._id;
        const cutoffDate = new Date(Date.now() - THIRTY_DAYS_MS);
        const [events, bookings, notifications, payouts] = await Promise.all([
            Event.find({
                organizer: organizerId,
                isDeleted: false,
                $or: [
                    { updatedAt: { $gte: cutoffDate } },
                    { createdAt: { $gte: cutoffDate } },
                ],
            })
                .select("title slug approvalStatus date updatedAt createdAt bookingsCount")
                .sort({ updatedAt: -1 })
                .limit(ACTIVITY_FEED_LIMIT)
                .lean(),
            Booking.find({
                organizer: organizerId,
                $or: [
                    { updatedAt: { $gte: cutoffDate } },
                    { createdAt: { $gte: cutoffDate } },
                    { "checkIn.checkedInAt": { $gte: cutoffDate } },
                ],
            })
                .populate("event", "title slug isDeleted")
                .populate("user", "profile.firstName profile.lastName")
                .sort({ updatedAt: -1 })
                .limit(ACTIVITY_FEED_LIMIT)
                .lean(),
            Notification.find({
                recipient: organizerId,
                createdAt: { $gte: cutoffDate },
            })
                .sort({ createdAt: -1 })
                .limit(ACTIVITY_FEED_LIMIT)
                .lean(),
            OrganizerPayout.find({
                organizer: organizerId,
                $or: [
                    { updatedAt: { $gte: cutoffDate } },
                    { createdAt: { $gte: cutoffDate } },
                ],
            })
                .sort({ updatedAt: -1 })
                .limit(ACTIVITY_FEED_LIMIT)
                .lean(),
        ]);

        const activities = [];

        for (const ev of events) {
            activities.push({
                id: `org_ev_${ev._id}`,
                type:
                    ev.approvalStatus === "approved"
                        ? "event_approved"
                        : ev.approvalStatus === "rejected"
                        ? "event_rejected"
                        : "event_created",
                title:
                    ev.approvalStatus === "approved"
                        ? "Event Published"
                        : ev.approvalStatus === "rejected"
                        ? "Event Needs Revision"
                        : "Event Submitted",
                description: `"${ev.title}" (${ev.bookingsCount || 0} ticket${ev.bookingsCount === 1 ? "" : "s"} sold)`,
                timestamp: ev.updatedAt || ev.createdAt,
                eventId: ev._id,
                eventSlug: ev.slug || "",
            });
        }

        for (const b of bookings) {
            const attendeeName = b.user
                ? `${b.user.profile?.firstName || ""} ${b.user.profile?.lastName || ""}`.trim()
                : `${b.attendee?.first_name || ""} ${b.attendee?.last_name || ""}`.trim() || "Attendee";
            const evTitle = b.event?.title || b.historicalSnapshot?.title || "Event";

            if (b.checkIn?.isCheckedIn) {
                activities.push({
                    id: `org_checkin_${b._id}`,
                    type: "ticket_checkin",
                    title: "Attendee Checked In",
                    description: `${attendeeName} checked in to "${evTitle}"`,
                    timestamp: b.checkIn.checkedInAt || b.updatedAt,
                    eventId: b.event?._id || null,
                    eventSlug: b.event?.slug || "",
                });
            } else if (b.status === "cancelled") {
                activities.push({
                    id: `org_cancel_${b._id}`,
                    type: "booking_cancelled",
                    title: "Booking Cancelled",
                    description: `${attendeeName} cancelled ${b.ticket?.name || "ticket"} for "${evTitle}"`,
                    timestamp: b.updatedAt || b.createdAt,
                    eventId: b.event?._id || null,
                    eventSlug: b.event?.slug || "",
                });
            } else {
                activities.push({
                    id: `org_book_${b._id}`,
                    type: "booking_received",
                    title: "New Ticket Booking",
                    description: `${attendeeName} booked ${b.ticket?.quantity || 1} × ${b.ticket?.name || "Ticket"} for "${evTitle}"`,
                    timestamp: b.createdAt,
                    eventId: b.event?._id || null,
                    eventSlug: b.event?.slug || "",
                });
            }
        }

        for (const p of payouts) {
            const methodLabel =
                p.primaryMethod === "upi"
                    ? "UPI"
                    : p.primaryMethod === "razorpay_linked"
                    ? "Razorpay Linked"
                    : "Bank Transfer";
            const scheduleLabel =
                p.payoutSchedule === "per_booking"
                    ? "Per Booking"
                    : p.payoutSchedule === "during_event"
                    ? `During Event (${p.duringEventAdvancePercent || 50}% advance)`
                    : "After Event";
            activities.push({
                id: `org_payout_${p._id}`,
                type: "payout_update",
                title: `Payout Account ${p.status || "pending"}`,
                description: `${methodLabel} • ${scheduleLabel}`,
                timestamp: p.updatedAt || p.createdAt,
            });
        }

        for (const n of notifications) {
            activities.push({
                id: `org_notif_${n._id}`,
                type: n.type || "notification",
                title: n.title || "Notification",
                description: n.message || "",
                timestamp: n.createdAt,
                isRead: Boolean(n.isRead),
            });
        }

        const recentActivities = activities
            .filter((item) => item.timestamp && new Date(item.timestamp) >= cutoffDate)
            .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp))
            .slice(0, ACTIVITY_FEED_LIMIT);

        return res.status(200).json(
            new ApiResponse(
                200,
                {
                    activities: recentActivities,
                    windowDays: 30,
                    limit: ACTIVITY_FEED_LIMIT,
                },
                "Organizer activity feed fetched successfully"
            )
        );
    } catch (error) {
        next(error);
    }
};

/* ---------- ORGANIZER APPLICATION DRAFT (PARTIAL PROGRESS) ---------- */
export const getOrganizerApplicationDraft = async (req, res, next) => {
    try {
        const user = await User.findById(req.user._id).select("organizerApplicationDraft").lean();
        if (!user) throw new ApiError(404, "User not found");
        return res.status(200).json(
            new ApiResponse(200, { draft: user.organizerApplicationDraft || null }, "Application draft fetched")
        );
    } catch (error) {
        next(error);
    }
};

export const saveOrganizerApplicationDraft = async (req, res, next) => {
    try {
        const user = await User.findById(req.user._id);
        if (!user) throw new ApiError(404, "User not found");

        const incoming = req.body?.draft ?? req.body ?? {};
        user.organizerApplicationDraft = {
            ...(user.organizerApplicationDraft || {}),
            ...incoming,
            updatedAt: new Date().toISOString(),
        };
        user.markModified("organizerApplicationDraft");
        await user.save();

        return res.status(200).json(
            new ApiResponse(200, { draft: user.organizerApplicationDraft }, "Application draft saved")
        );
    } catch (error) {
        next(error);
    }
};

export const clearOrganizerApplicationDraft = async (req, res, next) => {
    try {
        await User.updateOne({ _id: req.user._id }, { $set: { organizerApplicationDraft: null } });
        return res.status(200).json(
            new ApiResponse(200, { draft: null }, "Application draft cleared")
        );
    } catch (error) {
        next(error);
    }
};

/* ---------- ORGANIZER PAYOUT PREFERENCES ---------- */
export const getOrganizerPayoutPreferences = async (req, res, next) => {
    try {
        const [payoutDoc, user] = await Promise.all([
            OrganizerPayout.findOne({ organizer: req.user._id }).lean(),
            User.findById(req.user._id).select("organizerProfile.payoutPreferences").lean(),
        ]);

        const payout = payoutDoc || user?.organizerProfile?.payoutPreferences || null;
        return res.status(200).json(
            new ApiResponse(200, { payout }, "Organizer payout settings fetched")
        );
    } catch (error) {
        next(error);
    }
};

export const updateOrganizerPayoutPreferences = async (req, res, next) => {
    try {
        const {
            primaryMethod = "bank",
            payoutSchedule = "after_event",
            duringEventAdvancePercent = 50,
            bank = {},
            upi = {},
            razorpayAccountId = "",
        } = req.body || {};

        if (!["bank", "upi", "razorpay_linked"].includes(primaryMethod)) {
            throw new ApiError(400, "Invalid payout method");
        }
        if (!["after_event", "during_event", "per_booking"].includes(payoutSchedule)) {
            throw new ApiError(400, "Invalid payout schedule");
        }

        const payoutPayload = {
            primaryMethod,
            payoutSchedule,
            duringEventAdvancePercent: Math.min(90, Math.max(10, Number(duringEventAdvancePercent) || 50)),
            bank: {
                accountHolder: String(bank.accountHolder || "").trim(),
                accountNumber: String(bank.accountNumber || "").trim(),
                ifsc: String(bank.ifsc || "").trim().toUpperCase(),
                bankName: String(bank.bankName || "").trim(),
            },
            upi: {
                vpa: String(upi.vpa || "").trim(),
                accountHolder: String(upi.accountHolder || "").trim(),
            },
            ...(razorpayAccountId ? { razorpayAccountId: String(razorpayAccountId).trim() } : {}),
        };

        const payoutDoc = await OrganizerPayout.findOneAndUpdate(
            { organizer: req.user._id },
            {
                $set: {
                    ...payoutPayload,
                    organizer: req.user._id,
                },
            },
            { new: true, upsert: true, setDefaultsOnInsert: true }
        );

        await User.updateOne(
            { _id: req.user._id },
            { $set: { "organizerProfile.payoutPreferences": payoutPayload } }
        );

        return res.status(200).json(
            new ApiResponse(200, { payout: payoutDoc }, "Organizer payout settings updated")
        );
    } catch (error) {
        next(error);
    }
};