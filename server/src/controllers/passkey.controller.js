// server/src/controllers/passkey.controller.js
import jwt from "jsonwebtoken";
import {
    generateRegistrationOptions,
    verifyRegistrationResponse,
    generateAuthenticationOptions,
    verifyAuthenticationResponse,
} from "@simplewebauthn/server";
import User from "../models/User.js";
import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { issueUserAuthSession } from "../utils/authSession.js";
import { createSuspensionPayload } from "./auth.controller.js";

/**
 * Relying Party (RP) configuration.
 * Supports comma-separated origins in WEBAUTHN_RP_ORIGIN / FRONTEND_URL / CLIENT_URL.
 */
const rpName = process.env.WEBAUTHN_RP_NAME || "Frontrow";
const DISCOVERABLE_CHALLENGE_TTL_MS = 5 * 60 * 1000;
const pendingDiscoverableChallenges = new Map();

function storeDiscoverableChallenge(challenge) {
    const now = Date.now();
    for (const [k, exp] of pendingDiscoverableChallenges.entries()) {
        if (exp <= now) pendingDiscoverableChallenges.delete(k);
    }
    if (pendingDiscoverableChallenges.size > 5000) {
        const oldest = pendingDiscoverableChallenges.keys().next().value;
        if (oldest) pendingDiscoverableChallenges.delete(oldest);
    }
    pendingDiscoverableChallenges.set(challenge, now + DISCOVERABLE_CHALLENGE_TTL_MS);
}

function consumeDiscoverableChallengeFromCredential(credential) {
    const rawClientData = credential?.response?.clientDataJSON;
    if (!rawClientData || typeof rawClientData !== "string") return null;
    try {
        const parsed = JSON.parse(Buffer.from(rawClientData, "base64url").toString("utf8"));
        const challenge = parsed?.challenge;
        if (!challenge || typeof challenge !== "string") return null;
        const expiresAt = pendingDiscoverableChallenges.get(challenge);
        if (!expiresAt) return null;
        pendingDiscoverableChallenges.delete(challenge);
        if (expiresAt < Date.now()) return null;
        return challenge;
    } catch {
        return null;
    }
}

function resolveExpectedOrigins(req) {
    const raw =
        process.env.WEBAUTHN_RP_ORIGIN ||
        process.env.FRONTEND_URL ||
        process.env.CLIENT_URL ||
        "http://localhost:5173";

    const origins = raw
        .split(",")
        .map((o) => o.trim().replace(/\/+$/, ""))
        .filter(Boolean);

    const reqOrigin = typeof req?.headers?.origin === "string"
        ? req.headers.origin.trim().replace(/\/+$/, "")
        : "";

    if (reqOrigin && !origins.includes(reqOrigin)) {
        const isDevLocal =
            process.env.NODE_ENV !== "production" &&
            /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(reqOrigin);
        if (isDevLocal) {
            origins.push(reqOrigin);
        }
    }

    return origins.length > 0 ? origins : ["http://localhost:5173"];
}

function resolveRpID(req, origins) {
    const configured = process.env.WEBAUTHN_RP_ID;
    if (configured && configured.trim()) {
        const list = configured
            .split(",")
            .map((r) => r.trim())
            .filter(Boolean);
        if (list.length === 1) return list[0];
        const reqOrigin = req?.headers?.origin;
        if (reqOrigin) {
            try {
                const host = new URL(reqOrigin).hostname;
                if (list.includes(host)) return host;
            } catch {
                // ignore invalid origin
            }
        }
        return list[0] || "localhost";
    }

    const reqOrigin = req?.headers?.origin;
    if (reqOrigin && origins.includes(reqOrigin.replace(/\/+$/, ""))) {
        try {
            return new URL(reqOrigin).hostname;
        } catch {
            // fallback below
        }
    }

    try {
        return new URL(origins[0]).hostname;
    } catch {
        return "localhost";
    }
}

function sanitizePasskeysForClient(passkeys = []) {
    return passkeys.map((pk) => ({
        _id: pk._id,
        name: pk.name,
        createdAt: pk.createdAt,
        lastUsedAt: pk.lastUsedAt,
    }));
}

