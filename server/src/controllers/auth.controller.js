import crypto from "crypto";
import jwt from "jsonwebtoken";
import User from "../models/User.js";
import ScannerAccess from "../models/ScannerAccess.js";
import bcrypt from "bcryptjs";
import generateToken from "../utils/generateToken.js";
import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { verifyTOTP } from "../utils/totp.js";
import { parseUserAgent } from "../utils/deviceParser.js";
import { validatePreferences } from "../utils/preferenceValidation.js";
import { getEffectiveUserPermissions } from "../middleware/permission.middleware.js";
import {
    DEFAULT_ROLE_PERMISSIONS,
    getPendingOrganizerPermissions,
} from "../config/permissions.js";
import RolePermission from "../models/RolePermission.js";
import { validateUsername, normalizeUsername } from "../utils/usernameValidation.js";
import { setAuthCookie, clearAuthCookie } from "../utils/cookies.js";
import { sendNotification } from "../services/notification.service.js";
import { isTokenJtiRedeemed, redeemTokenJti } from "../utils/tokenNonceStore.js";

function maskEmail(email = "") {
    const clean = String(email || "").trim();
    const atIdx = clean.indexOf("@");
    if (atIdx <= 0) return clean;
    const local = clean.slice(0, atIdx);
    const domain = clean.slice(atIdx + 1);
    const visible = local.length <= 2 ? local.charAt(0) : local.slice(0, 2);
    return `${visible}***@${domain}`;
}

function extractRecoveryToken(req) {
    const queryToken = req.query?.recoveryToken;
    if (queryToken && typeof queryToken === "string") return queryToken.trim();
    const bodyToken = req.body?.recoveryToken;
    if (bodyToken && typeof bodyToken === "string") return bodyToken.trim();
    const authHeader = req.headers?.authorization;
    if (authHeader && typeof authHeader === "string" && authHeader.startsWith("Bearer ")) {
        return authHeader.slice(7).trim();
    }
    const headerToken = req.headers?.["x-recovery-token"];
    if (headerToken && typeof headerToken === "string") return headerToken.trim();
    return "";
}

/**
 * Builds a signed short-lived suspension recovery payload & token for suspended accounts.
 */
export function createSuspensionPayload(user) {
    const recoveryToken = jwt.sign(
        { id: String(user._id), purpose: "suspension_appeal" },
        process.env.JWT_SECRET,
        { expiresIn: "2h" }
    );
    const appeal = user.security?.suspensionAppeal || {};
    return {
        suspended: true,
        reason: user.security?.suspensionReason || "Suspended by administrator",
        suspendedAt: user.security?.suspendedAt || user.security?.deletedAt || null,
        appealStatus: appeal.status || "none",
        appealMessage: appeal.message || "",
        appealSubmittedAt: appeal.submittedAt || null,
        adminNote: appeal.adminNote || "",
        recoveryToken,
    };
}

