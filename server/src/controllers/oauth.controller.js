import crypto from "crypto";
import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";
import User from "../models/User.js";
import RolePermission from "../models/RolePermission.js";
import { getOrCreatePlatformSettings } from "../models/PlatformSettings.js";
import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { issueUserAuthSession } from "../utils/authSession.js";
import {
    DEFAULT_ROLE_PERMISSIONS,
    getPendingOrganizerPermissions,
} from "../config/permissions.js";
import { normalizeUsername } from "../utils/usernameValidation.js";
import { extractTokenFromRequest } from "../utils/cookies.js";
import { redeemTokenJti } from "../utils/tokenNonceStore.js";
import sendEmail from "../utils/sendEmail.js";
import { sanitizeUser } from "./user.controller.js";
import { createSuspensionPayload } from "./auth.controller.js";

const OAUTH_PROVIDERS = ["google"];
const OTP_EXPIRY_MS = 10 * 60 * 1000;
const redeemedChallengeNonces = new Set();

function markNonceRedeemed(nonce) {
    if (!nonce) return;
    if (redeemedChallengeNonces.size > 5000) {
        const oldest = redeemedChallengeNonces.values().next().value;
        if (oldest) redeemedChallengeNonces.delete(oldest);
    }
    redeemedChallengeNonces.add(nonce);
}

function hashOtp(otp) {
    return crypto.createHash("sha256").update(String(otp || "").trim()).digest("hex");
}

function verifyOtpHash(submittedOtp, expectedHash) {
    const cleanOtp = String(submittedOtp || "").trim();
    if (!cleanOtp || !expectedHash || typeof expectedHash !== "string") return false;
    const submittedHash = hashOtp(cleanOtp);
    if (submittedHash.length !== expectedHash.length) return false;
    try {
        return crypto.timingSafeEqual(
            Buffer.from(submittedHash, "hex"),
            Buffer.from(expectedHash, "hex")
        );
    } catch {
        return false;
    }
}

/**
 * Resolves the authoritative OAuth callback base origin without trusting arbitrary Host headers.
 */
function resolveOAuthCallbackBaseOrigin(req) {
    const configured =
        process.env.OAUTH_CALLBACK_BASE_URL ||
        process.env.BASE_URL ||
        process.env.RENDER_EXTERNAL_URL ||
        "";
    if (String(configured).trim()) {
        return String(configured).trim().replace(/\/+$/, "");
    }

    if (process.env.NODE_ENV !== "production") {
        const rawHost = typeof req?.get === "function" ? req.get("host") : req?.headers?.host;
        const cleanHost = typeof rawHost === "string" ? rawHost.trim() : "";
        if (/^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(cleanHost)) {
            const proto = req?.protocol === "https" ? "https" : "http";
            return `${proto}://${cleanHost}`;
        }
        return `http://localhost:${process.env.PORT || 5000}`;
    }

    return "";
}

/**
 * Reads runtime OAuth credentials and configuration for supported providers (Google only).
 */
export function getOAuthConfig(provider, req) {
    const baseApiOrigin = resolveOAuthCallbackBaseOrigin(req);

    if (provider !== "google") {
        return null;
    }

    const cfg = {
        provider: "google",
        label: "Google",
        clientId: process.env.GOOGLE_CLIENT_ID || "",
        clientSecret: process.env.GOOGLE_CLIENT_SECRET || "",
        authUrl: "https://accounts.google.com/o/oauth2/v2/auth",
        tokenUrl: "https://oauth2.googleapis.com/token",
        userInfoUrl: "https://www.googleapis.com/oauth2/v3/userinfo",
        scopes: ["openid", "email", "profile"],
        redirectUri: baseApiOrigin
            ? `${baseApiOrigin}/api/auth/oauth/google/callback`
            : "",
    };

    return {
        ...cfg,
        configured: Boolean(cfg.clientId && cfg.clientSecret && cfg.redirectUri),
    };
}

