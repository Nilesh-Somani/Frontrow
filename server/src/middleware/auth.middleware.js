import jwt from "jsonwebtoken";
import User from "../models/User.js";
import ScannerAccess from "../models/ScannerAccess.js";
import { extractTokenFromRequest } from "../utils/cookies.js";

export const protect = async (req, res, next) => {
    try {
        const token = extractTokenFromRequest(req);
        if (!token) {
            return res.status(401).json({ message: "Not authorized" });
        }

        const decoded = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ["HS256"] });

        if (decoded.accountType === "scanner" || decoded.role === "scanner") {
            const scanner = await ScannerAccess.findById(decoded.id).lean();
            if (!scanner || !scanner.isActive || scanner.revokedAt) {
                return res.status(401).json({ message: "Scanner access has been revoked or disabled" });
            }
            if (scanner.scope === "temporary" && scanner.expiresAt && new Date(scanner.expiresAt) <= new Date()) {
                return res.status(401).json({ message: "Temporary scanner access has expired" });
            }
            const parentOrganizer = await User.findById(scanner.organizer)
                .select("security.accountDeleted role")
                .lean();
            if (!parentOrganizer || parentOrganizer.security?.accountDeleted) {
                return res.status(403).json({ message: "Organizer account is unavailable" });
            }

            req.user = {
                _id: scanner._id,
                id: String(scanner._id),
                userId: scanner.accessCode,
                email: null,
                role: "scanner",
                accountType: "scanner",
                isScannerAccount: true,
                organizerId: scanner.organizer,
                scope: scanner.scope,
                allowedEventId: scanner.event ? String(scanner.event) : null,
                gateLabel: scanner.gateLabel || "",
                expiresAt: scanner.expiresAt || null,
                profile: {
                    firstName: scanner.name,
                    lastName: scanner.gateLabel ? `(${scanner.gateLabel})` : "Gate Staff",
                },
                permissions: { ticket_verify: true },
            };
            req.sessionId = decoded.sessionId;
            return next();
        }

        const user = await User.findById(decoded.id).select("-password");

        if (!user) {
            return res.status(401).json({ message: "User not found" });
        }

        if (user.security?.accountDeleted) {
            return res.status(403).json({
                message: "Your account has been suspended. Please contact support.",
                code: "ACCOUNT_SUSPENDED",
            });
        }

        if (decoded.sessionId && user.sessions?.length > 0) {
            const currentSession = user.sessions.find((s) => s.sessionId === decoded.sessionId);
            if (!currentSession || currentSession.isRevoked) {
                return res.status(401).json({ message: "Session expired or revoked" });
            }
            if (currentSession.expiresAt && new Date(currentSession.expiresAt) < new Date()) {
                return res.status(401).json({ message: "Session expired or revoked" });
            }
            // Throttled passive activity touch (5 min) to prevent database spamming
            const now = Date.now();
            const lastActiveMs = currentSession.lastActive ? new Date(currentSession.lastActive).getTime() : 0;
            if (now - lastActiveMs > 300000) {
                User.updateOne(
                    { _id: user._id, "sessions.sessionId": decoded.sessionId },
                    { $set: { "sessions.$.lastActive": new Date() } }
                ).exec();
            }
        }

        req.user = user; // ✅ FULL USER
        req.sessionId = decoded.sessionId;
        next();
    } catch (error) {
        return res.status(401).json({ message: "Invalid token" });
    }
};