export const login = async (req, res, next) => {
    try {
        const { identifier, password } = req.body;
        const cleanIdentifier = String(identifier || "").trim().toLowerCase();

        const user = await User.findOne({
            $or: [{ email: cleanIdentifier }, { userId: cleanIdentifier }],
        }).select("+security.twoFactorSecret");

        if (!user) {
            // Check dedicated Gate Scanner Staff credentials (not counted as real user accounts)
            const scanner = await ScannerAccess.findOne({ accessCode: cleanIdentifier })
                .select("+passcodeHash")
                .populate("event", "title slug date");

            if (!scanner) {
                throw new ApiError(401, "Invalid credentials");
            }
            if (!scanner.isActive || scanner.revokedAt) {
                throw new ApiError(403, "This gate scanner pass has been deactivated or revoked");
            }
            if (scanner.scope === "temporary" && scanner.expiresAt && new Date(scanner.expiresAt) <= new Date()) {
                throw new ApiError(403, "This temporary gate scanner pass has expired");
            }
            const isScannerMatch = await bcrypt.compare(password, scanner.passcodeHash);
            if (!isScannerMatch) {
                throw new ApiError(401, "Invalid credentials");
            }

            const parentOrg = await User.findById(scanner.organizer)
                .select("security.accountDeleted")
                .lean();
            if (!parentOrg || parentOrg.security?.accountDeleted) {
                throw new ApiError(403, "Organizer account is unavailable");
            }

            scanner.lastUsedAt = new Date();
            await scanner.save();

            const sessionId = req.body?.sessionId || req.headers["x-session-id"] || crypto.randomUUID();
            const scannerToken = jwt.sign(
                {
                    id: scanner._id,
                    role: "scanner",
                    accountType: "scanner",
                    organizerId: scanner.organizer,
                    scope: scanner.scope,
                    eventId: scanner.event?._id || null,
                    sessionId,
                },
                process.env.JWT_SECRET,
                { expiresIn: scanner.scope === "temporary" ? "24h" : "7d" }
            );

            setAuthCookie(res, scannerToken);
            const scannerUser = {
                _id: scanner._id,
                userId: scanner.accessCode,
                email: null,
                role: "scanner",
                accountType: "scanner",
                isScannerAccount: true,
                organizerId: scanner.organizer,
                scope: scanner.scope,
                allowedEventId: scanner.event?._id ? String(scanner.event._id) : null,
                allowedEventTitle: scanner.event?.title || null,
                gateLabel: scanner.gateLabel || "",
                expiresAt: scanner.expiresAt || null,
                profile: {
                    firstName: scanner.name,
                    lastName: scanner.gateLabel ? `(${scanner.gateLabel})` : "Gate Staff",
                },
                permissions: { ticket_verify: true },
            };

            return res.status(200).json(
                new ApiResponse(200, { token: scannerToken, user: scannerUser }, "Gate scanner sign-in successful")
            );
        }

        const isMatch = await bcrypt.compare(password, user.password);
        if (!isMatch) {
            throw new ApiError(401, "Invalid credentials");
        }

        if (user.security?.accountDeleted) {
            return res.status(403).json({
                statusCode: 403,
                success: false,
                code: "ACCOUNT_SUSPENDED",
                message: "Your account has been suspended. You can review the reason and submit a recovery request.",
                data: createSuspensionPayload(user),
            });
        }

        // Section 17: Two-factor authentication challenge
        if (user.security?.twoFactorEnabled) {
            const tempToken = jwt.sign(
                { id: user._id, is2FAChallenge: true, jti: crypto.randomUUID() },
                process.env.JWT_SECRET,
                { expiresIn: "5m" }
            );
            return res.status(200).json(
                new ApiResponse(
                    200,
                    { requires2FA: true, tempToken },
                    "Two-factor authentication code required"
                )
            );
        }

        // Section 18: Stable DB-backed Session Tracking & Deduplication
        const stableSessionId = req.body?.sessionId || req.headers["x-session-id"] || crypto.randomUUID();
        const { browser, os, device, userAgent } = parseUserAgent(req.headers["user-agent"]);
        const rawIp = req.ip || req.headers["x-forwarded-for"] || "127.0.0.1";
        const ip = String(rawIp).replace(/^.*:/, "") || "127.0.0.1";
        const token = generateToken(user, stableSessionId);
        const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
        const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

        if (!user.sessions) user.sessions = [];

        // Check if an active session already exists for this client or matching device context
        const existingIndex = user.sessions.findIndex(
            (s) => !s.isRevoked && (s.sessionId === stableSessionId || (s.browser === browser && s.os === os && s.device === device && s.ip === ip))
        );

        if (existingIndex !== -1) {
            user.sessions[existingIndex].sessionId = stableSessionId;
            user.sessions[existingIndex].tokenHash = tokenHash;
            user.sessions[existingIndex].ip = ip;
            user.sessions[existingIndex].userAgent = userAgent;
            user.sessions[existingIndex].browser = browser;
            user.sessions[existingIndex].os = os;
            user.sessions[existingIndex].device = device;
            user.sessions[existingIndex].lastActive = new Date();
            user.sessions[existingIndex].expiresAt = expiresAt;
            user.sessions[existingIndex].isRevoked = false;
        } else {
            user.sessions.unshift({
                sessionId: stableSessionId,
                tokenHash,
                ip,
                userAgent,
                browser,
                os,
                device,
                createdAt: new Date(),
                lastActive: new Date(),
                expiresAt,
                isRevoked: false,
            });
        }

        user.sessions = user.sessions.filter((s) => !s.isRevoked).slice(0, 20);
        user.markModified("sessions");
        await user.save();

        const safeUser = user.toObject();
        delete safeUser.password;
        if (safeUser.security) {
            delete safeUser.security.twoFactorSecret;
            delete safeUser.security.temp2FASecret;
        }
        safeUser.permissions = await getEffectiveUserPermissions(user);
        setAuthCookie(res, token);

        return res.status(200).json(
            new ApiResponse(200, { token, user: safeUser }, "Login successful")
        );
    } catch (error) {
        next(error);
    }
};