function getClientOrigin() {
    return (
        process.env.CLIENT_URL ||
        process.env.FRONTEND_URL ||
        "http://localhost:5173"
    ).replace(/\/+$/, "");
}

function redirectWithOAuthError(res, mode, errorSlug = "oauth_failed", queryParams = {}) {
    const clientUrl = getClientOrigin();
    const cleanSlug = String(errorSlug || "oauth_failed")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "_")
        .replace(/^_+|_+$/g, "");

    const qs = new URLSearchParams();
    if (queryParams && typeof queryParams === "object") {
        for (const [k, v] of Object.entries(queryParams)) {
            if (v !== undefined && v !== null && String(v).trim() !== "") {
                qs.set(k, String(v));
            }
        }
    }
    const querySuffix = qs.toString() ? `?${qs.toString()}` : "";

    if (mode === "connect") {
        return res.redirect(`${clientUrl}/auth/oauth/callback/provider/google/error/${cleanSlug}${querySuffix}`);
    }

    const targetMode = mode === "signup" ? "signup" : "signin";
    return res.redirect(`${clientUrl}/auth/${targetMode}/error/${cleanSlug}${querySuffix}`);
}

/**
 * Generates a unique normalized `userId` derived from email / OAuth handle.
 */
async function generateUniqueOAuthUserId(baseSeed = "member") {
    let clean = normalizeUsername(String(baseSeed).replace(/[^a-zA-Z0-9_]/g, "_"));
    if (!clean || clean.length < 3) {
        clean = `user_${crypto.randomBytes(3).toString("hex")}`;
    }
    clean = clean.slice(0, 28);

    let candidate = clean;
    for (let attempt = 0; attempt < 10; attempt++) {
        const exists = await User.exists({ userId: candidate });
        if (!exists) return candidate;
        candidate = `${clean.slice(0, 22)}_${crypto.randomBytes(2).toString("hex")}`;
    }
    return `user_${crypto.randomBytes(5).toString("hex")}`;
}

async function createNewGoogleUser({ providerId, email, firstName, lastName, avatar, handle }, requestedRole = "user") {
    const assignedRole = requestedRole === "organizer" ? "organizer" : "user";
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

    const generatedPassword = await bcrypt.hash(crypto.randomBytes(24).toString("hex"), 10);
    const uniqueUserId = await generateUniqueOAuthUserId(handle);

    return User.create({
        email: email || `${uniqueUserId}@google.oauth.local`,
        userId: uniqueUserId,
        password: generatedPassword,
        role: assignedRole,
        permissions: assignedRole === "organizer" ? getPendingOrganizerPermissions() : {},
        profileStatus: "incomplete",
        profile: {
            firstName: (firstName || "Frontrow").slice(0, 80),
            lastName: (lastName || "User").slice(0, 80),
            avatar: avatar || undefined,
        },
        oauth: {
            googleId: providerId,
            googleEmail: email || "",
            providers: ["google"],
        },
    });
}

async function sendGoogleConnectOtpEmail({ toEmail, firstName, otp }) {
    const subject = "Verify your Frontrow Google Sign-In";
    const safeName = String(firstName || "there").trim();
    const text = [
        `Hi ${safeName},`,
        "",
        "Your Google account is not yet connected to Frontrow.",
        `Use this 6-digit verification code to verify your email and connect Google Sign-In: ${otp}`,
        "",
        "This code expires in 10 minutes. If you did not request this, you can safely ignore this email.",
    ].join("\n");

    const html = `
        <div style="font-family: Arial, sans-serif; max-width: 520px; margin: 0 auto; color: #111827;">
            <h2 style="color: #4f46e5;">Verify your Frontrow Google Sign-In</h2>
            <p>Hi ${safeName},</p>
            <p>Your Google account is not yet connected to your Frontrow account. Enter the 6-digit verification code below to verify your email and connect Google Sign-In:</p>
            <div style="margin: 20px 0; padding: 16px; background: #f3f4f6; border-radius: 10px; text-align: center; font-size: 28px; font-weight: bold; letter-spacing: 6px; color: #111827;">
                ${otp}
            </div>
            <p style="font-size: 13px; color: #6b7280;">This code expires in 10 minutes. If you did not attempt to sign in with Google, you can safely ignore this email.</p>
        </div>
    `;

    const emailPromise = sendEmail(toEmail, subject, text, { html }).catch((err) => ({
        skipped: true,
        reason: err?.message || "Email send failed",
    }));
    let timeoutHandle;
    const timeoutPromise = new Promise((resolve) => {
        timeoutHandle = setTimeout(() => {
            resolve({ skipped: true, reason: "Email send timed out" });
        }, 4000);
        timeoutHandle.unref?.();
    });
    const result = await Promise.race([emailPromise, timeoutPromise]);
    clearTimeout(timeoutHandle);

    const emailConfigured = !result?.skipped;
    if (!emailConfigured && process.env.NODE_ENV !== "production") {
        console.info(`[OAuth OTP] ${toEmail}: ${otp}`);
    }

    return { emailConfigured };
}

