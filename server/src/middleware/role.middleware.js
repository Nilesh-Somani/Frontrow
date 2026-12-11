export const authorize = (...roles) => (req, res, next) => {
    if (!req.user) {
        return res.status(401).json({ message: "Authentication required" });
    }

    // Head Admin has supreme authority across all administrative operations
    if (req.user.role === "headAdmin") {
        return next();
    }

    // Direct role match
    if (roles.includes(req.user.role)) {
        return next();
    }

    return res.status(403).json({ message: "Access denied: insufficient permissions" });
};