export const verify2FALogin = async (req, res, next) => {
    try {
        const { tempToken, token } = req.body;
        if (!tempToken || !token) {
            throw new ApiError(400, "Temporary token and 2FA code are required");
        }

        let decoded;
        try {
            decoded = jwt.verify(tempToken, process.env.JWT_SECRET, { algorithms: ["HS256"] });
        } catch {
            throw new ApiError(401, "2FA challenge session has expired or is invalid");
        }

        if (!decoded?.is2FAChallenge || !decoded?.jti) {
            throw new ApiError(401, "Invalid challenge token");
        }

        if (await isTokenJtiRedeemed(decoded.jti)) {
            throw new ApiError(401, "2FA challenge token has already been used");
        }

        const user = await User.findById(decoded.id).select("+security.twoFactorSecret");
        if (!user || !user.security?.twoFactorSecret) {
            throw new ApiError(404, "User not found or 2FA not configured");
        }

        const isValid = verifyTOTP(user.security.twoFactorSecret, token);
        if (!isValid) {
            throw new ApiError(401, "Invalid two-factor authentication code");
        }

        const redeemed = await redeemTokenJti(decoded.jti, 5 * 60 * 1000);
        if (!redeemed) {
            throw new ApiError(401, "2FA challenge token has already been used");
        }

        if (user.security?.accountDeleted) {
            return res.status(403).json({
                statusCode: 403,
                success: false,
                code: "ACCOUNT_SUSPENDED",
                message: "Your account has been suspended. You can review the reason and submit a recovery request.",
                data: createSuspensionPayload(user),
            });
        }

        // Section 18: Stable DB-backed Session Tracking & Deduplication
        const stableSessionId = req.body?.sessionId || req.headers["x-session-id"] || crypto.randomUUID();
        const { browser, os, device, userAgent } = parseUserAgent(req.headers["user-agent"]);
        const rawIp = req.ip || req.headers["x-forwarded-for"] || "127.0.0.1";
        const ip = String(rawIp).replace(/^.*:/, "") || "127.0.0.1";
        const authToken = generateToken(user, stableSessionId);
        const tokenHash = crypto.createHash("sha256").update(authToken).digest("hex");
        const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

        if (!user.sessions) user.sessions = [];

        const existingIndex = user.sessions.findIndex(
            (s) => !s.isRevoked && (s.sessionId === stableSessionId || (s.browser === browser && s.os === os && s.device === device && s.ip === ip))
        );

        if (existingIndex !== -1) {
            user.sessions[existingIndex].sessionId = stableSessionId;
            user.sessions[existingIndex].tokenHash = tokenHash;
            user.sessions[existingIndex].ip = ip;
            user.sessions[existingIndex].userAgent = userAgent;
            user.sessions[existingIndex].browser = browser;
            user.sessions[existingIndex].os = os;
            user.sessions[existingIndex].device = device;
            user.sessions[existingIndex].lastActive = new Date();
            user.sessions[existingIndex].expiresAt = expiresAt;
            user.sessions[existingIndex].isRevoked = false;
        } else {
            user.sessions.unshift({
                sessionId: stableSessionId,
                tokenHash,
                ip,
                userAgent,
                browser,
                os,
                device,
                createdAt: new Date(),
                lastActive: new Date(),
                expiresAt,
                isRevoked: false,
            });
        }

        user.sessions = user.sessions.filter((s) => !s.isRevoked).slice(0, 20);
        user.markModified("sessions");
        await user.save();

        const safeUser = user.toObject();
        delete safeUser.password;
        if (safeUser.security) {
            delete safeUser.security.twoFactorSecret;
            delete safeUser.security.temp2FASecret;
        }
        safeUser.permissions = await getEffectiveUserPermissions(user);
        setAuthCookie(res, authToken);

        return res.status(200).json(
            new ApiResponse(200, { token: authToken, user: safeUser }, "Login successful")
        );
    } catch (error) {
        next(error);
    }
};