/**
 * Exchanges authorization code with Google and normalizes profile claims.
 */
export async function exchangeProviderCode(cfg, code) {
    if (!cfg || cfg.provider !== "google") {
        throw new ApiError(400, "Unsupported OAuth provider");
    }

    const tokenRes = await fetch(cfg.tokenUrl, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
            code,
            client_id: cfg.clientId,
            client_secret: cfg.clientSecret,
            redirect_uri: cfg.redirectUri,
            grant_type: "authorization_code",
        }),
    });
    const tokenData = await tokenRes.json();
    if (!tokenRes.ok || !tokenData.access_token) {
        throw new ApiError(401, tokenData.error_description || "Google token exchange failed");
    }

    const profileRes = await fetch(cfg.userInfoUrl, {
        headers: { Authorization: `Bearer ${tokenData.access_token}` },
    });
    const profile = await profileRes.json();
    if (!profileRes.ok || !profile.sub) {
        throw new ApiError(401, "Failed to retrieve Google user profile");
    }

    return {
        provider: "google",
        providerId: String(profile.sub),
        email: profile.email ? String(profile.email).trim().toLowerCase() : "",
        firstName: profile.given_name || profile.name?.split(" ")[0] || "Google",
        lastName: profile.family_name || profile.name?.split(" ").slice(1).join(" ") || "User",
        avatar: profile.picture || "",
        handle: profile.email ? profile.email.split("@")[0] : `google_${profile.sub}`,
    };
}

/**
 * Matches an existing user by Google ID or email, or creates a new account with canonical defaults.
 */
export async function findOrCreateOAuthUser(profile, requestedRole = "user") {
    if (!profile || profile.provider !== "google") {
        throw new ApiError(400, "Unsupported OAuth provider");
    }

    const user = await User.findOne({
        $or: [
            { "oauth.googleId": profile.providerId },
            ...(profile.email ? [{ email: profile.email }] : []),
        ],
    });

    if (user) {
        if (user.security?.accountDeleted) {
            throw new ApiError(403, "This account has been suspended");
        }
        const existingProviders = Array.isArray(user.oauth?.providers)
            ? user.oauth.providers.filter((p) => p === "google")
            : [];
        user.oauth = {
            ...(user.oauth?.toObject ? user.oauth.toObject() : user.oauth || {}),
            googleId: profile.providerId,
            googleEmail: profile.email || user.oauth?.googleEmail || "",
            providers: Array.from(new Set([...existingProviders, "google"])),
        };
        if (!user.profile?.avatar && profile.avatar) {
            user.profile.avatar = profile.avatar;
        }
        user.markModified("oauth");
        await user.save();
        return user;
    }

    return createNewGoogleUser(profile, requestedRole);
}

/**
 * GET /api/auth/oauth/providers
 */
