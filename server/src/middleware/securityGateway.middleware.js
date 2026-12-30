/**
 * Production-Oriented Central Request Security Gateway
 *
 * Responsibilities:
 * 1. Distributed, horizontally-scalable rate limiting backed by MongoDB TTL collection with memory fallback.
 * 2. Multi-dimensional limiting: IP, authenticated User ID, Session, Target Account hash, and Action.
 * 3. Tiered risk-based rate limiting (Login, Register, 2FA, Username Availability, Payments, Uploads, Admin, Public).
 * 4. Temporary progressive blocking with standard HTTP 429 and Retry-After response semantics.
 * 5. Distinction between ordinary form validation errors and abusive automated scanning/attacks.
 * 6. Payload, query parameter, and prototype pollution guards.
 * 7. Secure logging of security events without logging passwords, tokens, or private secrets.
 */

import crypto from "crypto";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import { ApiError } from "../utils/ApiError.js";
import { extractTokenFromRequest } from "../utils/cookies.js";

/* ---------- DATABASE-BACKED DISTRIBUTED RATE LIMIT SCHEMA ---------- */
const rateLimitRecordSchema = new mongoose.Schema(
    {
        key: { type: String, required: true, unique: true },
        hits: { type: Number, default: 0 },
        blockedUntil: { type: Date, default: null },
        expireAt: { type: Date, required: true },
    },
    { versionKey: false }
);

// MongoDB TTL index for automatic expiration across horizontal instances
rateLimitRecordSchema.index({ expireAt: 1 }, { expireAfterSeconds: 0 });

let RateLimitModel;
try {
    RateLimitModel = mongoose.model("RateLimitRecord");
} catch {
    RateLimitModel = mongoose.model("RateLimitRecord", rateLimitRecordSchema);
}

/* ---------- MEMORY STORE FALLBACK (For offline DB / unit tests) ---------- */
class MemoryRateLimitStore {
    constructor() {
        this.store = new Map();
        // Periodic cleanup every 60s
        setInterval(() => this.cleanup(), 60000).unref?.();
    }

    cleanup() {
        const now = Date.now();
        for (const [key, record] of this.store.entries()) {
            if (record.expireAt <= now) {
                this.store.delete(key);
            }
        }
    }

    async increment(key, windowSeconds, blockSeconds, maxLimit) {
        const now = Date.now();
        let record = this.store.get(key);

        if (!record || record.expireAt <= now) {
            record = {
                hits: 1,
                blockedUntil: null,
                expireAt: now + windowSeconds * 1000,
            };
            this.store.set(key, record);
            return {
                hits: 1,
                isBlocked: false,
                retryAfter: 0,
                remaining: Math.max(0, maxLimit - 1),
                resetAt: Math.ceil(record.expireAt / 1000),
            };
        }

        if (record.blockedUntil && record.blockedUntil > now) {
            const retryAfter = Math.ceil((record.blockedUntil - now) / 1000);
            return {
                hits: record.hits,
                isBlocked: true,
                retryAfter,
                remaining: 0,
                resetAt: Math.ceil(record.blockedUntil / 1000),
            };
        }

        record.hits += 1;

        if (record.hits > maxLimit) {
            const blockDuration = (blockSeconds || windowSeconds) * 1000;
            record.blockedUntil = now + blockDuration;
            record.expireAt = Math.max(record.expireAt, record.blockedUntil);
            const retryAfter = Math.ceil(blockDuration / 1000);
            return {
                hits: record.hits,
                isBlocked: true,
                retryAfter,
                remaining: 0,
                resetAt: Math.ceil(record.blockedUntil / 1000),
            };
        }

        return {
            hits: record.hits,
            isBlocked: false,
            retryAfter: 0,
            remaining: Math.max(0, maxLimit - record.hits),
            resetAt: Math.ceil(record.expireAt / 1000),
        };
    }

    reset(key) {
        this.store.delete(key);
    }
}

const memoryStore = new MemoryRateLimitStore();

