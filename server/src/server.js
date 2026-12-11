import mongoose from "mongoose";
import './config/env.js';
import app from "./app.js";
import connectDB from "./config/db.js";
import { initHeadAdmin } from "./config/initHeadAdmin.js";
import { initCategories } from "./config/initCategories.js";
import {
    startLogCleanupScheduler,
    stopLogCleanupScheduler,
} from "./services/logCleanup.service.js";

const PORT = process.env.PORT || 5000;

let server;

const startServer = async () => {
    await connectDB();
    await initHeadAdmin();
    await initCategories();
    startLogCleanupScheduler();
    server = app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
};

/* ---------- GRACEFUL SHUTDOWN (Requirement 20) ---------- */
const handleShutdown = async (signal) => {
    console.log(`[Server] Received ${signal}. Starting graceful shutdown...`);
    stopLogCleanupScheduler();

    const forceExitTimeout = setTimeout(() => {
        console.error("[Server] Graceful shutdown timed out after 10s. Forcing exit.");
        process.exit(1);
    }, 10000);
    forceExitTimeout.unref?.();

    if (server) {
        server.close(async () => {
            console.log("[Server] Closed active HTTP listeners.");
            try {
                await mongoose.connection.close(false);
                console.log("[Server] Closed MongoDB connection.");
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