export const getOAuthProviders = async (req, res, next) => {
    try {
        const [settings, google] = await Promise.all([
            getOrCreatePlatformSettings(),
            Promise.resolve(getOAuthConfig("google", req)),
        ]);

        return res.status(200).json(
            new ApiResponse(
                200,
                {
                    providers: {
                        google: {
                            enabled: Boolean(settings.googleAuthEnabled),
                            configured: Boolean(google?.configured),
                            authPath: "/api/auth/oauth/google",
                        },
                    },
                },
                "OAuth provider status fetched successfully"
            )
        );
    } catch (error) {
        next(error);
    }
};

/**
 * GET /api/auth/oauth/:provider
 */
export const initiateOAuth = async (req, res, next) => {
    try {
        const provider = String(req.params.provider || "").trim().toLowerCase();
        const rawMode = req.params.mode || req.query.mode;
        const rawRole = req.params.role || req.query.role;
        const mode = rawMode === "signup" ? "signup" : rawMode === "connect" ? "connect" : "signin";
        const role = rawRole === "organizer" ? "organizer" : "user";

        if (!OAUTH_PROVIDERS.includes(provider)) {
            if (req.query.format === "json") {
                return res.status(400).json(new ApiResponse(400, null, "Unsupported OAuth provider"));
            }
            return redirectWithOAuthError(res, mode, "unsupported_provider");
        }

        const settings = await getOrCreatePlatformSettings();
        if (!settings.googleAuthEnabled) {
            const msg = "Google sign-in is currently disabled by administrator settings.";
            if (req.query.format === "json") {
                return res.status(403).json(new ApiResponse(403, null, msg));
            }
            return redirectWithOAuthError(res, mode, "google_auth_disabled");
        }

        const cfg = getOAuthConfig(provider, req);
        if (!cfg?.configured) {
            const msg = `${cfg.label} OAuth is not configured on this server (GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET).`;
            if (req.query.format === "json") {
                return res.status(503).json(new ApiResponse(503, null, msg));
            }
            return redirectWithOAuthError(res, mode, `${provider}_not_configured`);
        }

        let connectUserId = null;
        if (mode === "connect") {
            const authToken = extractTokenFromRequest(req);
            if (!authToken) {
                if (req.query.format === "json") {
                    return res.status(401).json(new ApiResponse(401, null, "Authentication required to connect Google account"));
                }
                return redirectWithOAuthError(res, mode, "auth_required");
            }
            try {
                const decodedAuth = jwt.verify(authToken, process.env.JWT_SECRET, { algorithms: ["HS256"] });
                const authUser = await User.findById(decodedAuth.id).select("_id security.accountDeleted");
                if (!authUser || authUser.security?.accountDeleted) {
                    if (req.query.format === "json") {
                        return res.status(401).json(new ApiResponse(401, null, "User account is unavailable"));
                    }
                    return redirectWithOAuthError(res, mode, "auth_required");
                }
                connectUserId = authUser._id.toString();
            } catch {
                if (req.query.format === "json") {
                    return res.status(401).json(new ApiResponse(401, null, "Invalid or expired authentication token"));
                }
                return redirectWithOAuthError(res, mode, "auth_required");
            }
        }

        const state = jwt.sign(
            {
                provider,
                mode,
                role,
                ...(connectUserId ? { connectUserId } : {}),
                nonce: crypto.randomBytes(12).toString("hex"),
            },
            process.env.JWT_SECRET,
            { expiresIn: "10m" }
        );

        const authParams = new URLSearchParams({
            client_id: cfg.clientId,
            redirect_uri: cfg.redirectUri,
            response_type: "code",
            scope: cfg.scopes.join(" "),
            state,
            access_type: "offline",
            prompt: "select_account",
        });

        return res.redirect(`${cfg.authUrl}?${authParams.toString()}`);
    } catch (error) {
        next(error);
    }
};

/**
 * GET /api/auth/oauth/:provider/callback
 */