/* ============================================================
   REGISTRATION: Generate options for creating a new passkey
   ============================================================ */
export const generatePasskeyRegistrationOptions = async (req, res, next) => {
    try {
        const user = await User.findById(req.user._id).select("+security.passkeys");
        if (!user) throw new ApiError(404, "User not found");

        const origins = resolveExpectedOrigins(req);
        const rpID = resolveRpID(req, origins);

        // Exclude already-registered credentials
        const existingCredentials = (user.security?.passkeys || []).map((pk) => ({
            id: pk.credentialID,
            transports: pk.transports || [],
        }));

        const options = await generateRegistrationOptions({
            rpName,
            rpID,
            userName: user.userId,
            userDisplayName: `${user.profile?.firstName || ""} ${user.profile?.lastName || ""}`.trim() || user.userId,
            // Prevent re-registering existing authenticators
            excludeCredentials: existingCredentials,
            authenticatorSelection: {
                residentKey: "preferred",
                userVerification: "preferred",
                authenticatorAttachment: "platform",
            },
            attestationType: "none",
        });

        // Store challenge for verification (server-side only)
        user.security.currentChallenge = options.challenge;
        await user.save();

        return res.status(200).json(
            new ApiResponse(200, options, "Registration options generated")
        );
    } catch (error) {
        next(error);
    }
};

/* ============================================================
   REGISTRATION: Verify the registration response from the browser
   ============================================================ */
export const verifyPasskeyRegistration = async (req, res, next) => {
    try {
        const { credential, passkeyName } = req.body;
        if (!credential) {
            throw new ApiError(400, "Credential response is required");
        }

        const user = await User.findById(req.user._id).select("+security.currentChallenge +security.passkeys");
        if (!user) throw new ApiError(404, "User not found");

        const expectedChallenge = user.security?.currentChallenge;
        if (!expectedChallenge) {
            throw new ApiError(400, "No pending registration challenge found. Please initiate registration first.");
        }

        const origins = resolveExpectedOrigins(req);
        const rpID = resolveRpID(req, origins);

        const verification = await verifyRegistrationResponse({
            response: credential,
            expectedChallenge,
            expectedOrigin: origins,
            expectedRPID: rpID,
        });

        if (!verification.verified || !verification.registrationInfo) {
            throw new ApiError(400, "Passkey registration verification failed");
        }

        const { credential: regCredential } = verification.registrationInfo;
        const normalizedCredentialId = String(regCredential.id);

        if (!user.security.passkeys) user.security.passkeys = [];
        const duplicate = user.security.passkeys.some(
            (pk) => pk.credentialID === normalizedCredentialId
        );
        if (duplicate) {
            throw new ApiError(409, "This passkey is already registered to your account");
        }

        // Store only public credential information — private key stays on the authenticator
        const newPasskey = {
            credentialID: normalizedCredentialId,
            credentialPublicKey: Buffer.from(regCredential.publicKey).toString("base64url"),
            counter: regCredential.counter,
            transports: credential.response?.transports || [],
            name: (passkeyName || "").trim() || `Passkey ${(user.security?.passkeys?.length || 0) + 1}`,
            createdAt: new Date(),
            lastUsedAt: null,
        };

        user.security.passkeys.push(newPasskey);
        user.security.currentChallenge = undefined;
        user.markModified("security");
        await user.save();

        // Return safe metadata only (no secret material)
        const savedPasskey = user.security.passkeys[user.security.passkeys.length - 1];
        const safePasskey = {
            _id: savedPasskey._id,
            name: newPasskey.name,
            createdAt: newPasskey.createdAt,
            lastUsedAt: newPasskey.lastUsedAt,
        };

        return res.status(201).json(
            new ApiResponse(201, { passkey: safePasskey }, "Passkey registered successfully")
        );
    } catch (error) {
        next(error);
    }
};

/* ============================================================
   AUTHENTICATION: Generate options for signing in with a passkey
   ============================================================ */