export const register = async (req, res, next) => {
    try {
        const {
            firstName,
            middleName,
            lastName,
            email,
            userId,
            password,
            preferences,
        } = req.body;

        const cleanUserId = normalizeUsername(userId);
        const cleanEmail = String(email).trim().toLowerCase();

        // Enforce centralized canonical policy
        const usernameVal = validateUsername(cleanUserId);
        if (!usernameVal.isValid) {
            throw new ApiError(400, usernameVal.error);
        }

        const exists = await User.findOne({ $or: [{ email: cleanEmail }, { userId: cleanUserId }] });
        if (exists) {
            if (exists.userId === cleanUserId) {
                throw new ApiError(409, "User ID is already taken");
            }
            throw new ApiError(409, "Email is already registered");
        }

        // Validate guest-confirmed preferences if provided upon registration
        if (preferences) {
            const val = validatePreferences(preferences);
            if (!val.isValid) {
                throw new ApiError(400, val.errors.join("; "));
            }
        }

        // Public registration MUST NOT permit creating Head Admin, Admin, or Sub Admin
        const assignedRole = req.body.role === "organizer" ? "organizer" : "user";

        // Ensure shared "user" RolePermission exists so new users always receive canonical defaults
        if (assignedRole === "user") {
            const existingUserRole = await RolePermission.findOne({ role: "user" }).select("_id");
            if (!existingUserRole) {
                await RolePermission.create({
                    role: "user",
                    system: true,
                    permissions: { ...DEFAULT_ROLE_PERMISSIONS.user },
                }).catch(() => {});
            }
        }

        const hashedPassword = await bcrypt.hash(password, 10);

        const sessionId = crypto.randomUUID();
        const { browser, os, device, userAgent } = parseUserAgent(req.headers["user-agent"]);
        const rawIp = req.ip || req.headers["x-forwarded-for"] || "127.0.0.1";
        const ip = String(rawIp).replace(/^.*:/, "") || "127.0.0.1";

        const user = await User.create({
            email: cleanEmail,
            userId: cleanUserId,
            password: hashedPassword,
            role: assignedRole,
            // Pending organizers receive limited permissions until approved by Admin/HeadAdmin
            permissions: assignedRole === "organizer" ? getPendingOrganizerPermissions() : {},
            profileStatus: "incomplete",
            profile: {
                firstName: firstName.trim(),
                middleName: middleName ? middleName.trim() : undefined,
                lastName: lastName.trim(),
            },
            settings: {
                preferences: {
                    language: preferences?.language?.trim() || "en",
                    currency: preferences?.currency?.trim()?.toUpperCase() || "INR",
                    timezone: preferences?.timezone?.trim() || "Asia/Kolkata",
                    theme: preferences?.theme?.trim()?.toLowerCase() || "system",
                    dateFormat: preferences?.dateFormat?.trim() || "MMM D, YYYY",
                },
            },
            sessions: [
                {
                    sessionId,
                    ip,
                    userAgent,
                    browser,
                    os,
                    device,
                    lastActive: new Date(),
                },
            ],
        });

        const token = generateToken(user, sessionId);
        const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
        user.sessions[0].tokenHash = tokenHash;
        await user.save();

        const safeUser = user.toObject();
        delete safeUser.password;
        safeUser.permissions = await getEffectiveUserPermissions(user);
        setAuthCookie(res, token);

        return res.status(201).json(new ApiResponse(201, { token, user: safeUser }, "User registered successfully"));
    } catch (error) {
        if (error.code === 11000) {
            if (error.keyPattern?.userId || /userId/.test(error.message)) {
                return next(new ApiError(409, "User ID is already taken"));
            }
            if (error.keyPattern?.email || /email/.test(error.message)) {
                return next(new ApiError(409, "Email is already registered"));
            }
            return next(new ApiError(409, "User already exists"));
        }
        next(error);
    }
};