/* ---------- UNIFIED DISTRIBUTED RATE LIMIT OPERATOR ---------- */
export const checkRateLimit = async ({
    key,
    windowSeconds = 60,
    maxLimit = 60,
    blockSeconds = 60,
}) => {
    // If MongoDB is connected and ready, use shared collection
    if (mongoose.connection?.readyState === 1 && RateLimitModel) {
        try {
            const now = new Date();
            const existing = await RateLimitModel.findOne({ key });

            if (existing && existing.blockedUntil && existing.blockedUntil > now) {
                const retryAfter = Math.ceil((existing.blockedUntil.getTime() - now.getTime()) / 1000);
                return {
                    hits: existing.hits,
                    isBlocked: true,
                    retryAfter,
                    remaining: 0,
                    resetAt: Math.ceil(existing.blockedUntil.getTime() / 1000),
                };
            }

            const expireAt = new Date(now.getTime() + windowSeconds * 1000);
            const isExpiredWindow =
                !existing ||
                (existing.expireAt && existing.expireAt <= now) ||
                (existing.blockedUntil && existing.blockedUntil <= now);

            let updated;
            if (isExpiredWindow) {
                updated = await RateLimitModel.findOneAndUpdate(
                    { key },
                    {
                        $set: {
                            hits: 1,
                            blockedUntil: null,
                            expireAt,
                        },
                    },
                    { upsert: true, new: true }
                );
            } else {
                updated = await RateLimitModel.findOneAndUpdate(
                    { key },
                    {
                        $inc: { hits: 1 },
                        $setOnInsert: { expireAt, blockedUntil: null },
                    },
                    { upsert: true, new: true }
                );
            }

            if (updated.hits > maxLimit) {
                const blockDurationMs = (blockSeconds || windowSeconds) * 1000;
                const blockedUntil = new Date(Date.now() + blockDurationMs);
                const extendedExpireAt = new Date(
                    Math.max(updated.expireAt ? updated.expireAt.getTime() : 0, blockedUntil.getTime())
                );

                await RateLimitModel.updateOne(
                    { key },
                    {
                        $set: {
                            blockedUntil,
                            expireAt: extendedExpireAt,
                        }
                    }
                );

                const retryAfter = Math.ceil(blockDurationMs / 1000);
                return {
                    hits: updated.hits,
                    isBlocked: true,
                    retryAfter,
                    remaining: 0,
                    resetAt: Math.ceil(blockedUntil.getTime() / 1000),
                };
            }

            return {
                hits: updated.hits,
                isBlocked: false,
                retryAfter: 0,
                remaining: Math.max(0, maxLimit - updated.hits),
                resetAt: Math.ceil((updated.expireAt ? updated.expireAt.getTime() : Date.now()) / 1000),
            };
        } catch {
            // In case of DB hiccup, gracefully fall back to in-memory store
            return memoryStore.increment(key, windowSeconds, blockSeconds, maxLimit);
        }
    }

    // Default in-memory store for standalone environments
    return memoryStore.increment(key, windowSeconds, blockSeconds, maxLimit);
};

/* ---------- SAFE IP EXTRACTOR ---------- */
export const getClientIp = (req) => {
    const rawIp = req.ip || req.connection?.remoteAddress || "127.0.0.1";
    // Strip IPv6 IPv4-mapped prefix ::ffff:
    return String(rawIp).replace(/^::ffff:/, "") || "127.0.0.1";
};

/* ---------- SEND 429 RATE LIMIT RESPONSE ---------- */
const sendRateLimitResponse = (res, retryAfter, limit, resetAt, customMessage) => {
    res.setHeader("Retry-After", String(retryAfter));
    res.setHeader("X-RateLimit-Limit", String(limit));
    res.setHeader("X-RateLimit-Remaining", "0");
    res.setHeader("X-RateLimit-Reset", String(resetAt));

    const message = customMessage || `Too many requests. Please try again in approximately ${retryAfter} seconds.`;

    return res.status(429).json({
        statusCode: 429,
        success: false,
        message,
        retryAfter,
    });
};

