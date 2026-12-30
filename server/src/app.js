import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import mongoose from "mongoose";
import express from "express";
import cors from "cors";
import { ApiError } from "./utils/ApiError.js";
import { AUTH_COOKIE_NAME, parseCookies } from "./utils/cookies.js";
import { errorHandler } from "./middleware/error.middleware.js";
import { auditLogger } from "./middleware/audit.middleware.js";
import {
    abusiveScanningDetector,
    prototypePollutionGuard,
    resourceBoundGuard,
    generalApiLimiter,
} from "./middleware/securityGateway.middleware.js";

import authRoutes from "./routes/auth.routes.js";
import userRoutes from "./routes/user.routes.js";
import eventRoutes from "./routes/event.routes.js";
import uploadRoutes from "./routes/upload.routes.js";
import eventDraftRoutes from "./routes/eventDraft.routes.js";
import venueRoutes from "./routes/venue.routes.js";
import categoryRoutes from "./routes/category.routes.js";
import paymentRoutes from "./routes/payment.routes.js";
import bookingRoutes from "./routes/booking.routes.js";
import analyticsRoutes from "./routes/analytics.routes.js";
import adminRoutes from "./routes/admin.routes.js";
import notificationRoutes from "./routes/notification.routes.js";
import errorRoutes from "./routes/error.routes.js";
import currencyRoutes from "./routes/currency.routes.js";
import translationRoutes from "./routes/translation.routes.js";
import scannerRoutes from "./routes/scanner.routes.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();

/* ---------- TRUST PROXY CONFIGURATION (Requirement 17) ---------- */
function parseTrustProxy(val) {
    if (val === undefined || val === null || val === "") return 1;
    const str = String(val).trim().toLowerCase();
    if (str === "true") return true;
    if (str === "false") return false;
    const num = Number(str);
    if (Number.isFinite(num) && str !== "") return num;
    return val;
}
app.set("trust proxy", parseTrustProxy(process.env.TRUST_PROXY));

/* ---------- CORS CONFIG ---------- */
const parseOrigins = (raw = "") =>
    String(raw || "")
        .split(",")
        .map((o) => o.trim().replace(/\/+$/, ""))
        .filter(Boolean);

const getAllowedOrigins = () => {
    const isProdEnv = process.env.NODE_ENV === "production";
    return Array.from(
        new Set([
            ...parseOrigins(process.env.FRONTEND_URL),
            ...parseOrigins(process.env.CLIENT_URL),
            ...parseOrigins(process.env.CORS_ORIGIN),
            ...parseOrigins(process.env.ALLOWED_ORIGINS),
            ...parseOrigins(process.env.RENDER_EXTERNAL_URL),
            ...(!isProdEnv ? ["http://localhost:5173", "http://127.0.0.1:5173"] : []),
        ])
    );
};

const isOriginAllowed = (candidateOrigin) => {
    if (!candidateOrigin || typeof candidateOrigin !== "string") return false;
    const normalized = candidateOrigin.trim().replace(/\/+$/, "");
    if (!normalized || normalized.toLowerCase() === "null") return false;
    if (getAllowedOrigins().includes(normalized)) return true;
    if (process.env.NODE_ENV !== "production") {
        return /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(normalized);
    }
    return false;
};

const corsOptions = {
    origin: (origin, callback) => {
        if (!origin) {
            return callback(null, true);
        }
        const normalizedOrigin = String(origin).trim().replace(/\/+$/, "");
        if (getAllowedOrigins().includes(normalizedOrigin)) {
            return callback(null, true);
        }
        if (process.env.NODE_ENV !== "production") {
            return callback(null, true); // Allow dev/LAN origins gracefully
        }
        return callback(new ApiError(403, "Not allowed by CORS"));
    },
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization", "x-session-id", "X-Session-Id", "Accept", "Origin", "X-Requested-With"],
    exposedHeaders: ["x-session-id", "X-Session-Id", "Retry-After", "X-RateLimit-Limit", "X-RateLimit-Remaining", "X-RateLimit-Reset"],
};

app.use(cors(corsOptions));
app.options("*", cors(corsOptions));