export const logout = async (req, res, next) => {
    try {
        // If current session is known, terminate it
        if (req.user && req.sessionId) {
            await User.updateOne(
                { _id: req.user._id },
                { $pull: { sessions: { sessionId: req.sessionId } } }
            );
        }
        clearAuthCookie(res);
        return res.status(200).json(new ApiResponse(200, {}, "Logged out successfully"));
    } catch (error) {
        next(error);
    }
};

export const checkAvailability = async (req, res, next) => {
    try {
        const { field, value } = req.query;

        if (!["email", "userId", "username"].includes(field)) {
            throw new ApiError(400, "Invalid field. Must be email or userId");
        }

        if (typeof value !== "string" || !value.trim()) {
            return res.status(200).json(
                new ApiResponse(
                    200,
                    { available: false, valid: false, reason: "Value cannot be empty" },
                    "Value is required"
                )
            );
        }

        // Canonical User ID / Username Availability
        if (field === "userId" || field === "username") {
            const validation = validateUsername(value);
            if (!validation.isValid) {
                return res.status(200).json(
                    new ApiResponse(
                        200,
                        {
                            available: false,
                            valid: false,
                            normalized: validation.normalized,
                            reason: validation.error,
                        },
                        validation.error
                    )
                );
            }

            // Fast, indexed DB lookup (projection of _id only without hydrating document)
            const exists = await User.exists({ userId: validation.normalized });
            const available = !exists;

            return res.status(200).json(
                new ApiResponse(
                    200,
                    {
                        available,
                        valid: true,
                        normalized: validation.normalized,
                        reason: available ? undefined : "Username is already taken",
                    },
                    available ? "Username is available" : "Username is already taken"
                )
            );
        }

        // Email Availability
        if (field === "email") {
            const cleanEmail = value.trim().toLowerCase();
            const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
            if (!emailRegex.test(cleanEmail)) {
                return res.status(200).json(
                    new ApiResponse(
                        200,
                        { available: false, valid: false, reason: "Valid email is required" },
                        "Valid email is required"
                    )
                );
            }

            const exists = await User.exists({ email: cleanEmail });
            return res.status(200).json(
                new ApiResponse(
                    200,
                    {
                        available: !exists,
                        valid: true,
                        reason: exists ? "Email is already registered" : undefined,
                    },
                    !exists ? "Email is available" : "Email is already registered"
                )
            );
        }
    } catch (error) {
        next(error);
    }
};

/**
 * GET /api/auth/suspension-status
 * Public endpoint gated by a short-lived signed `recoveryToken` JWT (`purpose === "suspension_appeal"`).
 */