/* ---------- CENTRAL GATEWAY RATE LIMIT FACTORY ---------- */
export const createRateLimiter = ({
    windowSeconds = 60,
    maxLimit = 60,
    blockSeconds = 60,
    keyPrefix = "rl",
    getKey = (req) => `${keyPrefix}:ip:${getClientIp(req)}`,
    customMessage,
}) => {
    return async (req, res, next) => {
        try {
            const key = getKey(req);
            const result = await checkRateLimit({
                key,
                windowSeconds,
                maxLimit,
                blockSeconds,
            });

            res.setHeader("X-RateLimit-Limit", String(maxLimit));
            res.setHeader("X-RateLimit-Remaining", String(result.remaining));
            res.setHeader("X-RateLimit-Reset", String(result.resetAt));

            if (result.isBlocked) {
                // Log security rate-limit trigger (sanitized, zero secrets)
                console.warn(`[SecurityGateway] Rate limit exceeded on [${keyPrefix}] by key: ${key}. Blocked for ${result.retryAfter}s`);
                return sendRateLimitResponse(res, result.retryAfter, maxLimit, result.resetAt, customMessage);
            }

            next();
        } catch (error) {
            next(error);
        }
    };
};

/* ---------- RISK-CLASSIFIED RATE LIMITERS ---------- */

/**
 * 1. Login Rate Limiter (High Risk: Brute-force & Credential Stuffing)
 * - 10 attempts per minute per IP
 * - Multi-dimensional target account tracking (15 attempts per 5 minutes per target identifier hash)
 */
export const loginRateLimiter = async (req, res, next) => {
    try {
        const ip = getClientIp(req);
        const ipKey = `auth_login:ip:${ip}`;

        // Dimension 1: Source IP rate check
        const ipResult = await checkRateLimit({
            key: ipKey,
            windowSeconds: 60,
            maxLimit: 10,
            blockSeconds: 60,
        });

        if (ipResult.isBlocked) {
            console.warn(`[SecurityGateway] Login IP rate limit triggered for ${ip}`);
            return sendRateLimitResponse(
                res,
                ipResult.retryAfter,
                10,
                ipResult.resetAt,
                `Too many login attempts from this network. Try again in approximately ${ipResult.retryAfter} seconds.`
            );
        }

        // Dimension 2: Target Account protection (defends against distributed password spraying)
        const identifier = req.body?.identifier;
        if (identifier && typeof identifier === "string") {
            const targetHash = crypto
                .createHash("sha256")
                .update(identifier.trim().toLowerCase())
                .digest("hex")
                .substring(0, 16);

            const targetKey = `auth_login:target:${targetHash}`;
            const targetResult = await checkRateLimit({
                key: targetKey,
                windowSeconds: 300,
                maxLimit: 15,
                blockSeconds: 300,
            });

            if (targetResult.isBlocked) {
                console.warn(`[SecurityGateway] Login target rate limit triggered for target hash ${targetHash}`);
                return sendRateLimitResponse(
                    res,
                    targetResult.retryAfter,
                    15,
                    targetResult.resetAt,
                    `Too many attempts for this account. Try again in approximately ${targetResult.retryAfter} seconds.`
                );
            }
        }

        next();
    } catch (error) {
        next(error);
    }
};

/**
 * 2. Signup Rate Limiter (High Risk: Account creation spam & bot exhaustion)
 * - 10 registrations per 15 minutes per IP
 */
export const registerRateLimiter = createRateLimiter({
    keyPrefix: "auth_register",
    windowSeconds: 900,
    maxLimit: 10,
    blockSeconds: 900,
    customMessage: "Registration limit exceeded for this network. Please try again later.",
});

/**
 * 3. Username Availability Rate Limiter (Medium Risk: Enumeration surface)
 * - 40 checks per minute per IP
 */
export const usernameAvailabilityLimiter = createRateLimiter({
    keyPrefix: "avail_check",
    windowSeconds: 60,
    maxLimit: 40,
    blockSeconds: 60,
    customMessage: "Availability check rate limit exceeded. Please wait a moment before trying again.",
});

