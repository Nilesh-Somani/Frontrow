/**
 * Lightweight Cookie Parsing & Auth Cookie Helpers (zero extra dependencies)
 */

export const AUTH_COOKIE_NAME = "eh_auth_token";

export function parseCookies(req) {
    const header = req?.headers?.cookie;
    const result = {};
    if (!header || typeof header !== "string") return result;

    const pairs = header.split(";");
    for (const pair of pairs) {
        const idx = pair.indexOf("=");
        if (idx === -1) continue;
        const key = pair.slice(0, idx).trim();
        const val = pair.slice(idx + 1).trim();
        if (!key) continue;
        try {
            result[decodeURIComponent(key)] = decodeURIComponent(val);
        } catch {
            result[key] = val;
        }
    }
    return result;
}

export function extractTokenFromRequest(req) {
    const authHeader = req?.headers?.authorization;
    if (authHeader && authHeader.startsWith("Bearer ")) {
        const bearer = authHeader.split(" ")[1];
        if (bearer && bearer !== "null" && bearer !== "undefined") {
            return bearer;
        }
    }
    if (typeof req?.query?.token === "string") {
        const queryToken = req.query.token.trim();
        if (queryToken && queryToken !== "null" && queryToken !== "undefined") {
            return queryToken;
        }
    }
    const cookies = parseCookies(req);
    return cookies[AUTH_COOKIE_NAME] || cookies.authToken || null;
}

function getAuthCookieOptions() {
    const isProduction = process.env.NODE_ENV === "production";
    const isCrossSite =
        process.env.CROSS_SITE_COOKIES === "true" ||
        (isProduction && process.env.SERVE_CLIENT !== "true");

    return {
        httpOnly: true,
        sameSite: isCrossSite ? "none" : "lax",
        secure: isProduction || isCrossSite,
        path: "/",
    };
}

export function setAuthCookie(res, token) {
    if (!res?.cookie || !token) return;
    res.cookie(AUTH_COOKIE_NAME, token, {
        ...getAuthCookieOptions(),
        maxAge: 7 * 24 * 60 * 60 * 1000,
    });
}

export function clearAuthCookie(res) {
    if (!res?.clearCookie) return;
    res.clearCookie(AUTH_COOKIE_NAME, getAuthCookieOptions());
}