export const handleOAuthCallback = async (req, res) => {
    const provider = String(req.params.provider || "").trim().toLowerCase();
    const { code, state, error: oauthError } = req.query;

    let decodedState = {};
    try {
        decodedState = jwt.verify(String(state || ""), process.env.JWT_SECRET, { algorithms: ["HS256"] });
    } catch {
        return redirectWithOAuthError(res, "signin", "invalid_oauth_state");
    }

    const mode =
        decodedState.mode === "signup"
            ? "signup"
            : decodedState.mode === "connect"
            ? "connect"
            : "signin";
    const role = decodedState.role === "organizer" ? "organizer" : "user";

    if (!OAUTH_PROVIDERS.includes(provider) || decodedState.provider !== provider) {
        return redirectWithOAuthError(res, mode, "provider_mismatch");
    }

    if (oauthError) {
        return redirectWithOAuthError(res, mode, "oauth_cancelled");
    }

    if (!code) {
        return redirectWithOAuthError(res, mode, "missing_oauth_code");
    }

    const cfg = getOAuthConfig(provider, req);
    if (!cfg?.configured) {
        return redirectWithOAuthError(res, mode, `${provider}_not_configured`);
    }

    try {
        const settings = await getOrCreatePlatformSettings();
        if (mode !== "connect" && !settings.googleAuthEnabled) {
            return redirectWithOAuthError(res, mode, "google_auth_disabled");
        }

        const profile = await exchangeProviderCode(cfg, String(code));
        const clientUrl = getClientOrigin();

        if (mode === "connect" && decodedState.connectUserId) {
            const user = await User.findById(decodedState.connectUserId);
            if (!user || user.security?.accountDeleted) {
                return redirectWithOAuthError(res, "connect", "account_suspended");
            }

            const existingOwner = await User.findOne({
                "oauth.googleId": profile.providerId,
                _id: { $ne: user._id },
            }).select("_id");
            if (existingOwner) {
                return redirectWithOAuthError(res, "connect", "google_already_linked");
            }

            const currentOAuth = user.oauth?.toObject ? user.oauth.toObject() : (user.oauth || {});
            const existingProviders = Array.isArray(currentOAuth.providers)
                ? currentOAuth.providers.filter((p) => p === "google")
                : [];
            user.oauth = {
                ...currentOAuth,
                googleId: profile.providerId,
                googleEmail: profile.email || currentOAuth.googleEmail || "",
                providers: Array.from(new Set([...existingProviders, "google"])),
                pendingGoogleOtpHash: undefined,
                pendingGoogleOtpExpires: undefined,
            };
            user.markModified("oauth");
            await user.save();

            return res.redirect(`${clientUrl}/auth/oauth/callback/provider/google/connected/1`);
        }

        if (!settings.googleAuthEnabled) {
            return redirectWithOAuthError(res, mode, "google_auth_disabled");
        }

        const connectedUser = await User.findOne({ "oauth.googleId": profile.providerId });
        if (connectedUser) {
            if (connectedUser.security?.accountDeleted) {
                const { recoveryToken } = createSuspensionPayload(connectedUser);
                return res.redirect(`${clientUrl}/auth/signin/recovery/${encodeURIComponent(recoveryToken)}`);
            }

            const existingProviders = Array.isArray(connectedUser.oauth?.providers)
                ? connectedUser.oauth.providers.filter((p) => p === "google")
                : [];
            if (
                (profile.email && connectedUser.oauth?.googleEmail !== profile.email) ||
                !existingProviders.includes("google")
            ) {
                connectedUser.oauth = {
                    ...(connectedUser.oauth?.toObject
                        ? connectedUser.oauth.toObject()
                        : connectedUser.oauth || {}),
                    googleId: profile.providerId,
                    googleEmail: profile.email || connectedUser.oauth?.googleEmail || "",
                    providers: Array.from(new Set([...existingProviders, "google"])),
                };
                connectedUser.markModified("oauth");
                await connectedUser.save();
            }

            const exchangeToken = jwt.sign(
                {
                    uid: connectedUser._id.toString(),
                    provider,
                    type: "oauth_exchange",
                    jti: crypto.randomUUID(),
                },
                process.env.JWT_SECRET,
                { expiresIn: "2m" }
            );

            return res.redirect(
                `${clientUrl}/auth/oauth/callback/provider/${encodeURIComponent(provider)}/code/${encodeURIComponent(exchangeToken)}`
            );
        }

        // Unconnected Google account (either existing email user without googleId, or brand-new user)
        const existingByEmail = profile.email ? await User.findOne({ email: profile.email }) : null;
        if (existingByEmail?.security?.accountDeleted) {
            const { recoveryToken } = createSuspensionPayload(existingByEmail);
            return res.redirect(`${clientUrl}/auth/signin/recovery/${encodeURIComponent(recoveryToken)}`);
        }

        const targetEmail = existingByEmail?.email || profile.email;
        if (!targetEmail) {
            return redirectWithOAuthError(res, mode, "missing_email");
        }

        const otp = String(crypto.randomInt(100000, 1000000));
        const otpHash = hashOtp(otp);

        if (existingByEmail) {
            const currentOAuth = existingByEmail.oauth?.toObject
                ? existingByEmail.oauth.toObject()
                : (existingByEmail.oauth || {});
            existingByEmail.oauth = {
                ...currentOAuth,
                pendingGoogleOtpHash: otpHash,
                pendingGoogleOtpExpires: new Date(Date.now() + OTP_EXPIRY_MS),
            };
            existingByEmail.markModified("oauth");
            await existingByEmail.save();
        }

        await sendGoogleConnectOtpEmail({
            toEmail: targetEmail,
            firstName: existingByEmail?.profile?.firstName || profile.firstName,
            otp,
        });

        const challengeToken = jwt.sign(
            {
                type: "oauth_otp_connect",
                provider: "google",
                providerId: profile.providerId,
                email: profile.email,
                firstName: profile.firstName,
                lastName: profile.lastName,
                avatar: profile.avatar,
                handle: profile.handle,
                mode,
                role,
                existingUserId: existingByEmail?._id?.toString() || null,
                otpHash,
                nonce: crypto.randomBytes(12).toString("hex"),
            },
            process.env.JWT_SECRET,
            { expiresIn: "10m" }
        );

        return res.redirect(
            `${clientUrl}/auth/oauth/callback/provider/google/challenge/${encodeURIComponent(challengeToken)}`
        );
    } catch (err) {
        const errSlug =
            err?.statusCode === 403 ? "account_suspended" : "oauth_failed";
        return redirectWithOAuthError(res, mode, errSlug);
    }
};

