import crypto from "crypto";
import generateToken from "./generateToken.js";
import { parseUserAgent } from "./deviceParser.js";
import { getEffectiveUserPermissions } from "../middleware/permission.middleware.js";
import { setAuthCookie } from "./cookies.js";

/**
 * Attaches or refreshes an active deduplicated DB session on `user`, generates a signed
 * JWT token, sets the HTTP-only auth cookie on `res`, and returns sanitized `{ token, user }`.
 */
export async function issueUserAuthSession(user, req, res) {
    const stableSessionId =
        req.body?.sessionId || req.headers?.["x-session-id"] || crypto.randomUUID();
    const { browser, os, device, userAgent } = parseUserAgent(req.headers?.["user-agent"]);
    const rawIp = req.ip || req.headers?.["x-forwarded-for"] || "127.0.0.1";
    const ip = String(rawIp).replace(/^.*:/, "") || "127.0.0.1";
    const token = generateToken(user, stableSessionId);
    const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    if (!user.sessions) user.sessions = [];

    const existingIndex = user.sessions.findIndex(
        (s) =>
            !s.isRevoked &&
            (s.sessionId === stableSessionId ||
                (s.browser === browser && s.os === os && s.device === device && s.ip === ip))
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
        delete safeUser.security.passwordHistory;
    }
    if (safeUser.settings) {
        delete safeUser.settings.paymentMethods;
    }
    safeUser.oauth = {
        googleConnected: Boolean(safeUser.oauth?.googleId),
        googleEmail: safeUser.oauth?.googleEmail || "",
        providers: Array.isArray(safeUser.oauth?.providers)
            ? safeUser.oauth.providers.filter((p) => p === "google")
            : [],
    };
    safeUser.permissions = await getEffectiveUserPermissions(user);
    setAuthCookie(res, token);

    return { token, user: safeUser };
}