export const generatePasskeyAuthenticationOptions = async (req, res, next) => {
    try {
        // For passkey sign-in, user may not be authenticated yet.
        // If identifier is provided, look up their credentials.
        // If not, allow the browser to offer discoverable credentials.
        const rawIdentifier = req.query?.identifier;
        const cleanIdentifier = typeof rawIdentifier === "string" ? rawIdentifier.trim().toLowerCase() : "";

        let allowCredentials = [];
        let userId = null;

        if (cleanIdentifier) {
            const user = await User.findOne({
                $or: [{ email: cleanIdentifier }, { userId: cleanIdentifier }],
            }).select("+security.passkeys +security.currentChallenge");

            if (user?.security?.accountDeleted) {
                return res.status(403).json({
                    statusCode: 403,
                    success: false,
                    code: "ACCOUNT_SUSPENDED",
                    message: "Your account has been suspended. You can review the reason and submit a recovery request.",
                    data: createSuspensionPayload(user),
                });
            }

            if (user && user.security?.passkeys?.length > 0) {
                userId = user._id;
                allowCredentials = user.security.passkeys.map((pk) => ({
                    id: pk.credentialID,
                    transports: pk.transports || [],
                }));
            }
        }

        const origins = resolveExpectedOrigins(req);
        const rpID = resolveRpID(req, origins);

        const options = await generateAuthenticationOptions({
            rpID,
            allowCredentials: allowCredentials.length > 0 ? allowCredentials : undefined,
            userVerification: "preferred",
        });

        let challengeToken = null;
        if (userId) {
            await User.updateOne(
                { _id: userId },
                { $set: { "security.currentChallenge": options.challenge } }
            );
        } else {
            challengeToken = jwt.sign(
                { challenge: options.challenge, purpose: "webauthn_auth" },
                process.env.JWT_SECRET,
                { expiresIn: "5m" }
            );
            storeDiscoverableChallenge(options.challenge);
        }

        return res.status(200).json(
            new ApiResponse(
                200,
                {
                    ...options,
                    ...(challengeToken ? { challengeToken } : {}),
                    _userId: userId?.toString() || null,
                },
                "Authentication options generated"
            )
        );
    } catch (error) {
        next(error);
    }
};

/* ============================================================
   AUTHENTICATION: Verify the authentication response
   ============================================================ */
export const verifyPasskeyAuthentication = async (req, res, next) => {
    try {
        const { credential, challengeToken } = req.body || {};
        if (!credential || !credential.id) {
            throw new ApiError(400, "Authentication credential is required");
        }

        const credentialIDBase64 = String(credential.id);
        const legacyEncodedId = Buffer.from(credentialIDBase64).toString("base64url");
        const candidateIDs =
            legacyEncodedId !== credentialIDBase64
                ? [credentialIDBase64, legacyEncodedId]
                : [credentialIDBase64];

        const user = await User.findOne({
            "security.passkeys.credentialID": { $in: candidateIDs },
        }).select("+security.passkeys +security.currentChallenge +security.twoFactorSecret");

        if (!user) {
            throw new ApiError(401, "No account found for this passkey");
        }

        let expectedChallenge = user.security?.currentChallenge || null;
        if (!expectedChallenge && challengeToken) {
            let decodedChallenge;
            try {
                decodedChallenge = jwt.verify(String(challengeToken), process.env.JWT_SECRET, {
                    algorithms: ["HS256"],
                });
            } catch {
                throw new ApiError(401, "Passkey authentication challenge has expired or is invalid");
            }
            if (decodedChallenge?.purpose !== "webauthn_auth" || !decodedChallenge?.challenge) {
                throw new ApiError(401, "Invalid passkey challenge token");
            }
            expectedChallenge = decodedChallenge.challenge;
        } else if (!expectedChallenge) {
            expectedChallenge = consumeDiscoverableChallengeFromCredential(credential);
        }

        if (!expectedChallenge) {
            throw new ApiError(400, "No pending authentication challenge found");
        }

        const matchedPasskey = user.security.passkeys.find((pk) =>
            candidateIDs.includes(pk.credentialID)
        );

        if (!matchedPasskey) {
            throw new ApiError(401, "Passkey not recognized");
        }

        const origins = resolveExpectedOrigins(req);
        const rpID = resolveRpID(req, origins);

        const verification = await verifyAuthenticationResponse({
            response: credential,
            expectedChallenge,
            expectedOrigin: origins,
            expectedRPID: rpID,
            credential: {
                id:
                    matchedPasskey.credentialID === legacyEncodedId
                        ? credentialIDBase64
                        : matchedPasskey.credentialID,
                publicKey: Buffer.from(matchedPasskey.credentialPublicKey, "base64url"),
                counter: matchedPasskey.counter,
                transports: matchedPasskey.transports || [],
            },
        });

        if (!verification.verified) {
            throw new ApiError(401, "Passkey authentication failed");
        }

        if (user.security?.accountDeleted) {
            user.security.currentChallenge = undefined;
            user.markModified("security");
            await user.save();

            return res.status(403).json({
                statusCode: 403,
                success: false,
                code: "ACCOUNT_SUSPENDED",
                message: "Your account has been suspended. You can review the reason and submit a recovery request.",
                data: createSuspensionPayload(user),
            });
        }

        // Normalize legacy double-encoded credentialID if matched
        if (matchedPasskey.credentialID === legacyEncodedId && legacyEncodedId !== credentialIDBase64) {
            matchedPasskey.credentialID = credentialIDBase64;
        }

        // Update counter and last-used time
        matchedPasskey.counter = verification.authenticationInfo.newCounter;
        matchedPasskey.lastUsedAt = new Date();
        user.security.currentChallenge = undefined;
        user.markModified("security");

        const { token, user: safeUser } = await issueUserAuthSession(user, req, res);
        if (safeUser.security) {
            delete safeUser.security.currentChallenge;
            if (Array.isArray(safeUser.security.passkeys)) {
                safeUser.security.passkeys = sanitizePasskeysForClient(safeUser.security.passkeys);
            }
        }

        // Passkey login bypasses 2FA — the authenticator itself is a second factor
        return res.status(200).json(
            new ApiResponse(200, { token, user: safeUser }, "Passkey login successful")
        );
    } catch (error) {
        next(error);
    }
};