/**
 * POST /api/auth/oauth/verify-connect-otp
 */
export const verifyConnectOtp = async (req, res, next) => {
    try {
        const { challengeToken, otp } = req.body || {};
        if (!challengeToken || typeof challengeToken !== "string") {
            throw new ApiError(400, "Challenge token is required");
        }
        if (!otp || typeof otp !== "string" || !otp.trim()) {
            throw new ApiError(400, "Verification OTP code is required");
        }

        let decoded;
        try {
            decoded = jwt.verify(challengeToken, process.env.JWT_SECRET, { algorithms: ["HS256"] });
        } catch {
            throw new ApiError(401, "Google verification challenge has expired or is invalid");
        }

        if (
            decoded?.type !== "oauth_otp_connect" ||
            decoded?.provider !== "google" ||
            !decoded?.providerId
        ) {
            throw new ApiError(401, "Invalid Google verification challenge");
        }

        if (decoded.nonce && redeemedChallengeNonces.has(decoded.nonce)) {
            throw new ApiError(400, "This verification challenge has already been redeemed");
        }

        const settings = await getOrCreatePlatformSettings();
        if (!settings.googleAuthEnabled) {
            throw new ApiError(403, "Google sign-in is currently disabled by administrator settings.");
        }

        let user;
        if (decoded.existingUserId) {
            user = await User.findById(decoded.existingUserId).select(
                "+oauth.pendingGoogleOtpHash +oauth.pendingGoogleOtpExpires"
            );
            if (!user || user.security?.accountDeleted) {
                throw new ApiError(403, "User account is unavailable or suspended");
            }

            if (
                !user.oauth?.pendingGoogleOtpHash ||
                !user.oauth?.pendingGoogleOtpExpires ||
                new Date(user.oauth.pendingGoogleOtpExpires) < new Date()
            ) {
                throw new ApiError(400, "Verification code has expired or was already used");
            }

            if (
                !verifyOtpHash(otp, user.oauth.pendingGoogleOtpHash) ||
                !verifyOtpHash(otp, decoded.otpHash)
            ) {
                throw new ApiError(400, "Invalid verification code");
            }

            const existingOwner = await User.findOne({
                "oauth.googleId": decoded.providerId,
                _id: { $ne: user._id },
            }).select("_id");
            if (existingOwner) {
                throw new ApiError(409, "This Google account is already linked to another user");
            }

            const currentOAuth = user.oauth?.toObject ? user.oauth.toObject() : (user.oauth || {});
            const existingProviders = Array.isArray(currentOAuth.providers)
                ? currentOAuth.providers.filter((p) => p === "google")
                : [];
            user.oauth = {
                ...currentOAuth,
                googleId: decoded.providerId,
                googleEmail: decoded.email || user.email || "",
                providers: Array.from(new Set([...existingProviders, "google"])),
                pendingGoogleOtpHash: undefined,
                pendingGoogleOtpExpires: undefined,
            };
            if (!user.profile?.avatar && decoded.avatar) {
                user.profile.avatar = decoded.avatar;
            }
            user.markModified("oauth");
        } else {
            const existingAlready = await User.findOne({
                $or: [
                    { "oauth.googleId": decoded.providerId },
                    ...(decoded.email ? [{ email: decoded.email }] : []),
                ],
            }).select("_id");
            if (existingAlready) {
                throw new ApiError(400, "This verification challenge has already been redeemed");
            }

            if (!verifyOtpHash(otp, decoded.otpHash)) {
                throw new ApiError(400, "Invalid verification code");
            }

            user = await createNewGoogleUser(
                {
                    providerId: decoded.providerId,
                    email: decoded.email,
                    firstName: decoded.firstName,
                    lastName: decoded.lastName,
                    avatar: decoded.avatar,
                    handle: decoded.handle,
                },
                decoded.role
            );
        }

        markNonceRedeemed(decoded.nonce);
        const { token, user: safeUser } = await issueUserAuthSession(user, req, res);

        return res.status(200).json(
            new ApiResponse(
                200,
                { token, user: safeUser, provider: "google", connected: true },
                "Google account verified and connected successfully"
            )
        );
    } catch (error) {
        next(error);
    }
};