/* ---------- CROSS-SITE COOKIE CSRF ORIGIN / REFERER VALIDATION ---------- */
const MUTATION_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);
const cookieCsrfGuard = (req, res, next) => {
    if (!MUTATION_METHODS.has(String(req.method || "").toUpperCase())) {
        return next();
    }

    const cookies = parseCookies(req);
    const hasAuthCookie = Boolean(cookies[AUTH_COOKIE_NAME] || cookies.authToken);
    if (!hasAuthCookie) {
        return next();
    }

    const authHeader = req.headers?.authorization;
    const bearerToken =
        authHeader && authHeader.startsWith("Bearer ") ? authHeader.split(" ")[1]?.trim() : "";
    if (bearerToken && bearerToken !== "null" && bearerToken !== "undefined") {
        return next();
    }

    const rawOrigin = typeof req.headers?.origin === "string" ? req.headers.origin.trim() : "";
    const rawReferer = typeof req.headers?.referer === "string" ? req.headers.referer.trim() : "";

    let requestOrigin = "";
    if (rawOrigin) {
        requestOrigin = rawOrigin;
    } else if (rawReferer) {
        try {
            requestOrigin = new URL(rawReferer).origin;
        } catch {
            return next(new ApiError(403, "Invalid request referer origin"));
        }
    }

    if (!requestOrigin) {
        if (process.env.NODE_ENV === "production" && process.env.CROSS_SITE_COOKIES === "true") {
            return next(new ApiError(403, "Missing Origin or Referer header for cross-site cookie request"));
        }
        return next();
    }

    if (!isOriginAllowed(requestOrigin)) {
        return next(new ApiError(403, "Cross-origin cookie mutation blocked by CSRF policy"));
    }

    return next();
};

app.use(cookieCsrfGuard);

/* ---------- RAW WEBHOOK PARSER BEFORE JSON BODY PARSER ---------- */
app.use("/api/payments/webhook", express.raw({ type: "application/json" }));

/* ---------- BODY PARSER & RESOURCE LIMITS (Requirement 15) ---------- */
app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true, limit: "1mb" }));

const serverUploadsDir = path.resolve(__dirname, "../uploads");
const rootUploadsDir = path.resolve(__dirname, "../../uploads");
app.use("/uploads", express.static(serverUploadsDir));
if (fs.existsSync(rootUploadsDir) && rootUploadsDir !== serverUploadsDir) {
    app.use("/uploads", express.static(rootUploadsDir));
}

/* ---------- REQUEST SECURITY GATEWAY (Requirements 7, 10, 15, 16) ---------- */
app.use(abusiveScanningDetector);
app.use(prototypePollutionGuard);
app.use(resourceBoundGuard);

/* ---------- AUDIT LOGGING ---------- */
app.use(auditLogger);

/* ---------- HEALTH / READINESS CHECK (Requirements 20 & 21) ---------- */
const handleHealthCheck = async (req, res) => {
    let isDbConnected = false;
    if (
        mongoose.connection?.readyState === 1 &&
        mongoose.connection.db &&
        typeof mongoose.connection.db.admin === "function"
    ) {
        let timer;
        try {
            await Promise.race([
                mongoose.connection.db.admin().ping(),
                new Promise((_, reject) => {
                    timer = setTimeout(() => reject(new Error("Database ping timed out")), 1500);
                }),
            ]);
            isDbConnected = true;
        } catch {
            isDbConnected = false;
        } finally {
            if (timer) clearTimeout(timer);
        }
    }
    const statusCode = isDbConnected ? 200 : 503;
    return res.status(statusCode).json({
        status: isDbConnected ? "ok" : "degraded",
        database: isDbConnected ? "connected" : "disconnected",
        uptime: Math.floor(process.uptime()),
        timestamp: new Date().toISOString(),
    });
};
app.get("/health", handleHealthCheck);
app.get("/healthz", handleHealthCheck);
app.get("/api/health", handleHealthCheck);

/* ---------- GENERAL API GATEWAY CEILING ---------- */
app.use("/api", generalApiLimiter);

/* ---------- ROUTES ---------- */
app.use("/api/auth", authRoutes);
app.use("/api/users", userRoutes);
app.use("/api/events", eventRoutes);
app.use("/api/upload", uploadRoutes);
app.use("/api/event-draft", eventDraftRoutes);
app.use("/api/venues", venueRoutes);
app.use("/api/categories", categoryRoutes);
app.use("/api/payments", paymentRoutes);
app.use("/api/bookings", bookingRoutes);
app.use("/api/analytics", analyticsRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/notifications", notificationRoutes);
app.use("/api/errors", errorRoutes);
app.use("/api/currency", currencyRoutes);
app.use("/api/translations", translationRoutes);
app.use("/api/scanners", scannerRoutes);

/* ---------- OPTIONAL SINGLE-SERVICE CLIENT SERVING ---------- */
const clientDistDir = path.resolve(__dirname, "../../client/dist");
const clientIndexHtml = path.join(clientDistDir, "index.html");
if (process.env.SERVE_CLIENT === "true" && fs.existsSync(clientIndexHtml)) {
    app.use(express.static(clientDistDir));
    app.get("*", (req, res, next) => {
        if (req.path.startsWith("/api/") || req.path.startsWith("/uploads/")) {
            return next();
        }
        return res.sendFile(clientIndexHtml);
    });
}

// Global error handler middleware
app.use(errorHandler);

export default app;