/**
 * 4. Two-Factor Authentication Rate Limiter (High Risk: 6-digit TOTP guessing)
 * - 5 verification attempts per 5 minutes per session / IP
 */
export const twoFactorRateLimiter = createRateLimiter({
    keyPrefix: "auth_2fa",
    windowSeconds: 300,
    maxLimit: 5,
    blockSeconds: 300,
    getKey: (req) => {
        const sid = req.body?.sessionId || req.headers["x-session-id"] || getClientIp(req);
        return `auth_2fa:sid:${sid}`;
    },
    customMessage: "Too many 2FA verification attempts. Verification is temporarily locked.",
});

/**
 * 5. Password Update Rate Limiter (High Risk: Credential modification)
 * - 5 attempts per 15 minutes per authenticated user / IP
 */
export const passwordUpdateLimiter = createRateLimiter({
    keyPrefix: "auth_pwd_change",
    windowSeconds: 900,
    maxLimit: 5,
    blockSeconds: 900,
    getKey: (req) => `auth_pwd:user:${req.user?._id || getClientIp(req)}`,
    customMessage: "Password change limit reached. Please wait before updating your password again.",
});

/**
 * 6. File Upload Rate Limiter (Resource-heavy: Cloudinary / Disk)
 * - 15 uploads per 10 minutes per IP / user
 */
export const uploadRateLimiter = createRateLimiter({
    keyPrefix: "upload",
    windowSeconds: 600,
    maxLimit: 15,
    blockSeconds: 600,
    getKey: (req) => `upload:user:${req.user?._id || getClientIp(req)}`,
    customMessage: "File upload rate limit reached. Please wait before uploading more files.",
});

/**
 * 7. Payment Operations Rate Limiter (Financial integrity)
 * - 20 payment/order actions per minute per user / IP
 */
export const paymentRateLimiter = createRateLimiter({
    keyPrefix: "payment",
    windowSeconds: 60,
    maxLimit: 20,
    blockSeconds: 60,
    getKey: (req) => `payment:user:${req.user?._id || getClientIp(req)}`,
    customMessage: "Payment request limit reached. Please wait before attempting another payment action.",
});

/**
 * 8. Expensive Reports & Analytics Rate Limiter
 * - 20 queries per minute per user / IP
 */
export const reportsRateLimiter = createRateLimiter({
    keyPrefix: "reports",
    windowSeconds: 60,
    maxLimit: 20,
    blockSeconds: 60,
    getKey: (req) => `reports:user:${req.user?._id || getClientIp(req)}`,
});

/**
 * 9. Administrative APIs Rate Limiter
 * - 100 requests per minute per admin account
 */
export const adminRateLimiter = createRateLimiter({
    keyPrefix: "admin_api",
    windowSeconds: 60,
    maxLimit: 100,
    blockSeconds: 60,
    getKey: (req) => `admin:user:${req.user?._id || getClientIp(req)}`,
});

/**
 * 10. General API Limiter (Public vs Authenticated)
 * - 180 req/min for unauthenticated requests
 * - 300 req/min for authenticated sessions
 */
export const generalApiLimiter = (req, res, next) => {
    let verifiedUserId = req.user?._id ? String(req.user._id) : null;

    if (!verifiedUserId && process.env.JWT_SECRET) {
        const token = extractTokenFromRequest(req);
        if (token) {
            try {
                const decoded = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ["HS256"] });
                if (decoded?.id) {
                    verifiedUserId = String(decoded.id);
                }
            } catch {
                // Unverified or malformed token stays in public IP bucket
            }
        }
    }

    const limiter = verifiedUserId
        ? createRateLimiter({
              keyPrefix: "api_auth",
              windowSeconds: 60,
              maxLimit: 300,
              blockSeconds: 60,
              getKey: () => `api_auth:user:${verifiedUserId}`,
          })
        : createRateLimiter({
              keyPrefix: "api_pub",
              windowSeconds: 60,
              maxLimit: 180,
              blockSeconds: 60,
              getKey: (r) => `api_pub:ip:${getClientIp(r)}`,
          });

    return limiter(req, res, next);
};

