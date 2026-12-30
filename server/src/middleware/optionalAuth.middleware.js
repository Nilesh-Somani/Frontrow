// middleware/optionalAuth.middleware.js
import jwt from "jsonwebtoken";
import User from "../models/User.js";
import { extractTokenFromRequest } from "../utils/cookies.js";

export const optionalAuth = async (req, _res, next) => {
    const token = extractTokenFromRequest(req);

    if (!token) return next();

    try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ["HS256"] });
        if (!decoded?.id || decoded.accountType === "scanner" || decoded.role === "scanner") {
            return next();
        }

        const user = await User.findById(decoded.id).select("-password");
        if (!user || user.security?.accountDeleted) {
            return next();
        }

        if (decoded.sessionId && Array.isArray(user.sessions) && user.sessions.length > 0) {
            const currentSession = user.sessions.find((s) => s.sessionId === decoded.sessionId);
            if (!currentSession || currentSession.isRevoked) {
                return next();
            }
            if (currentSession.expiresAt && new Date(currentSession.expiresAt) < new Date()) {
                return next();
            }
        }

        req.user = user;
        req.sessionId = decoded.sessionId;
    } catch {
        // ignore invalid or expired token on optionalAuth routes
    }

    next();
};