/**
 * POST /api/auth/oauth/resend-connect-otp
 */
export const resendConnectOtp = async (req, res, next) => {
    try {
        const { challengeToken } = req.body || {};
        if (!challengeToken || typeof challengeToken !== "string") {
            throw new ApiError(400, "Challenge token is required");
        }

        let decoded;
        try {
            decoded = jwt.verify(challengeToken, process.env.JWT_SECRET, { algorithms: ["HS256"] });
        } catch {
            throw new ApiError(401, "Google verification challenge has expired or is invalid");
        }

        if (decoded?.type !== "oauth_otp_connect" || decoded?.provider !== "google") {
            throw new ApiError(401, "Invalid Google verification challenge");
        }

        if (decoded.nonce && redeemedChallengeNonces.has(decoded.nonce)) {
            throw new ApiError(400, "This verification challenge is no longer active");
        }

        const otp = String(crypto.randomInt(100000, 1000000));
        const otpHash = hashOtp(otp);
        let targetEmail = decoded.email;

        if (decoded.existingUserId) {
            const user = await User.findById(decoded.existingUserId);
            if (!user || user.security?.accountDeleted) {
                throw new ApiError(403, "User account is unavailable or suspended");
            }
            targetEmail = user.email;
            const currentOAuth = user.oauth?.toObject ? user.oauth.toObject() : (user.oauth || {});
            user.oauth = {
                ...currentOAuth,
                pendingGoogleOtpHash: otpHash,
                pendingGoogleOtpExpires: new Date(Date.now() + OTP_EXPIRY_MS),
            };
            user.markModified("oauth");
            await user.save();
        }

        const { emailConfigured } = await sendGoogleConnectOtpEmail({
            toEmail: targetEmail,
            firstName: decoded.firstName,
            otp,
        });

        markNonceRedeemed(decoded.nonce);

        const newChallengeToken = jwt.sign(
            {
                type: "oauth_otp_connect",
                provider: "google",
                providerId: decoded.providerId,
                email: decoded.email,
                firstName: decoded.firstName,
                lastName: decoded.lastName,
                avatar: decoded.avatar,
                handle: decoded.handle,
                mode: decoded.mode,
                role: decoded.role,
                existingUserId: decoded.existingUserId || null,
                otpHash,
                nonce: crypto.randomBytes(12).toString("hex"),
            },
            process.env.JWT_SECRET,
            { expiresIn: "10m" }
        );

        return res.status(200).json(
            new ApiResponse(
                200,
                {
                    challengeToken: newChallengeToken,
                    email: targetEmail,
                    emailConfigured,
                },
                "Verification code resent successfully"
            )
        );
    } catch (error) {
        next(error);
    }
};

