import ErrorLog from "../models/ErrorLog.js";

const SENSITIVE_KEY_REGEX = /(password|token|secret|authorization|cookie|bearer|jwt|twofactor|totp|card|cvv|upi|vpa|apikey|privatekey|recoverycode|temptoken|sessionid|tokenhash)/i;

export const sanitizeLogData = (data, seen = new WeakSet()) => {
    if (data === null || data === undefined) return data;
    if (typeof data !== "object") return data;

    if (seen.has(data)) {
        return "[CIRCULAR]";
    }
    seen.add(data);

    if (Array.isArray(data)) {
        return data.map((item) => sanitizeLogData(item, seen));
    }

    const clean = {};
    for (const [key, value] of Object.entries(data)) {
        if (SENSITIVE_KEY_REGEX.test(key)) {
            clean[key] = "[REDACTED]";
        } else if (typeof value === "object" && value !== null) {
            clean[key] = sanitizeLogData(value, seen);
        } else {
            clean[key] = value;
        }
    }
    return clean;
};

export const logError = async (err, req, meta = {}) => {
    try {
        const severity = meta.severity || (err.statusCode >= 500 ? "error" : "warn");

        await ErrorLog.create({
            message: err.message || "Unknown error",
            statusCode: err.statusCode || 500,
            severity,
            stack: err.stack,

            route: req?.originalUrl || req?.url,
            method: req?.method,

            controller: meta.controller,
            service: meta.service,

            user: req?.user ? {
                id: req.user._id,
                role: req.user.role,
                email: req.user.email,
            } : undefined,

            request: {
                body: sanitizeLogData(req?.body),
                params: sanitizeLogData(req?.params),
                query: sanitizeLogData(req?.query),
            },
        });
    } catch (e) {
        // NEVER throw from here
        console.error("Error logging failed:", e.message);
    }
};