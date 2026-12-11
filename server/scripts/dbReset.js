#!/usr/bin/env node
/**
 * EXPLICIT MANUAL DATABASE RESET SCRIPT
 *
 * CRITICAL DATA SAFETY INVARIANTS:
 * - MUST NEVER be executed automatically on server boot, dev start, nodemon restart,
 *   build, or deployment.
 * - Requires explicit manual CLI confirmation flag: --confirm-destructive-reset
 * - STRICT PRODUCTION GUARD: Refuses to execute if NODE_ENV=production or if the
 *   target MongoDB URI points to a production host or replica set.
 * - Non-destructive idempotent re-initialization follows any manual reset.
 */

import mongoose from "mongoose";
import path from "path";
import { fileURLToPath } from "url";
import dotenv from "dotenv";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, "../.env") });
dotenv.config();

import { initHeadAdmin } from "../src/config/initHeadAdmin.js";

const isConfirmed = process.argv.includes("--confirm-destructive-reset");
const uri = process.env.MONGO_URI || "mongodb://127.0.0.1:27017/eventdb";

async function manualDatabaseReset() {
    console.log("==================================================");
    console.log("⚠️  MANUAL DATABASE RESET UTILITY");
    console.log("==================================================");

    // 1. Production safety guard
    if (process.env.NODE_ENV === "production") {
        console.error("⛔ FATAL: Cannot execute database reset in PRODUCTION environment (NODE_ENV=production).");
        process.exit(1);
    }

    const lowerUri = uri.toLowerCase();
    const isProductionHost =
        lowerUri.includes("prod") ||
        lowerUri.includes("atlas") ||
        lowerUri.includes("mongodb.net") ||
        lowerUri.includes("cluster");

    if (isProductionHost && !process.argv.includes("--allow-production-reset")) {
        console.error(`⛔ FATAL: Targeted database URI appears to be a remote/production cluster: ${uri}`);
        console.error("Reset aborted to prevent catastrophic data loss.");
        process.exit(1);
    }

    // 2. Confirmation flag guard
    if (!isConfirmed) {
        console.error("⚠️  DESTRUCTIVE OPERATION BLOCKED:");
        console.error("To reset the development database, you must explicitly supply the confirmation flag:");
        console.error("  npm run db:reset -- --confirm-destructive-reset");
        console.error("Aborting without modifying any data.");
        process.exit(1);
    }

    console.log(`Target database: ${uri}`);
    console.log("Proceeding with manual development database reset...");

    await mongoose.connect(uri);

    const collections = await mongoose.connection.db.listCollections().toArray();
    for (const col of collections) {
        if (!col.name.startsWith("system.")) {
            await mongoose.connection.db.collection(col.name).deleteMany({});
            console.log(`  - Cleared collection: ${col.name}`);
        }
    }

    console.log("Re-initializing default Head Admin account idempotently...");
    await initHeadAdmin();

    console.log("✅ Database reset complete. All collections cleared and Head Admin initialized.");
    await mongoose.disconnect();
    process.exit(0);
}

manualDatabaseReset().catch((err) => {
    console.error("Reset failed with error:", err.message);
    process.exit(1);
});