export const getSuspensionStatus = async (req, res, next) => {
    try {
        const recoveryToken = extractRecoveryToken(req);
        if (!recoveryToken) {
            throw new ApiError(400, "Recovery token is required");
        }

        let decoded;
        try {
            decoded = jwt.verify(recoveryToken, process.env.JWT_SECRET, { algorithms: ["HS256"] });
        } catch {
            throw new ApiError(401, "Recovery session has expired or is invalid. Please sign in again.");
        }

        if (decoded?.purpose !== "suspension_appeal" || !decoded?.id) {
            throw new ApiError(401, "Invalid recovery token");
        }

        const user = await User.findById(decoded.id).select("email userId security profile.firstName");
        if (!user) {
            throw new ApiError(404, "User account not found");
        }

        const appeal = user.security?.suspensionAppeal || {};
        return res.status(200).json(
            new ApiResponse(
                200,
                {
                    maskedEmail: maskEmail(user.email),
                    suspended: Boolean(user.security?.accountDeleted),
                    reason: user.security?.accountDeleted
                        ? user.security?.suspensionReason || "Suspended by administrator"
                        : "",
                    suspendedAt: user.security?.suspendedAt || user.security?.deletedAt || null,
                    appealStatus: appeal.status || "none",
                    appealMessage: appeal.message || "",
                    appealSubmittedAt: appeal.submittedAt || null,
                    adminNote: appeal.adminNote || "",
                },
                "Suspension status fetched successfully"
            )
        );
    } catch (error) {
        next(error);
    }
};

/**
 * POST /api/auth/suspension-appeal
 * Public rate-limited endpoint gated by `recoveryToken` allowing suspended users to submit an appeal.
 */
export const submitSuspensionAppeal = async (req, res, next) => {
    try {
        const recoveryToken = extractRecoveryToken(req);
        if (!recoveryToken) {
            throw new ApiError(400, "Recovery token is required");
        }

        let decoded;
        try {
            decoded = jwt.verify(recoveryToken, process.env.JWT_SECRET, { algorithms: ["HS256"] });
        } catch {
            throw new ApiError(401, "Recovery session has expired or is invalid. Please sign in again.");
        }

        if (decoded?.purpose !== "suspension_appeal" || !decoded?.id) {
            throw new ApiError(401, "Invalid recovery token");
        }

        const rawMessage = req.body?.message;
        const cleanMessage = typeof rawMessage === "string" ? rawMessage.trim() : "";
        if (cleanMessage.length < 10 || cleanMessage.length > 1000) {
            throw new ApiError(400, "Appeal message must be between 10 and 1000 characters");
        }

        const user = await User.findById(decoded.id);
        if (!user) {
            throw new ApiError(404, "User account not found");
        }

        if (!user.security?.accountDeleted) {
            throw new ApiError(400, "This account is currently active and not suspended");
        }

        if (user.security?.suspensionAppeal?.status === "pending") {
            throw new ApiError(409, "Your suspension appeal is already pending review");
        }

        const now = new Date();
        user.security.suspensionAppeal = {
            status: "pending",
            message: cleanMessage,
            submittedAt: now,
            reviewedAt: null,
            reviewedBy: null,
            adminNote: "",
        };
        user.markModified("security");
        await user.save();

        // Notify headAdmin and active admins non-blockingly
        User.find({
            role: { $in: ["headAdmin", "admin"] },
            "security.accountDeleted": { $ne: true },
        })
            .select("_id")
            .lean()
            .then((admins) => {
                const displayName =
                    `${user.profile?.firstName || ""} ${user.profile?.lastName || ""}`.trim() ||
                    user.email ||
                    user.userId;
                return Promise.all(
                    admins.map((admin) =>
                        sendNotification({
                            recipient: admin._id,
                            sender: user._id,
                            type: "system",
                            title: "Account Suspension Appeal Submitted",
                            message: `${displayName} (${user.email}) submitted a suspension recovery appeal.`,
                            action: {
                                type: "internal-navigation",
                                destination: "/admin/users",
                            },
                            data: {
                                targetUserId: String(user._id),
                                email: user.email,
                                appealStatus: "pending",
                            },
                        })
                    )
                );
            })
            .catch(() => {});

        return res.status(200).json(
            new ApiResponse(
                200,
                {
                    suspended: true,
                    reason: user.security?.suspensionReason || "Suspended by administrator",
                    suspendedAt: user.security?.suspendedAt || user.security?.deletedAt || null,
                    appealStatus: "pending",
                    appealMessage: cleanMessage,
                    appealSubmittedAt: now,
                    adminNote: "",
                },
                "Your recovery appeal has been submitted and is pending administrator review."
            )
        );
    } catch (error) {
        next(error);
    }
};