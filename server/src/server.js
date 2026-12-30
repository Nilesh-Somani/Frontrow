import mongoose from "mongoose";
import "./config/env.js";
import app from "./app.js";
import connectDB from "./config/db.js";
import { initHeadAdmin } from "./config/initHeadAdmin.js";
import { initCategories } from "./config/initCategories.js";
import {
    startLogCleanupScheduler,
    stopLogCleanupScheduler,
} from "./services/logCleanup.service.js";
import { closeAllSseClients } from "./services/notification.service.js";

const PORT = process.env.PORT || 5000;
const DB_RETRY_DELAYS_MS = [2000, 4000, 8000, 15000, 30000];

let server;
let retryTimer = null;
let isShuttingDown = false;

const connectWithRetry = async (attempt = 0) => {
    if (isShuttingDown) return;
    try {
        await connectDB({ exitOnError: false });
        if (isShuttingDown) return;
        await initHeadAdmin();
        await initCategories();
        startLogCleanupScheduler();
    } catch (err) {
        if (isShuttingDown) return;
        if (attempt >= DB_RETRY_DELAYS_MS.length) {
            console.error("[Server] Exhausted database connection retries:", err?.message || err);
            return;
        }
        const delayMs = DB_RETRY_DELAYS_MS[attempt];
        console.warn(
            `[Server] Database unavailable at startup; retrying in ${delayMs}ms (attempt ${attempt + 1}/${DB_RETRY_DELAYS_MS.length})...`
        );
        retryTimer = setTimeout(() => {
            retryTimer = null;
            connectWithRetry(attempt + 1);
        }, delayMs);
        retryTimer.unref?.();
    }
};

const startServer = () => {
    server = app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
    // Keep-alive timeouts strictly above typical reverse-proxy (Render/Cloudflare ~60s) idle windows
    server.keepAliveTimeout = 65000;
    server.headersTimeout = 66000;

    void connectWithRetry(0);
};

/* ---------- GRACEFUL SHUTDOWN (Requirement 20) ---------- */
const handleShutdown = async (signal) => {
    if (isShuttingDown) return;
    isShuttingDown = true;
    console.log(`[Server] Received ${signal}. Starting graceful shutdown...`);

    if (retryTimer) {
        clearTimeout(retryTimer);
        retryTimer = null;
    }

    stopLogCleanupScheduler();
    closeAllSseClients();

    const forceExitTimeout = setTimeout(() => {
        console.error("[Server] Graceful shutdown timed out after 10s. Forcing exit.");
        process.exit(1);
    }, 10000);
    forceExitTimeout.unref?.();

    if (server) {
        server.close(async () => {
            console.log("[Server] Closed active HTTP listeners.");
            try {
                if (mongoose.connection?.readyState !== 0) {
                    await mongoose.connection.close(false);
                    console.log("[Server] Closed MongoDB connection.");
                }
                process.exit(0);
            } catch (err) {
                console.error("[Server] Error closing MongoDB:", err);
                process.exit(1);
            }
        });
    } else {
        process.exit(0);
    }
};

process.on("SIGTERM", () => handleShutdown("SIGTERM"));
process.on("SIGINT", () => handleShutdown("SIGINT"));

startServer();
