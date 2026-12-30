import mongoose from "mongoose";

/**
 * Single-use JWT `jti` / nonce redemption store backed by MongoDB TTL collection
 * with an in-memory TTL fallback when the database is offline.
 */

const redeemedTokenNonceSchema = new mongoose.Schema(
    {
        jti: { type: String, required: true, unique: true },
        expireAt: { type: Date, required: true },
    },
    { versionKey: false }
);

redeemedTokenNonceSchema.index({ expireAt: 1 }, { expireAfterSeconds: 0 });

let RedeemedTokenNonce;
try {
    RedeemedTokenNonce = mongoose.model("RedeemedTokenNonce");
} catch {
    RedeemedTokenNonce = mongoose.model("RedeemedTokenNonce", redeemedTokenNonceSchema);
}

const memoryNonces = new Map();
const MAX_MEMORY_NONCES = 10000;

function pruneMemoryNonces(now = Date.now()) {
    for (const [key, exp] of memoryNonces.entries()) {
        if (exp <= now) {
            memoryNonces.delete(key);
        }
    }
}

export async function isTokenJtiRedeemed(jti) {
    if (!jti || typeof jti !== "string") return true;
    const clean = jti.trim();
    const now = Date.now();
    const memExp = memoryNonces.get(clean);
    if (memExp && memExp > now) {
        return true;
    }

    if (mongoose.connection?.readyState === 1 && RedeemedTokenNonce) {
        try {
            const doc = await RedeemedTokenNonce.findOne({ jti: clean }).lean();
            if (doc && doc.expireAt && new Date(doc.expireAt).getTime() > now) {
                return true;
            }
        } catch {
            // Fall through to memory state
        }
    }
    return false;
}

/**
 * Atomically marks a `jti` as redeemed for `ttlMs`.
 * Returns `true` if newly redeemed, or `false` if it had already been redeemed.
 */
export async function redeemTokenJti(jti, ttlMs = 5 * 60 * 1000) {
    if (!jti || typeof jti !== "string") return false;
    const clean = jti.trim();
    if (!clean) return false;

    const now = Date.now();
    pruneMemoryNonces(now);

    const existingMem = memoryNonces.get(clean);
    if (existingMem && existingMem > now) {
        return false;
    }

    const expireAt = new Date(now + Math.max(1000, Number(ttlMs) || 300000));

    if (mongoose.connection?.readyState === 1 && RedeemedTokenNonce) {
        try {
            await RedeemedTokenNonce.create({ jti: clean, expireAt });
            memoryNonces.set(clean, expireAt.getTime());
            return true;
        } catch (err) {
            if (err?.code === 11000) {
                const existingDoc = await RedeemedTokenNonce.findOne({ jti: clean }).lean().catch(() => null);
                if (!existingDoc || (existingDoc.expireAt && new Date(existingDoc.expireAt).getTime() > now)) {
                    return false;
                }
                // Stale un-reaped TTL record: update expireAt atomically if still expired
                const updated = await RedeemedTokenNonce.findOneAndUpdate(
                    { jti: clean, expireAt: { $lte: new Date(now) } },
                    { $set: { expireAt } },
                    { new: true }
                ).catch(() => null);
                if (updated) {
                    memoryNonces.set(clean, expireAt.getTime());
                    return true;
                }
                return false;
            }
        }
    }

    if (memoryNonces.size >= MAX_MEMORY_NONCES) {
        const oldest = memoryNonces.keys().next().value;
        if (oldest) memoryNonces.delete(oldest);
    }
    memoryNonces.set(clean, expireAt.getTime());
    return true;
}