/* ============================================================
   MANAGEMENT: List registered passkeys (safe metadata only)
   ============================================================ */
export const getPasskeys = async (req, res, next) => {
    try {
        const user = await User.findById(req.user._id);
        if (!user) throw new ApiError(404, "User not found");

        const passkeys = (user.security?.passkeys || []).map((pk) => ({
            _id: pk._id,
            name: pk.name,
            createdAt: pk.createdAt,
            lastUsedAt: pk.lastUsedAt,
        }));

        return res.status(200).json(
            new ApiResponse(200, { passkeys }, "Passkeys fetched successfully")
        );
    } catch (error) {
        next(error);
    }
};

/* ============================================================
   MANAGEMENT: Rename a passkey
   ============================================================ */
export const renamePasskey = async (req, res, next) => {
    try {
        const { id } = req.params;
        const { name } = req.body;

        if (!name || typeof name !== "string" || !name.trim()) {
            throw new ApiError(400, "A valid passkey name is required");
        }

        const user = await User.findById(req.user._id);
        if (!user) throw new ApiError(404, "User not found");

        const passkey = user.security?.passkeys?.id(id);
        if (!passkey) throw new ApiError(404, "Passkey not found");

        passkey.name = name.trim().slice(0, 64);
        user.markModified("security.passkeys");
        await user.save();

        return res.status(200).json(
            new ApiResponse(200, {
                _id: passkey._id,
                name: passkey.name,
                createdAt: passkey.createdAt,
                lastUsedAt: passkey.lastUsedAt,
            }, "Passkey renamed successfully")
        );
    } catch (error) {
        next(error);
    }
};

/* ============================================================
   MANAGEMENT: Remove/revoke a passkey
   ============================================================ */
export const removePasskey = async (req, res, next) => {
    try {
        const { id } = req.params;
        const user = await User.findById(req.user._id);
        if (!user) throw new ApiError(404, "User not found");

        const passkey = user.security?.passkeys?.id(id);
        if (!passkey) throw new ApiError(404, "Passkey not found");

        passkey.deleteOne();
        user.markModified("security.passkeys");
        await user.save();

        return res.status(200).json(
            new ApiResponse(200, null, "Passkey removed successfully")
        );
    } catch (error) {
        next(error);
    }
};