/**
 * POST /api/users/oauth/google/disconnect
 */
export const disconnectGoogleOAuth = async (req, res, next) => {
    try {
        const user = await User.findById(req.user._id).select("+password");
        if (!user) {
            throw new ApiError(404, "User not found");
        }

        const hasPassword = Boolean(user.password);
        const hasPasskeys = Array.isArray(user.security?.passkeys) && user.security.passkeys.length > 0;
        if (!hasPassword && !hasPasskeys) {
            throw new ApiError(
                400,
                "Please set a password or register a passkey before disconnecting Google Sign-In"
            );
        }

        const currentOAuth = user.oauth?.toObject ? user.oauth.toObject() : (user.oauth || {});
        user.oauth = {
            ...currentOAuth,
            googleId: undefined,
            googleEmail: "",
            providers: (Array.isArray(currentOAuth.providers) ? currentOAuth.providers : []).filter(
                (p) => p !== "google"
            ),
            pendingGoogleOtpHash: undefined,
            pendingGoogleOtpExpires: undefined,
        };
        user.markModified("oauth");
        await user.save();

        return res.status(200).json(
            new ApiResponse(200, sanitizeUser(user), "Google account disconnected successfully")
        );
    } catch (error) {
        next(error);
    }
};

/**
 * POST /api/auth/oauth/exchange
 */
export const exchangeOAuthCode = async (req, res, next) => {
    try {
        const { code } = req.body || {};
        if (!code || typeof code !== "string") {
            throw new ApiError(400, "OAuth exchange code is required");
        }

        let decoded;
        try {
            decoded = jwt.verify(code, process.env.JWT_SECRET, { algorithms: ["HS256"] });
        } catch {
            throw new ApiError(401, "OAuth sign-in code has expired or is invalid");
        }

        if (decoded?.type !== "oauth_exchange" || !decoded?.uid) {
            throw new ApiError(401, "Invalid OAuth exchange payload");
        }

        const tokenNonce =
            decoded.jti ||
            `oauth_tok_${crypto.createHash("sha256").update(code).digest("hex")}`;
        const redeemed = await redeemTokenJti(tokenNonce, 2 * 60 * 1000);
        if (!redeemed) {
            throw new ApiError(401, "OAuth sign-in code has already been used");
        }

        const user = await User.findById(decoded.uid);
        if (!user) {
            throw new ApiError(403, "User account is unavailable");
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

        const { token, user: safeUser } = await issueUserAuthSession(user, req, res);
        return res.status(200).json(
            new ApiResponse(
                200,
                { token, user: safeUser, provider: decoded.provider },
                "OAuth login successful"
            )
        );
    } catch (error) {
        next(error);
    }
};