/* ---------- PAYLOAD & INPUT RESOURCE PROTECTION ---------- */

/**
 * Detects and prevents Prototype Pollution attacks across query, params, and body.
 * Fails closed if nesting exceeds MAX_POLLUTION_DEPTH to prevent depth-evasion bypasses.
 */
const MAX_POLLUTION_DEPTH = 16;

const hasPrototypePollution = (obj, depth = 0, seen = new WeakSet()) => {
    if (!obj || typeof obj !== "object") return false;
    if (depth > MAX_POLLUTION_DEPTH) return true;
    if (seen.has(obj)) return false;
    seen.add(obj);

    if (Object.prototype.hasOwnProperty.call(obj, "__proto__")) return true;
    if (Object.prototype.hasOwnProperty.call(obj, "constructor")) return true;
    if (Object.prototype.hasOwnProperty.call(obj, "prototype")) return true;

    for (const key of Object.getOwnPropertyNames(obj)) {
        if (key === "__proto__" || key === "constructor" || key === "prototype") {
            return true;
        }
        const val = obj[key];
        if (val && typeof val === "object" && hasPrototypePollution(val, depth + 1, seen)) {
            return true;
        }
    }
    return false;
};

export const prototypePollutionGuard = (req, res, next) => {
    if (
        hasPrototypePollution(req.body) ||
        hasPrototypePollution(req.query) ||
        hasPrototypePollution(req.params)
    ) {
        console.warn(`[SecurityGateway] Prototype pollution attempt rejected from IP: ${getClientIp(req)}`);
        return next(new ApiError(400, "Invalid or prohibited object property detected"));
    }
    next();
};

/**
 * Clamps pagination and query resource consumption
 */
export const resourceBoundGuard = (req, res, next) => {
    if (req.query) {
        // Enforce safe pagination boundaries
        if (req.query.limit !== undefined) {
            const parsedLimit = parseInt(req.query.limit, 10);
            if (isNaN(parsedLimit) || parsedLimit <= 0) {
                req.query.limit = "20";
            } else {
                req.query.limit = String(Math.min(parsedLimit, 100)); // clamp to max 100
            }
        }

        if (req.query.page !== undefined) {
            const parsedPage = parseInt(req.query.page, 10);
            req.query.page = String(isNaN(parsedPage) || parsedPage < 1 ? 1 : parsedPage);
        }
    }

    next();
};

/* ---------- ABUSE SCANNING & PROGRESSIVE BLOCKING GATEWAY ---------- */
/**
 * Detects automated scanning patterns (path traversal, system probe URLs, SQLi/XSS probes)
 * Ordinary form validation errors (e.g. invalid password or missing name) are NOT counted as attacks.
 */
export const abusiveScanningDetector = async (req, res, next) => {
    const originalUrl = req.originalUrl || req.url || "";

    // Probe patterns that denote automated vulnerability scanners, not legitimate users
    const isProbe = /(\.\.\/|\.\.\\|\.env|wp-admin|phpmyadmin|\.git|eval\(|<script|select.*from|union.*select)/i.test(
        originalUrl
    );

    if (isProbe) {
        const ip = getClientIp(req);
        const probeKey = `abuse_probe:ip:${ip}`;
        console.warn(`[SecurityGateway] Abusive scan probe pattern detected from IP ${ip}: ${originalUrl}`);

        const result = await checkRateLimit({
            key: probeKey,
            windowSeconds: 300,
            maxLimit: 10,
            blockSeconds: 600, // 10 minute temporary block for scanners
        });

        if (result.isBlocked) {
            return sendRateLimitResponse(
                res,
                result.retryAfter,
                10,
                result.resetAt,
                "Request rejected due to repeated suspicious network activity."
            );
        }

        return next(new ApiError(400, "Malformed or invalid request structure"));
    }

    next();
};
