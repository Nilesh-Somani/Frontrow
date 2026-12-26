#!/usr/bin/env node
/**
 * FRONTROW SHOWCASE DATABASE SEEDER
 *
 * Clean-slate showcase seeder that populates all 19+ MongoDB collections with
 * rich, globally & metro-diverse (Dec 2026 - 2027) demonstration records,
 * uploads curated photography to Cloudinary (`frontrow/showcase/...`) with
 * idempotent reuse and local PNG fallback, generates unique CSPRNG passwords,
 * preserves the existing `headAdmin` and `PlatformSettings` (`key: "global"`),
 * and syncs the generated demo credentials table into `README.md`.
 *
 * Usage:
 *   npm run db:seed:showcase --prefix server -- --confirm-reset
 *   npm run db:seed:showcase --prefix server -- --confirm-reset --no-readme
 */

import "../src/config/env.js";

import crypto from "crypto";
import fs from "fs/promises";
import path from "path";
import zlib from "zlib";
import { fileURLToPath } from "url";
import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import QRCode from "qrcode";

import cloudinary from "../src/config/cloudinary.js";
import { initHeadAdmin } from "../src/config/initHeadAdmin.js";
import { initCategories } from "../src/config/initCategories.js";
import {
    DEFAULT_ROLE_PERMISSIONS,
    getDefaultPermissionsForRole,
    getPendingOrganizerPermissions,
    buildBaseFalsePermissions,
} from "../src/config/permissions.js";

import Address from "../src/models/Address.js";
import AnalyticsSnapshot from "../src/models/AnalyticsSnapshot.js";
import AuditLog from "../src/models/AuditLog.js";
import Booking from "../src/models/Booking.js";
import BookingIntent from "../src/models/BookingIntent.js";
import Category from "../src/models/Category.js";
import ErrorLog from "../src/models/ErrorLog.js";
import Event from "../src/models/Event.js";
import EventDraft from "../src/models/EventDraft.js";
import EventWaitlist from "../src/models/EventWaitlist.js";
import NewsletterSubscriber from "../src/models/NewsletterSubscriber.js";
import Notification from "../src/models/Notification.js";
import OrganizerPayout from "../src/models/OrganizerPayout.js";
import Payment from "../src/models/Payment.js";
import PlatformSettings, { getOrCreatePlatformSettings } from "../src/models/PlatformSettings.js";
import RolePermission from "../src/models/RolePermission.js";
import ScannerAccess from "../src/models/ScannerAccess.js";
import User from "../src/models/User.js";
import Venue from "../src/models/Venue.js";

import { buildAnalyticsSnapshot } from "../src/services/analytics.service.js";
import { validateSingleTypeCategoryName } from "../src/utils/categoryValidation.js";
import { computeCanonicalEventTimestamps, createHistoricalSnapshot } from "../src/utils/eventLifecycle.js";
import {
    buildTicketQrPayload,
    encryptTicketPayload,
    generateTicketCode,
    isEventDayActive,
} from "../src/utils/ticketCrypto.js";
import { validateUsername } from "../src/utils/usernameValidation.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_README_PATH = path.resolve(__dirname, "../../README.md");

const CONFIRM_RESET = process.argv.includes("--confirm-reset");
const SKIP_README = process.argv.includes("--no-readme");
const MONGO_URI = process.env.MONGO_URI;

const FIXED_USD_RATES = {
    USD: 1.0,
    INR: 86.8,
    GBP: 0.79,
    EUR: 0.92,
    SGD: 1.35,
    JPY: 154.5,
    AED: 3.67,
    CAD: 1.36,
    AUD: 1.54,
};

function daysFromNow(days, hour = 10, minute = 0) {
    const d = new Date();
    d.setUTCDate(d.getUTCDate() + days);
    d.setUTCHours(hour, minute, 0, 0);
    return d;
}

function getLocalTodayMidnightAsUtcDate(timeZone = "Asia/Kolkata") {
    const parts = new Intl.DateTimeFormat("en-CA", {
        timeZone,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
    }).formatToParts(new Date());
    const year = Number(parts.find((p) => p.type === "year")?.value || 2026);
    const month = Number(parts.find((p) => p.type === "month")?.value || 12);
    const day = Number(parts.find((p) => p.type === "day")?.value || 26);
    return new Date(Date.UTC(year, month - 1, day, 0, 0, 0, 0));
}

function generateStrongPassword(length = 16) {
    const upper = "ABCDEFGHJKLMNPQRSTUVWXYZ";
    const lower = "abcdefghijkmnopqrstuvwxyz";
    const digits = "23456789";
    const symbols = "!@#$%&*-_+=";
    const all = upper + lower + digits + symbols;

    const chars = [
        upper[crypto.randomInt(upper.length)],
        upper[crypto.randomInt(upper.length)],
        lower[crypto.randomInt(lower.length)],
        lower[crypto.randomInt(lower.length)],
        digits[crypto.randomInt(digits.length)],
        digits[crypto.randomInt(digits.length)],
        symbols[crypto.randomInt(symbols.length)],
        symbols[crypto.randomInt(symbols.length)],
    ];

    while (chars.length < length) {
        chars.push(all[crypto.randomInt(all.length)]);
    }

    for (let i = chars.length - 1; i > 0; i--) {
        const j = crypto.randomInt(i + 1);
        [chars[i], chars[j]] = [chars[j], chars[i]];
    }
    return chars.join("");
}

function generateScannerPasscode(length = 10) {
    const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    let out = "";
    for (let i = 0; i < length; i++) {
        out += alphabet[crypto.randomInt(alphabet.length)];
    }
    return out;
}

/* ============================================================================
 * PURE-NODE PNG FALLBACK GENERATOR & CLOUDINARY MEDIA PIPELINE
 * ========================================================================== */

const CRC_TABLE = (() => {
    const table = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
        let c = n;
        for (let k = 0; k < 8; k++) {
            c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
        }
        table[n] = c >>> 0;
    }
    return table;
})();

function crc32(buf) {
    let c = 0xffffffff;
    for (let i = 0; i < buf.length; i++) {
        c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
    }
    return (c ^ 0xffffffff) >>> 0;
}

function makePngChunk(type, data) {
    const typeBuf = Buffer.from(type, "ascii");
    const lenBuf = Buffer.alloc(4);
    lenBuf.writeUInt32BE(data.length, 0);
    const crcInput = Buffer.concat([typeBuf, data]);
    const crcBuf = Buffer.alloc(4);
    crcBuf.writeUInt32BE(crc32(crcInput), 0);
    return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function generateGradientPngBuffer(width, height, seedStr) {
    const hash = crypto.createHash("sha256").update(seedStr).digest();
    const c1 = [40 + (hash[0] % 120), 40 + (hash[1] % 120), 90 + (hash[2] % 140)];
    const c2 = [90 + (hash[3] % 140), 50 + (hash[4] % 130), 110 + (hash[5] % 130)];

    const stride = 1 + width * 3;
    const raw = Buffer.alloc(stride * height);
    const cx = width * 0.5;
    const cy = height * 0.5;
    const maxR = Math.min(width, height) * 0.32;

    for (let y = 0; y < height; y++) {
        const rowStart = y * stride;
        raw[rowStart] = 0; // filter none
        const ty = y / Math.max(1, height - 1);
        for (let x = 0; x < width; x++) {
            const tx = x / Math.max(1, width - 1);
            const t = tx * 0.6 + ty * 0.4;
            let r = c1[0] + (c2[0] - c1[0]) * t;
            let g = c1[1] + (c2[1] - c1[1]) * t;
            let b = c1[2] + (c2[2] - c1[2]) * t;

            const dist = Math.hypot(x - cx, y - cy);
            if (dist < maxR) {
                const ring = Math.abs(dist - maxR * 0.72) < 6 ? 28 : 12;
                r = Math.min(255, r + ring);
                g = Math.min(255, g + ring);
                b = Math.min(255, b + ring);
            }

            const idx = rowStart + 1 + x * 3;
            raw[idx] = Math.round(r);
            raw[idx + 1] = Math.round(g);
            raw[idx + 2] = Math.round(b);
        }
    }

    const ihdr = Buffer.alloc(13);
    ihdr.writeUInt32BE(width, 0);
    ihdr.writeUInt32BE(height, 4);
    ihdr[8] = 8; // bit depth
    ihdr[9] = 2; // RGB
    ihdr[10] = 0;
    ihdr[11] = 0;
    ihdr[12] = 0;

    const idat = zlib.deflateSync(raw, { level: 6 });
    const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
    return Buffer.concat([
        sig,
        makePngChunk("IHDR", ihdr),
        makePngChunk("IDAT", idat),
        makePngChunk("IEND", Buffer.alloc(0)),
    ]);
}

const MEDIA_CATALOG = {
    // Avatars (400x400)
    "avatars/ananya_kapoor": { kind: "avatar", url: "https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?auto=format&fit=crop&w=400&h=400&q=80" },
    "avatars/ananya_prev": { kind: "avatar", url: "https://images.unsplash.com/photo-1580489944761-15a19d654956?auto=format&fit=crop&w=400&h=400&q=80" },
    "avatars/liam_brooks": { kind: "avatar", url: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=400&h=400&q=80" },
    "avatars/priya_nair": { kind: "avatar", url: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=400&h=400&q=80" },
    "avatars/rohan_verma": { kind: "avatar", url: "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=400&h=400&q=80" },
    "avatars/kabir_mehta": { kind: "avatar", url: "https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?auto=format&fit=crop&w=400&h=400&q=80" },
    "avatars/aarav_live": { kind: "avatar", url: "https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?auto=format&fit=crop&w=400&h=400&q=80" },
    "avatars/isha_tech": { kind: "avatar", url: "https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&w=400&h=400&q=80" },
    "avatars/meera_wellness": { kind: "avatar", url: "https://images.unsplash.com/photo-1531746020798-e6953c6e8e04?auto=format&fit=crop&w=400&h=400&q=80" },
    "avatars/vikram_stage": { kind: "avatar", url: "https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?auto=format&fit=crop&w=400&h=400&q=80" },
    "avatars/dev_summits": { kind: "avatar", url: "https://images.unsplash.com/photo-1522075469751-3a6694fb2f61?auto=format&fit=crop&w=400&h=400&q=80" },
    "avatars/sanya_curates": { kind: "avatar", url: "https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&w=400&h=400&q=80" },
    "avatars/aditi_mod": { kind: "avatar", url: "https://images.unsplash.com/photo-1551836022-d5d88e9218df?auto=format&fit=crop&w=400&h=400&q=80" },
    "avatars/arjun_ops": { kind: "avatar", url: "https://images.unsplash.com/photo-1560250097-0b93528c311a?auto=format&fit=crop&w=400&h=400&q=80" },
    "avatars/neha_analyst": { kind: "avatar", url: "https://images.unsplash.com/photo-1573497019940-1c28c88b4f3e?auto=format&fit=crop&w=400&h=400&q=80" },

    // Venues (1200x675)
    "venues/mumbai-amphitheatre": { kind: "wide", url: "https://images.unsplash.com/photo-1501281668745-f7f57925c3b4?auto=format&fit=crop&w=1200&q=80" },
    "venues/london-hall": { kind: "wide", url: "https://images.unsplash.com/photo-1514525253161-7a46d19cd819?auto=format&fit=crop&w=1200&q=80" },
    "venues/bengaluru-atrium": { kind: "wide", url: "https://images.unsplash.com/photo-1505373877841-8d25f7d46678?auto=format&fit=crop&w=1200&q=80" },
    "venues/singapore-bay": { kind: "wide", url: "https://images.unsplash.com/photo-1511578314322-379afb476865?auto=format&fit=crop&w=1200&q=80" },
    "venues/delhi-conservatory": { kind: "wide", url: "https://images.unsplash.com/photo-1519167758481-83f550bb49b3?auto=format&fit=crop&w=1200&q=80" },
    "venues/nyc-loft": { kind: "wide", url: "https://images.unsplash.com/photo-1497366216548-37526070297c?auto=format&fit=crop&w=1200&q=80" },

    // Events (1200x675)
    "events/music-festival-main": { kind: "wide", url: "https://images.unsplash.com/photo-1470229722913-7c0e2dbbafd3?auto=format&fit=crop&w=1200&q=80" },
    "events/music-festival-crowd": { kind: "wide", url: "https://images.unsplash.com/photo-1492684223066-81342ee5ff30?auto=format&fit=crop&w=1200&q=80" },
    "events/acoustic-live": { kind: "wide", url: "https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?auto=format&fit=crop&w=1200&q=80" },
    "events/philharmonic-stage": { kind: "wide", url: "https://images.unsplash.com/photo-1465847899084-d164df4dedc6?auto=format&fit=crop&w=1200&q=80" },
    "events/electronic-vinyl": { kind: "wide", url: "https://images.unsplash.com/photo-1516450360452-9312f5e86fc7?auto=format&fit=crop&w=1200&q=80" },
    "events/jazz-mixology": { kind: "wide", url: "https://images.unsplash.com/photo-1514362545857-3bc16c4c7d1b?auto=format&fit=crop&w=1200&q=80" },
    "events/rooftop-sundowner": { kind: "wide", url: "https://images.unsplash.com/photo-1533174072545-7a4b6ad7a6c3?auto=format&fit=crop&w=1200&q=80" },
    "events/ai-summit-bengaluru": { kind: "wide", url: "https://images.unsplash.com/photo-1540575467063-178a50c2df87?auto=format&fit=crop&w=1200&q=80" },
    "events/ai-summit-singapore": { kind: "wide", url: "https://images.unsplash.com/photo-1591115765373-5207764f72e7?auto=format&fit=crop&w=1200&q=80" },
    "events/ai-summit-sf": { kind: "wide", url: "https://images.unsplash.com/photo-1475721027785-f74eccf877e2?auto=format&fit=crop&w=1200&q=80" },
    "events/distributed-systems": { kind: "wide", url: "https://images.unsplash.com/photo-1555066931-4365d14bab8c?auto=format&fit=crop&w=1200&q=80" },
    "events/founders-roundtable": { kind: "wide", url: "https://images.unsplash.com/photo-1556761175-5973dc0f32e7?auto=format&fit=crop&w=1200&q=80" },
    "events/robotics-expo": { kind: "wide", url: "https://images.unsplash.com/photo-1485827404703-89b55fcc595e?auto=format&fit=crop&w=1200&q=80" },
    "events/kubernetes-lab": { kind: "wide", url: "https://images.unsplash.com/photo-1517245386807-bb43f82c33c4?auto=format&fit=crop&w=1200&q=80" },
    "events/quantum-crypto": { kind: "wide", url: "https://images.unsplash.com/photo-1526374965328-7f61d4dc18c5?auto=format&fit=crop&w=1200&q=80" },
    "events/yoga-sunrise": { kind: "wide", url: "https://images.unsplash.com/photo-1544367567-0f2fcb009e0b?auto=format&fit=crop&w=1200&q=80" },
    "events/culinary-spice": { kind: "wide", url: "https://images.unsplash.com/photo-1555939594-58d7cb561ad1?auto=format&fit=crop&w=1200&q=80" },
    "events/ceramics-studio": { kind: "wide", url: "https://images.unsplash.com/photo-1565193566173-7a0ee3dbe261?auto=format&fit=crop&w=1200&q=80" },
    "events/sound-bath-tea": { kind: "wide", url: "https://images.unsplash.com/photo-1506126613408-eca07ce68773?auto=format&fit=crop&w=1200&q=80" },
    "events/heritage-photowalk": { kind: "wide", url: "https://images.unsplash.com/photo-1516035069371-29a1b244cc32?auto=format&fit=crop&w=1200&q=80" },
    "events/nutrition-forum": { kind: "wide", url: "https://images.unsplash.com/photo-1490645935967-10de6ba17061?auto=format&fit=crop&w=1200&q=80" },
    "events/candlelight-popup": { kind: "wide", url: "https://images.unsplash.com/photo-1513151233558-d860c5398176?auto=format&fit=crop&w=1200&q=80" },
    "events/botanical-sculpture": { kind: "wide", url: "https://images.unsplash.com/photo-1518998053901-5348d3961a04?auto=format&fit=crop&w=1200&q=80" },
    "events/indie-film": { kind: "wide", url: "https://images.unsplash.com/photo-1489599849927-2ee91cede3ba?auto=format&fit=crop&w=1200&q=80" },
    "events/storytellers-mic": { kind: "wide", url: "https://images.unsplash.com/photo-1478737270239-2f02b77fc618?auto=format&fit=crop&w=1200&q=80" },

    // Review Photos (1200x675)
    "reviews/concert-lights": { kind: "wide", url: "https://images.unsplash.com/photo-1506157786151-b8491531f063?auto=format&fit=crop&w=1200&q=80" },
    "reviews/concert-stage": { kind: "wide", url: "https://images.unsplash.com/photo-1429962714451-bb934ecdc4ec?auto=format&fit=crop&w=1200&q=80" },
    "reviews/summit-keynote": { kind: "wide", url: "https://images.unsplash.com/photo-1523580494863-6f3031224c94?auto=format&fit=crop&w=1200&q=80" },
    "reviews/tea-ceremony": { kind: "wide", url: "https://images.unsplash.com/photo-1544787219-7f47ccb76574?auto=format&fit=crop&w=1200&q=80" },
};

async function fetchExistingShowcaseAssets() {
    const existing = new Map();
    let nextCursor = undefined;
    try {
        do {
            const res = await cloudinary.api.resources({
                type: "upload",
                prefix: "frontrow/showcase/",
                max_results: 500,
                ...(nextCursor ? { next_cursor: nextCursor } : {}),
            });
            for (const item of res.resources || []) {
                existing.set(item.public_id, item.secure_url);
            }
            nextCursor = res.next_cursor;
        } while (nextCursor);
    } catch (err) {
        console.warn("[Cloudinary] Could not pre-list resources (will rely on upload overwrite:false):", err.message);
    }
    return existing;
}

async function fetchImageBuffer(url) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);
    try {
        const res = await fetch(url, {
            signal: controller.signal,
            redirect: "follow",
            headers: { "User-Agent": "FrontrowShowcaseSeeder/1.0" },
        });
        if (!res.ok) {
            throw new Error(`HTTP ${res.status}`);
        }
        const contentType = res.headers.get("content-type") || "";
        if (!contentType.startsWith("image/")) {
            throw new Error(`Unexpected content-type: ${contentType}`);
        }
        const ab = await res.arrayBuffer();
        const buf = Buffer.from(ab);
        if (buf.length < 512) {
            throw new Error("Image buffer unexpectedly small");
        }
        return buf;
    } finally {
        clearTimeout(timeout);
    }
}

function uploadBufferToCloudinary(buffer, fullPublicId) {
    const lastSlash = fullPublicId.lastIndexOf("/");
    const folder = lastSlash >= 0 ? fullPublicId.slice(0, lastSlash) : "";
    const publicId = lastSlash >= 0 ? fullPublicId.slice(lastSlash + 1) : fullPublicId;

    return new Promise((resolve, reject) => {
        const stream = cloudinary.uploader.upload_stream(
            {
                folder,
                public_id: publicId,
                overwrite: false,
                unique_filename: false,
                resource_type: "image",
            },
            (err, result) => {
                if (err) return reject(err);
                resolve({ url: result.secure_url, publicId: result.public_id });
            }
        );
        stream.end(buffer);
    });
}

async function prepareShowcaseMedia() {
    const cloudName = process.env.CLOUDINARY_CLOUD_NAME || process.env.CLOUDINARY_NAME;
    const apiKey = process.env.CLOUDINARY_API_KEY;
    const apiSecret = process.env.CLOUDINARY_API_SECRET;
    if (!cloudName || !apiKey || !apiSecret) {
        throw new Error("Cloudinary credentials missing in environment (CLOUDINARY_NAME/CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET)");
    }

    const existingMap = await fetchExistingShowcaseAssets();
    const mediaMap = new Map();
    let reusedCount = 0;
    let uploadedFromFetchCount = 0;
    let uploadedFromFallbackCount = 0;

    const entries = Object.entries(MEDIA_CATALOG);
    for (const [key, spec] of entries) {
        const fullPublicId = `frontrow/showcase/${key}`;
        if (existingMap.has(fullPublicId)) {
            mediaMap.set(key, {
                url: existingMap.get(fullPublicId),
                publicId: fullPublicId,
            });
            reusedCount++;
            continue;
        }

        let buf;
        let usedFallback = false;
        try {
            buf = await fetchImageBuffer(spec.url);
        } catch (err) {
            usedFallback = true;
            const dims = spec.kind === "avatar" ? [400, 400] : [1200, 675];
            buf = generateGradientPngBuffer(dims[0], dims[1], fullPublicId);
            console.warn(`[Media] Remote fetch failed for ${key} (${err.message}); using generated PNG fallback.`);
        }

        const uploaded = await uploadBufferToCloudinary(buf, fullPublicId);
        mediaMap.set(key, uploaded);
        if (usedFallback) {
            uploadedFromFallbackCount++;
        } else {
            uploadedFromFetchCount++;
        }
    }

    console.log(
        `[Media] Cloudinary ready: ${mediaMap.size} assets (${reusedCount} reused, ${uploadedFromFetchCount} fetched+uploaded, ${uploadedFromFallbackCount} PNG fallback+uploaded).`
    );

    return {
        get: (key) => mediaMap.get(key) || mediaMap.get("events/music-festival-main"),
        totalAssets: mediaMap.size,
        reusedCount,
        uploadedFromFetchCount,
        uploadedFromFallbackCount,
    };
}

/* ============================================================================
 * DATABASE CLEAN-SLATE RESET (PRESERVING HEADADMIN & PLATFORM SETTINGS)
 * ========================================================================== */

async function cleanSlateReset() {
    const db = mongoose.connection.db;
    const collections = await db.listCollections().toArray();

    const headAdminCount = await db.collection("users").countDocuments({ role: "headAdmin" });
    const settingsCount = await db.collection("platformsettings").countDocuments({ key: "global" });

    console.log(
        `[Reset] Preserving existing headAdmin (${headAdminCount}) and PlatformSettings key="global" (${settingsCount})...`
    );

    for (const col of collections) {
        const name = col.name;
        if (name.startsWith("system.")) continue;
        if (name === "users") {
            const res = await db.collection("users").deleteMany({ role: { $ne: "headAdmin" } });
            console.log(`  - Cleared users (role != headAdmin): ${res.deletedCount} removed`);
        } else if (name === "platformsettings") {
            const res = await db.collection("platformsettings").deleteMany({ key: { $ne: "global" } });
            console.log(`  - Cleared platformsettings (key != global): ${res.deletedCount} removed`);
        } else {
            const res = await db.collection(name).deleteMany({});
            console.log(`  - Cleared ${name}: ${res.deletedCount} removed`);
        }
    }

    // Ensure singleton headAdmin & global PlatformSettings exist (never modifying existing password/settings)
    const headAdmin = await initHeadAdmin();
    const platformSettings = await getOrCreatePlatformSettings();

    // Sync schema indexes cleanly
    await Promise.all([
        User.syncIndexes(),
        Category.syncIndexes(),
        Booking.syncIndexes(),
        Event.syncIndexes(),
        Payment.syncIndexes(),
        ScannerAccess.syncIndexes(),
        EventWaitlist.syncIndexes(),
        NewsletterSubscriber.syncIndexes(),
    ]);

    return { headAdmin, platformSettings };
}

/* ============================================================================
 * PERSONA & RECORD BUILDERS
 * ========================================================================== */

function buildUserSessions(userId, includeRevoked = true) {
    const list = [
        {
            sessionId: `showcase-sess-${userId}-desktop`,
            tokenHash: crypto.createHash("sha256").update(`showcase-tok-${userId}-desktop`).digest("hex"),
            ip: "103.21.124.42",
            userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36",
            browser: "Chrome 131",
            os: "Windows 11",
            device: "Desktop",
            createdAt: daysFromNow(-4),
            lastActive: new Date(),
            expiresAt: daysFromNow(7),
            isRevoked: false,
        },
        {
            sessionId: `showcase-sess-${userId}-mobile`,
            tokenHash: crypto.createHash("sha256").update(`showcase-tok-${userId}-mobile`).digest("hex"),
            ip: "157.48.88.19",
            userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148",
            browser: "Mobile Safari",
            os: "iOS 18",
            device: "Mobile",
            createdAt: daysFromNow(-9),
            lastActive: daysFromNow(-1),
            expiresAt: daysFromNow(5),
            isRevoked: false,
        },
    ];
    if (includeRevoked) {
        list.push({
            sessionId: `showcase-sess-${userId}-old-laptop`,
            tokenHash: crypto.createHash("sha256").update(`showcase-tok-${userId}-old`).digest("hex"),
            ip: "49.36.112.90",
            userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_6) Firefox/130.0",
            browser: "Firefox 130",
            os: "macOS Sonoma",
            device: "Desktop",
            createdAt: daysFromNow(-22),
            lastActive: daysFromNow(-15),
            expiresAt: daysFromNow(-8),
            isRevoked: true,
        });
    }
    return list;
}

async function seedPersonas(media, headAdmin) {
    const credentials = []; // For README & summary (never includes headAdmin)

    async function createPersona(spec) {
        const check = validateUsername(spec.userId);
        if (!check.isValid) {
            throw new Error(`Invalid persona userId '${spec.userId}': ${check.error}`);
        }
        const plainPassword = generateStrongPassword(16);
        const hashedPassword = await bcrypt.hash(plainPassword, 10);

        const doc = await User.create({
            ...spec.doc,
            userId: check.normalized,
            email: spec.email.toLowerCase(),
            password: hashedPassword,
        });

        if (spec.extraUpdate) {
            await User.collection.updateOne({ _id: doc._id }, { $set: spec.extraUpdate });
        }

        credentials.push({
            group: spec.group,
            persona: spec.personaLabel,
            email: doc.email,
            userId: doc.userId,
            password: plainPassword,
            role: doc.role,
            notes: spec.notes,
        });

        return doc;
    }

    // ------------------------------------------------------------------------
    // 1. FIVE NORMAL USERS
    // ------------------------------------------------------------------------
    const ananyaAvatar = media.get("avatars/ananya_kapoor");
    const ananyaPrevAvatar = media.get("avatars/ananya_prev");
    const ananya = await createPersona({
        group: "Attendee",
        personaLabel: "Power Attendee",
        userId: "ananya_kapoor",
        email: "ananya.kapoor@frontrow.demo",
        notes: "Completed profile, saved events, multi-address book, active+revoked sessions, 6mo bookings, verified photo reviews",
        doc: {
            role: "user",
            profileStatus: "completed",
            profile: {
                firstName: "Ananya",
                lastName: "Kapoor",
                phone: "+919820411220",
                dateOfBirth: new Date("1995-07-14T00:00:00Z"),
                avatar: ananyaAvatar.url,
                avatarHistory: [
                    { url: ananyaAvatar.url, publicId: ananyaAvatar.publicId, hash: "ananya_v2", uploadedAt: daysFromNow(-12) },
                    { url: ananyaPrevAvatar.url, publicId: ananyaPrevAvatar.publicId, hash: "ananya_v1", uploadedAt: daysFromNow(-90) },
                ],
                bio: "Live music aficionado, AI product designer, and weekend culinary explorer in Mumbai.",
                website: "https://ananyakapoor.design",
                address: {
                    street: "402 Seaface Residency, Worli",
                    city: "Mumbai",
                    state: "Maharashtra",
                    zipCode: "400018",
                    country: "India",
                },
            },
            privacy: {
                isProfilePublic: true,
                showEmail: false,
                showPhone: false,
                profileVisibility: { avatar: true, displayName: true, bio: true, location: true, website: true },
            },
            sessions: buildUserSessions("ananya_kapoor", true),
            settings: {
                billing: {
                    address: "402 Seaface Residency, Worli",
                    city: "Mumbai",
                    state: "Maharashtra",
                    zip: "400018",
                    country: "India",
                    taxId: "27AAACK9214D1Z5",
                    businessName: "Kapoor Interaction Studio",
                },
                addresses: [
                    { label: "Home", street: "402 Seaface Residency, Worli", city: "Mumbai", state: "Maharashtra", zipCode: "400018", country: "India", isDefault: true },
                    { label: "Office", street: "18th Floor, One BKC, Bandra East", city: "Mumbai", state: "Maharashtra", zipCode: "400051", country: "India", isDefault: false },
                    { label: "Billing", street: "903 Prestige Meridian, MG Road", city: "Bengaluru", state: "Karnataka", zipCode: "560001", country: "India", isDefault: false },
                ],
                paymentMethods: [
                    { provider: "card", type: "card", brand: "Visa", last4: "4821", expiryMonth: 9, expiryYear: 2029, isDefault: true },
                    { provider: "upi", type: "upi", brand: "UPI", last4: "8820", upiId: "ananya.kapoor@okaxis", isDefault: false },
                ],
                preferences: {
                    language: "en",
                    currency: "INR",
                    timezone: "Asia/Kolkata",
                    theme: "light",
                    dateFormat: "DD/MM/YYYY",
                    numberFormat: "1,00,000.00",
                },
            },
        },
    });

    const liamAvatar = media.get("avatars/liam_brooks");
    const liam = await createPersona({
        group: "Attendee",
        personaLabel: "Global Explorer Attendee",
        userId: "liam_brooks",
        email: "liam.brooks@frontrow.demo",
        notes: "Dark theme, multi-currency USD/GBP/EUR bookings (Razorpay + Stripe), London & SF addresses",
        doc: {
            role: "user",
            profileStatus: "completed",
            profile: {
                firstName: "Liam",
                lastName: "Brooks",
                phone: "+447700900412",
                dateOfBirth: new Date("1991-03-22T00:00:00Z"),
                avatar: liamAvatar.url,
                avatarHistory: [{ url: liamAvatar.url, publicId: liamAvatar.publicId, hash: "liam_v1", uploadedAt: daysFromNow(-30) }],
                bio: "Distributed systems architect hopping between London, Berlin, and San Francisco conferences.",
                website: "https://liambrooks.dev",
                address: {
                    street: "24 Clerkenwell Green",
                    city: "London",
                    state: "England",
                    zipCode: "EC1R 0NA",
                    country: "United Kingdom",
                },
            },
            sessions: buildUserSessions("liam_brooks", false),
            settings: {
                billing: {
                    address: "24 Clerkenwell Green",
                    city: "London",
                    state: "England",
                    zip: "EC1R 0NA",
                    country: "United Kingdom",
                    taxId: "GB349118204",
                    businessName: "Brooks Cloud Advisory Ltd",
                },
                addresses: [
                    { label: "Home", street: "24 Clerkenwell Green", city: "London", state: "England", zipCode: "EC1R 0NA", country: "United Kingdom", isDefault: true },
                    { label: "Office", street: "548 Market Street, Suite 412", city: "San Francisco", state: "California", zipCode: "94104", country: "United States", isDefault: false },
                ],
                paymentMethods: [
                    { provider: "card", type: "card", brand: "Mastercard", last4: "9014", expiryMonth: 11, expiryYear: 2028, isDefault: true },
                ],
                preferences: {
                    language: "en",
                    currency: "GBP",
                    timezone: "Europe/London",
                    theme: "dark",
                    dateFormat: "MMM D, YYYY",
                    numberFormat: "1,000.00",
                },
            },
        },
    });

    const priyaAvatar = media.get("avatars/priya_nair");
    const priya = await createPersona({
        group: "Attendee",
        personaLabel: "Waitlisted & Invited Attendee",
        userId: "priya_nair",
        email: "priya.nair@frontrow.demo",
        notes: "Active EventWaitlist entries (waiting & notified) + private event invitations (accepted & pending)",
        doc: {
            role: "user",
            profileStatus: "completed",
            profile: {
                firstName: "Priya",
                lastName: "Nair",
                phone: "+919900241890",
                avatar: priyaAvatar.url,
                avatarHistory: [{ url: priyaAvatar.url, publicId: priyaAvatar.publicId, hash: "priya_v1", uploadedAt: daysFromNow(-20) }],
                bio: "Early-stage operator and community builder based in Indiranagar, Bengaluru.",
                address: {
                    street: "12th Main Road, HAL 2nd Stage, Indiranagar",
                    city: "Bengaluru",
                    state: "Karnataka",
                    zipCode: "560008",
                    country: "India",
                },
            },
            sessions: buildUserSessions("priya_nair", false),
            settings: {
                billing: {
                    address: "12th Main Road, Indiranagar",
                    city: "Bengaluru",
                    state: "Karnataka",
                    zip: "560008",
                    country: "India",
                },
                addresses: [
                    { label: "Home", street: "12th Main Road, Indiranagar", city: "Bengaluru", state: "Karnataka", zipCode: "560008", country: "India", isDefault: true },
                ],
                preferences: {
                    language: "en",
                    currency: "INR",
                    timezone: "Asia/Kolkata",
                    theme: "system",
                    dateFormat: "D MMM YYYY",
                },
            },
        },
    });

    const rohanAvatar = media.get("avatars/rohan_verma");
    const rohan = await createPersona({
        group: "Attendee",
        personaLabel: "Suspended (Pending Appeal)",
        userId: "rohan_verma",
        email: "rohan.verma@frontrow.demo",
        notes: "Suspended account (accountDeleted: true) with pending suspensionAppeal for Admin Appeals Queue",
        doc: {
            role: "user",
            profileStatus: "completed",
            profile: {
                firstName: "Rohan",
                lastName: "Verma",
                phone: "+919811234560",
                avatar: rohanAvatar.url,
                bio: "Tech meetup regular in Gurugram.",
                address: { street: "DLF Cyber City Phase 3", city: "Gurugram", state: "Haryana", zipCode: "122002", country: "India" },
            },
            security: {
                accountDeleted: true,
                deletedAt: daysFromNow(-5),
                suspensionReason: "Automated rate-limit anomaly triggered by repeated bulk ticket holds across multiple sessions.",
                suspendedAt: daysFromNow(-5),
                suspendedBy: headAdmin._id,
                suspensionAppeal: {
                    status: "pending",
                    message: "Our corporate team was booking 4 seats simultaneously from a shared office NAT IP. Requesting account reinstatement.",
                    submittedAt: daysFromNow(-2),
                },
            },
        },
    });

    const kabirAvatar = media.get("avatars/kabir_mehta");
    const kabir = await createPersona({
        group: "Attendee",
        personaLabel: "Suspended (Rejected Appeal)",
        userId: "kabir_mehta",
        email: "kabir.mehta@frontrow.demo",
        notes: "Suspended account (accountDeleted: true) with rejected suspensionAppeal & admin review note",
        doc: {
            role: "user",
            profileStatus: "completed",
            profile: {
                firstName: "Kabir",
                lastName: "Mehta",
                phone: "+919822334455",
                avatar: kabirAvatar.url,
                bio: "Event enthusiast.",
                address: { street: "Koregaon Park Lane 6", city: "Pune", state: "Maharashtra", zipCode: "411001", country: "India" },
            },
            security: {
                accountDeleted: true,
                deletedAt: daysFromNow(-18),
                suspensionReason: "Unauthorized ticket scalping and repeated chargeback abuse detected.",
                suspendedAt: daysFromNow(-18),
                suspendedBy: headAdmin._id,
                suspensionAppeal: {
                    status: "rejected",
                    message: "Please review my ticket transfers from last month.",
                    submittedAt: daysFromNow(-14),
                    reviewedAt: daysFromNow(-10),
                    reviewedBy: headAdmin._id,
                    adminNote: "Confirmed commercial resale above face value in violation of Frontrow Terms §4.2.",
                },
            },
        },
    });

    // ------------------------------------------------------------------------
    // 2. SIX ORGANIZERS
    // ------------------------------------------------------------------------
    const orgFullPerms = getDefaultPermissionsForRole("organizer");
    const orgPendingPerms = getPendingOrganizerPermissions();

    const aaravAvatar = media.get("avatars/aarav_live");
    const aaravVenuePhoto = media.get("venues/mumbai-amphitheatre");
    const aarav = await createPersona({
        group: "Organizer",
        personaLabel: "Approved Music & Live Festival Organizer",
        userId: "aarav_live",
        email: "aarav.live@frontrow.demo",
        notes: "Mumbai/London; verified bank + after_event payout; active/archived venues; permanent+temporary scanners; live today event",
        doc: {
            role: "organizer",
            profileStatus: "completed",
            permissions: { ...orgFullPerms },
            profile: {
                firstName: "Aarav",
                lastName: "Sengupta",
                phone: "+919820776611",
                avatar: aaravAvatar.url,
                avatarHistory: [{ url: aaravAvatar.url, publicId: aaravAvatar.publicId, hash: "aarav_v1", uploadedAt: daysFromNow(-60) }],
                bio: "Founder of Resonance Live Experiences — producing waterfront music festivals, intimate acoustic nights, and orchestral crossovers across Mumbai & London.",
                website: "https://resonancelive.frontrow.demo",
                address: { street: "14 Pali Hill, Bandra West", city: "Mumbai", state: "Maharashtra", zipCode: "400050", country: "India" },
            },
            sessions: buildUserSessions("aarav_live", false),
            settings: {
                billing: {
                    address: "14 Pali Hill, Bandra West",
                    city: "Mumbai",
                    state: "Maharashtra",
                    zip: "400050",
                    country: "India",
                    taxId: "27AABCR4412K1Z8",
                    businessName: "Resonance Live Experiences Pvt Ltd",
                },
                preferences: { language: "en", currency: "INR", timezone: "Asia/Kolkata", theme: "dark", dateFormat: "DD/MM/YYYY" },
            },
            organizerProfile: {
                personalInfo: { dateOfBirth: new Date("1988-11-08T00:00:00Z") },
                businessInfo: {
                    businessName: "Resonance Live Experiences Pvt Ltd",
                    businessType: "Private Limited",
                    address: "14 Pali Hill, Bandra West, Mumbai 400050",
                    phone: "+919820776611",
                    email: "booking@resonancelive.frontrow.demo",
                    website: "https://resonancelive.frontrow.demo",
                },
                venueInfo: {
                    name: "Bandra Bayfront Amphitheatre",
                    type: "Amphitheatre",
                    address: "Carter Road Promenade, Bandra West, Mumbai",
                    capacity: 2500,
                    costPerDay: 240000,
                    description: "Open-air acoustic amphitheatre overlooking the Arabian Sea with Meyer Sound line arrays.",
                    photos: [aaravVenuePhoto.url],
                },
                eventTypes: ["Music", "Culture", "Comedy"],
                experience: "9 years producing 140+ live concerts and city-scale festivals across India and the UK.",
                documents: {
                    license: "https://res.cloudinary.com/demo/raw/upload/resonance-license.pdf",
                    insurance: "https://res.cloudinary.com/demo/raw/upload/resonance-insurance.pdf",
                    identity: "https://res.cloudinary.com/demo/raw/upload/resonance-kyc.pdf",
                },
                payoutPreferences: {
                    primaryMethod: "bank",
                    payoutSchedule: "after_event",
                    duringEventAdvancePercent: 50,
                    bank: {
                        accountHolder: "Resonance Live Experiences Pvt Ltd",
                        accountNumber: "50200048192041",
                        ifsc: "HDFC0000142",
                        bankName: "HDFC Bank",
                    },
                },
                isCompleted: true,
                status: "approved",
            },
        },
    });

    const ishaAvatar = media.get("avatars/isha_tech");
    const ishaVenuePhoto = media.get("venues/bengaluru-atrium");
    const isha = await createPersona({
        group: "Organizer",
        personaLabel: "Approved Tech & AI Summit Organizer",
        userId: "isha_tech",
        email: "isha.tech@frontrow.demo",
        notes: "Bengaluru/SF/Singapore; verified UPI + during_event payout; 3-edition Series, fixed currency rates, private invite-only, sold-out+waitlist",
        doc: {
            role: "organizer",
            profileStatus: "completed",
            permissions: { ...orgFullPerms },
            profile: {
                firstName: "Isha",
                lastName: "Krishnamurthy",
                phone: "+919845091122",
                avatar: ishaAvatar.url,
                bio: "Program director at Frontier Stack Guild — hosting global AI engineering summits, distributed systems labs, and founder roundtables.",
                website: "https://frontierstack.frontrow.demo",
                address: { street: "88 Church Street, Shanthala Nagar", city: "Bengaluru", state: "Karnataka", zipCode: "560001", country: "India" },
            },
            sessions: buildUserSessions("isha_tech", false),
            settings: {
                billing: {
                    address: "88 Church Street",
                    city: "Bengaluru",
                    state: "Karnataka",
                    zip: "560001",
                    country: "India",
                    taxId: "29AABCF7821M1Z2",
                    businessName: "Frontier Stack Guild LLP",
                },
                preferences: { language: "en", currency: "INR", timezone: "Asia/Kolkata", theme: "light", dateFormat: "YYYY-MM-DD" },
            },
            organizerProfile: {
                personalInfo: { dateOfBirth: new Date("1990-04-19T00:00:00Z") },
                businessInfo: {
                    businessName: "Frontier Stack Guild LLP",
                    businessType: "LLP",
                    address: "88 Church Street, Bengaluru 560001",
                    phone: "+919845091122",
                    email: "team@frontierstack.frontrow.demo",
                    website: "https://frontierstack.frontrow.demo",
                },
                venueInfo: {
                    name: "Nexus AI Atrium Bengaluru",
                    type: "Convention Center",
                    address: "Outer Ring Road, Bellandur, Bengaluru",
                    capacity: 1200,
                    costPerDay: 185000,
                    description: "Dual-stage tech convention hall with 10Gbps fiber, live streaming studio, and workshop pods.",
                    photos: [ishaVenuePhoto.url],
                },
                eventTypes: ["Technology", "Robotics", "Science"],
                experience: "7 years orchestrating multi-city developer summits in Bengaluru, Singapore, and San Francisco.",
                payoutPreferences: {
                    primaryMethod: "upi",
                    payoutSchedule: "during_event",
                    duringEventAdvancePercent: 60,
                    upi: {
                        vpa: "frontierstack@icici",
                        accountHolder: "Frontier Stack Guild LLP",
                    },
                },
                isCompleted: true,
                status: "approved",
            },
        },
    });

    const meeraAvatar = media.get("avatars/meera_wellness");
    const meeraVenuePhoto = media.get("venues/delhi-conservatory");
    const meera = await createPersona({
        group: "Organizer",
        personaLabel: "Approved Wellness, Arts & Culinary Organizer",
        userId: "meera_wellness",
        email: "meera.wellness@frontrow.demo",
        notes: "New Delhi/NYC/London; pending razorpay_linked + per_booking payout; free community, paid workshops, pending/rejected & soft-deleted events",
        doc: {
            role: "organizer",
            profileStatus: "completed",
            permissions: { ...orgFullPerms },
            profile: {
                firstName: "Meera",
                lastName: "Chatterjee",
                phone: "+919810345678",
                avatar: meeraAvatar.url,
                bio: "Curator of slow-living experiences: sunrise breathwork, artisanal culinary labs, ceramics studios, and sound baths.",
                website: "https://solsticeatelier.frontrow.demo",
                address: { street: "22 Lodhi Colony Market", city: "New Delhi", state: "Delhi", zipCode: "110003", country: "India" },
            },
            sessions: buildUserSessions("meera_wellness", false),
            settings: {
                billing: {
                    address: "22 Lodhi Colony Market",
                    city: "New Delhi",
                    state: "Delhi",
                    zip: "110003",
                    country: "India",
                    taxId: "07AADCS5590Q1Z9",
                    businessName: "Solstice Atelier & Wellness Co.",
                },
                preferences: { language: "en", currency: "INR", timezone: "Asia/Kolkata", theme: "light", dateFormat: "MMM D, YYYY" },
            },
            organizerProfile: {
                personalInfo: { dateOfBirth: new Date("1992-09-03T00:00:00Z") },
                businessInfo: {
                    businessName: "Solstice Atelier & Wellness Co.",
                    businessType: "Sole Proprietorship",
                    address: "22 Lodhi Colony Market, New Delhi 110003",
                    phone: "+919810345678",
                    email: "hello@solsticeatelier.frontrow.demo",
                    website: "https://solsticeatelier.frontrow.demo",
                },
                venueInfo: {
                    name: "Lodhi Botanical Conservatory",
                    type: "Botanical Studio",
                    address: "Lodhi Gardens Precinct, New Delhi",
                    capacity: 180,
                    costPerDay: 55000,
                    description: "Sunlit glasshouse and courtyard designed for mindful workshops, culinary tables, and ceramic art.",
                    photos: [meeraVenuePhoto.url],
                },
                eventTypes: ["Wellness", "Food", "Art"],
                experience: "5 years hosting mindful retreats, craft workshops, and supper clubs across Delhi, London, and NYC.",
                payoutPreferences: {
                    primaryMethod: "razorpay_linked",
                    payoutSchedule: "per_booking",
                    razorpayAccountId: "acct_showcase_solstice03",
                },
                isCompleted: true,
                status: "approved",
            },
        },
    });

    const vikramAvatar = media.get("avatars/vikram_stage");
    const vikram = await createPersona({
        group: "Organizer",
        personaLabel: "Pending Organizer (7d Left)",
        userId: "vikram_stage",
        email: "vikram.stage@frontrow.demo",
        notes: "Pending approval inside 10-day window (isCompleted: true, incompleteDeadlineAt: +7d); pending events & active draft",
        doc: {
            role: "organizer",
            profileStatus: "completed",
            permissions: { ...orgPendingPerms },
            profile: {
                firstName: "Vikram",
                lastName: "Malhotra",
                phone: "+919821556677",
                avatar: vikramAvatar.url,
                bio: "Independent cinema curator and festival programmer in Mumbai.",
                address: { street: "7 Versova Yari Road, Andheri West", city: "Mumbai", state: "Maharashtra", zipCode: "400061", country: "India" },
            },
            organizerProfile: {
                personalInfo: { dateOfBirth: new Date("1989-01-27T00:00:00Z") },
                businessInfo: {
                    businessName: "Celluloid Frame Collective",
                    businessType: "Studio",
                    address: "7 Versova Yari Road, Mumbai 400061",
                    phone: "+919821556677",
                    email: "submissions@celluloidframe.frontrow.demo",
                    website: "https://celluloidframe.frontrow.demo",
                },
                venueInfo: {
                    name: "Versova Screening Room",
                    type: "Screening Theatre",
                    address: "Andheri West, Mumbai",
                    capacity: 140,
                    costPerDay: 42000,
                    description: "4K laser projection screening hall with director talkback acoustics.",
                    photos: [media.get("events/indie-film").url],
                },
                eventTypes: ["Film", "Literature"],
                experience: "4 years running indie short film nights and screenwriter labs.",
                isCompleted: true,
                incompleteDeadlineAt: daysFromNow(7),
                status: "pending",
            },
        },
    });

    const devAvatar = media.get("avatars/dev_summits");
    const dev = await createPersona({
        group: "Organizer",
        personaLabel: "Locked Incomplete Organizer (-3d Past Deadline)",
        userId: "dev_summits",
        email: "dev.summits@frontrow.demo",
        notes: "Pending incomplete organizer past 10-day deadline (isCompleted: false, incompleteDeadlineAt: -3d)",
        doc: {
            role: "organizer",
            profileStatus: "incomplete",
            permissions: { ...orgPendingPerms },
            profile: {
                firstName: "Dev",
                lastName: "Kulkarni",
                phone: "+919890112233",
                avatar: devAvatar.url,
                bio: "Community hackathon coordinator in Pune.",
                address: { street: "FC Road, Shivajinagar", city: "Pune", state: "Maharashtra", zipCode: "411004", country: "India" },
            },
            organizerProfile: {
                businessInfo: {
                    businessName: "Deccan Hack Guild",
                    businessType: "Non-Profit",
                    address: "FC Road, Pune",
                    phone: "+919890112233",
                    email: "hello@deccanhack.frontrow.demo",
                },
                eventTypes: ["Technology", "Education"],
                isCompleted: false,
                incompleteDeadlineAt: daysFromNow(-3),
                status: "pending",
            },
        },
    });

    const sanyaAvatar = media.get("avatars/sanya_curates");
    const sanyaReason = "Venue fire-safety certificate and municipal sound clearance expired; resubmit updated compliance documents.";
    const sanya = await createPersona({
        group: "Organizer",
        personaLabel: "Rejected Organizer",
        userId: "sanya_curates",
        email: "sanya.curates@frontrow.demo",
        notes: "Rejected application (status: rejected, isCompleted: true, rejectionReason + refunded registration payment)",
        doc: {
            role: "organizer",
            profileStatus: "completed",
            permissions: { ...orgPendingPerms },
            profile: {
                firstName: "Sanya",
                lastName: "Bhatia",
                phone: "+919871998877",
                avatar: sanyaAvatar.url,
                bio: "Pop-up nightlife and rooftop experiences producer.",
                address: { street: "Hauz Khas Village", city: "New Delhi", state: "Delhi", zipCode: "110016", country: "India" },
            },
            organizerProfile: {
                personalInfo: { dateOfBirth: new Date("1993-06-11T00:00:00Z") },
                businessInfo: {
                    businessName: "Velvet Terrace Pop-Ups",
                    businessType: "Sole Proprietorship",
                    address: "Hauz Khas Village, New Delhi 110016",
                    phone: "+919871998877",
                    email: "sanya@velvetterrace.frontrow.demo",
                },
                venueInfo: {
                    name: "Hauz Khas Rooftop Deck",
                    type: "Rooftop Lounge",
                    address: "Hauz Khas Village, New Delhi",
                    capacity: 220,
                    costPerDay: 70000,
                    description: "Open terrace lounge.",
                    photos: [media.get("events/candlelight-popup").url],
                },
                eventTypes: ["Music", "Drink"],
                experience: "2 years running pop-up gatherings.",
                isCompleted: true,
                status: "rejected",
            },
        },
        extraUpdate: {
            "organizerProfile.rejectionReason": sanyaReason,
        },
    });

    // ------------------------------------------------------------------------
    // 3. THREE ADMINS (Alongside preserved Head Admin)
    // ------------------------------------------------------------------------
    const aditiAvatar = media.get("avatars/aditi_mod");
    const aditi = await createPersona({
        group: "Admin",
        personaLabel: "Full Moderator Admin",
        userId: "aditi_mod",
        email: "aditi.mod@frontrow.demo",
        notes: "Default full admin permissions across events, categories, organizers, users, settings, logs & RBAC",
        doc: {
            role: "admin",
            profileStatus: "completed",
            permissions: getDefaultPermissionsForRole("admin"),
            profile: {
                firstName: "Aditi",
                lastName: "Deshmukh",
                phone: "+919820001101",
                avatar: aditiAvatar.url,
                bio: "Lead Platform Moderator overseeing event quality, category governance, and organizer onboarding.",
                address: { street: "Nariman Point", city: "Mumbai", state: "Maharashtra", zipCode: "400021", country: "India" },
            },
            sessions: buildUserSessions("aditi_mod", false),
        },
    });

    const arjunAvatar = media.get("avatars/arjun_ops");
    const arjun = await createPersona({
        group: "Admin",
        personaLabel: "Operations & Support Admin",
        userId: "arjun_ops",
        email: "arjun.ops@frontrow.demo",
        notes: "Scoped to users, suspension appeals, bookings, notifications, audit logs & error logs",
        doc: {
            role: "admin",
            profileStatus: "completed",
            permissions: {
                ...buildBaseFalsePermissions(),
                events_view: true,
                bookings_view: true,
                bookings_cancel: true,
                bookings_manage: true,
                users_view: true,
                users_manage: true,
                users_edit: true,
                users_delete: true,
                organizers_manage: true,
                notifications_view: true,
                notifications_manage: true,
                analytics_view: true,
                error_logs_view: true,
                error_logs_details: true,
                error_logs_manage: true,
                audit_logs_view: true,
                audit_logs_details: true,
                audit_logs_manage: true,
            },
            profile: {
                firstName: "Arjun",
                lastName: "Raghavan",
                phone: "+919840002202",
                avatar: arjunAvatar.url,
                bio: "Trust, Safety & Operations specialist handling attendee appeals, booking escalations, and incident triage.",
                address: { street: "MG Road", city: "Bengaluru", state: "Karnataka", zipCode: "560001", country: "India" },
            },
            sessions: buildUserSessions("arjun_ops", false),
        },
    });

    const nehaAvatar = media.get("avatars/neha_analyst");
    const neha = await createPersona({
        group: "Admin",
        personaLabel: "Restricted Analyst Admin (Read-Only)",
        userId: "neha_analyst",
        email: "neha.analyst@frontrow.demo",
        notes: "10-domain RBAC demo: strictly read-only view permissions (no mutate, delete, or approve)",
        doc: {
            role: "admin",
            profileStatus: "completed",
            permissions: {
                ...buildBaseFalsePermissions(),
                events_view: true,
                bookings_view: true,
                users_view: true,
                notifications_view: true,
                analytics_view: true,
                error_logs_view: true,
                error_logs_details: true,
                audit_logs_view: true,
                audit_logs_details: true,
            },
            profile: {
                firstName: "Neha",
                lastName: "Srinivasan",
                phone: "+919811003303",
                avatar: nehaAvatar.url,
                bio: "Platform Business Intelligence & Compliance Analyst with read-only observability across dashboards and logs.",
                address: { street: "Connaught Place", city: "New Delhi", state: "Delhi", zipCode: "110001", country: "India" },
            },
            sessions: buildUserSessions("neha_analyst", false),
        },
    });

    return {
        users: { ananya, liam, priya, rohan, kabir },
        organizers: { aarav, isha, meera, vikram, dev, sanya },
        approvedOrganizers: [aarav, isha, meera],
        admins: { aditi, arjun, neha },
        headAdmin,
        credentials,
    };
}

async function seedRolePermissionsAndAddresses(personas) {
    await RolePermission.findOneAndUpdate(
        { role: "user" },
        {
            $set: {
                role: "user",
                system: true,
                permissions: { ...DEFAULT_ROLE_PERMISSIONS.user },
            },
        },
        { upsert: true, new: true }
    );

    const addressPayload = [
        {
            user: personas.users.ananya._id,
            label: "Home",
            line1: "402 Seaface Residency, Worli",
            city: "Mumbai",
            state: "Maharashtra",
            zip: "400018",
            country: "India",
            isDefault: true,
        },
        {
            user: personas.users.ananya._id,
            label: "Office",
            line1: "18th Floor, One BKC, Bandra East",
            city: "Mumbai",
            state: "Maharashtra",
            zip: "400051",
            country: "India",
            isDefault: false,
        },
        {
            user: personas.users.liam._id,
            label: "Home",
            line1: "24 Clerkenwell Green",
            city: "London",
            state: "England",
            zip: "EC1R 0NA",
            country: "United Kingdom",
            isDefault: true,
        },
        {
            user: personas.users.liam._id,
            label: "Office",
            line1: "548 Market Street, Suite 412",
            city: "San Francisco",
            state: "California",
            zip: "94104",
            country: "United States",
            isDefault: false,
        },
        {
            user: personas.users.priya._id,
            label: "Home",
            line1: "12th Main Road, Indiranagar",
            city: "Bengaluru",
            state: "Karnataka",
            zip: "560008",
            country: "India",
            isDefault: true,
        },
    ];

    const addresses = await Address.insertMany(addressPayload);
    return addresses.length;
}

async function seedCategoriesAndVenues(personas) {
    // 1. Initialize 30 curated global categories
    await initCategories();

    // 2. Add custom categories (2 approved org-scoped, 2 pending org-proposed, 1 rejected org-scoped; event-scoped added after events)
    const customSpecs = [
        {
            name: "Synthwave",
            description: "Retro-futuristic electronic concerts and modular synth showcases",
            tags: ["electronic", "synth", "live"],
            scope: "organizer",
            approvalStatus: "approved",
            ownerOrganizer: personas.organizers.aarav._id,
            createdBy: personas.organizers.aarav._id,
            priority: 62,
        },
        {
            name: "Agentic",
            description: "Autonomous AI agents, tool-calling systems, and multi-agent architectures",
            tags: ["ai", "agents", "llm"],
            scope: "organizer",
            approvalStatus: "approved",
            ownerOrganizer: personas.organizers.isha._id,
            createdBy: personas.organizers.isha._id,
            priority: 61,
        },
        {
            name: "Ceramics",
            description: "Wheel-throwing pottery workshops, kiln glazing, and studio exhibitions",
            tags: ["pottery", "clay", "craft"],
            scope: "organizer",
            approvalStatus: "pending",
            ownerOrganizer: personas.organizers.meera._id,
            createdBy: personas.organizers.meera._id,
            priority: 55,
        },
        {
            name: "Quantum",
            description: "Quantum cryptography, qubit hardware talks, and post-quantum security",
            tags: ["qubits", "cryptography", "physics"],
            scope: "organizer",
            approvalStatus: "pending",
            ownerOrganizer: personas.organizers.isha._id,
            createdBy: personas.organizers.isha._id,
            priority: 54,
        },
        {
            name: "Breathwork",
            description: "Guided somatic breathing, ice-bath recovery, and nervous-system workshops",
            tags: ["mindfulness", "somatic", "wellness"],
            scope: "organizer",
            approvalStatus: "rejected",
            ownerOrganizer: personas.organizers.meera._id,
            createdBy: personas.organizers.meera._id,
            priority: 40,
        },
    ];

    for (const c of customSpecs) {
        const check = validateSingleTypeCategoryName(c.name);
        if (!check.isValid) throw new Error(`Invalid custom category: ${c.name}`);
        await Category.create({
            ...c,
            name: check.normalized,
            slug: check.slug,
            isActive: true,
        });
    }

    const allCats = await Category.find({ isActive: true }).lean();
    const catBySlug = new Map(allCats.map((c) => [c.slug, c]));

    // 3. Venues (active & archived across global + Indian metros)
    const venues = {};
    venues.mumbaiBayfront = await Venue.create({
        name: "Bandra Bayfront Amphitheatre",
        address: "Carter Road Promenade, Bandra West",
        city: "Mumbai",
        state: "Maharashtra",
        country: "India",
        coordinates: { lat: 19.0607, lng: 72.8211 },
        locationAccuracy: "exact",
        parking: "Dedicated valet & 350-car promenade lot",
        entryNotes: "Present encrypted QR pass at Seafront Gate A or VIP Gate.",
        venueType: "Amphitheatre",
        capacity: 2500,
        costPerDay: 240000,
        description: "Waterfront acoustic amphitheatre in Bandra West.",
        createdBy: personas.organizers.aarav._id,
        isArchived: false,
    });

    venues.mumbaiStudio = await Venue.create({
        name: "Lower Parel Acoustic Vault",
        address: "Kamala Mills Compound, Senapati Bapat Marg",
        city: "Mumbai",
        state: "Maharashtra",
        country: "India",
        coordinates: { lat: 19.0048, lng: 72.8258 },
        locationAccuracy: "exact",
        parking: "Multi-level Kamala Mills basement parking",
        entryNotes: "Gate A check-in opens 45 minutes prior to showtime.",
        venueType: "Listening Room",
        capacity: 320,
        costPerDay: 85000,
        description: "Intimate studio hall tuned for acoustic and vinyl listening sets.",
        createdBy: personas.organizers.aarav._id,
        isArchived: false,
    });

    venues.londonHall = await Venue.create({
        name: "Southbank Philharmonic Atrium",
        address: "Belvedere Road, South Bank",
        city: "London",
        state: "England",
        country: "United Kingdom",
        coordinates: { lat: 51.5055, lng: -0.1168 },
        locationAccuracy: "exact",
        parking: "Waterloo Underground 3 min walk; cycle dock onsite",
        entryNotes: "River Terrace Entrance — photo ID required for VIP Lounge.",
        venueType: "Concert Hall",
        capacity: 1100,
        costPerDay: 4500,
        description: "Iconic acoustic hall along the Thames.",
        createdBy: personas.organizers.aarav._id,
        isArchived: false,
    });

    venues.aaravArchived = await Venue.create({
        name: "Juhu Heritage Courtyard (Archived)",
        address: "Juhu Tara Road, Santacruz West",
        city: "Mumbai",
        state: "Maharashtra",
        country: "India",
        coordinates: { lat: 19.0988, lng: 72.8264 },
        locationAccuracy: "approximate",
        parking: "Limited street parking",
        entryNotes: "Venue retired after seasonal renovation.",
        venueType: "Courtyard",
        capacity: 200,
        costPerDay: 60000,
        description: "Former acoustic courtyard venue.",
        createdBy: personas.organizers.aarav._id,
        isArchived: true,
    });

    venues.bengaluruAtrium = await Venue.create({
        name: "Nexus AI Atrium Bengaluru",
        address: "Outer Ring Road, Bellandur",
        city: "Bengaluru",
        state: "Karnataka",
        country: "India",
        coordinates: { lat: 12.9279, lng: 77.6762 },
        locationAccuracy: "exact",
        parking: "Tech park visitor tower parking + EV bays",
        entryNotes: "Badge printing & QR check-in at Main Innovation Lobby.",
        venueType: "Convention Center",
        capacity: 1200,
        costPerDay: 185000,
        description: "Flagship AI & hardware convention center in Bengaluru.",
        createdBy: personas.organizers.isha._id,
        isArchived: false,
    });

    venues.singaporeMarina = await Venue.create({
        name: "Marina Tech Sands Expo Hall",
        address: "10 Bayfront Avenue",
        city: "Singapore",
        state: "Central",
        country: "Singapore",
        coordinates: { lat: 1.2834, lng: 103.8607 },
        locationAccuracy: "exact",
        parking: "Bayfront MRT direct underground link",
        entryNotes: "Level 3 Expo Foyer check-in.",
        venueType: "Convention Center",
        capacity: 900,
        costPerDay: 7200,
        description: "Hybrid broadcast-ready summit auditorium.",
        createdBy: personas.organizers.isha._id,
        isArchived: false,
    });

    venues.sfPier = await Venue.create({
        name: "Pier 27 Innovation Pavilion",
        address: "The Embarcadero, Pier 27",
        city: "San Francisco",
        state: "California",
        country: "United States",
        coordinates: { lat: 37.8065, lng: -122.4016 },
        locationAccuracy: "exact",
        parking: "Embarcadero public garage 2 blocks south",
        entryNotes: "Waterfront North Gate digital pass scan.",
        venueType: "Expo Pavilion",
        capacity: 1000,
        costPerDay: 9500,
        description: "Bayfront convention hall for AI & cloud builders.",
        createdBy: personas.organizers.isha._id,
        isArchived: false,
    });

    venues.delhiConservatory = await Venue.create({
        name: "Lodhi Botanical Conservatory",
        address: "Lodhi Gardens Precinct, Lodhi Road",
        city: "New Delhi",
        state: "Delhi",
        country: "India",
        coordinates: { lat: 28.5931, lng: 77.2197 },
        locationAccuracy: "exact",
        parking: "Gate 2 Visitor Parking (Lodhi Road)",
        entryNotes: "Wear comfortable footwear; mats & aprons provided.",
        venueType: "Botanical Studio",
        capacity: 180,
        costPerDay: 55000,
        description: "Garden glasshouse for culinary, yoga, and craft workshops.",
        createdBy: personas.organizers.meera._id,
        isArchived: false,
    });

    venues.nycLoft = await Venue.create({
        name: "SoHo Ceramic & Culinary Loft",
        address: "118 Mercer Street, Floor 4",
        city: "New York",
        state: "New York",
        country: "United States",
        coordinates: { lat: 40.7243, lng: -73.9997 },
        locationAccuracy: "exact",
        parking: "Prince St Subway 2 min walk",
        entryNotes: "Intercom #402 at freight/passenger lobby.",
        venueType: "Creative Loft",
        capacity: 90,
        costPerDay: 3200,
        description: "Daylight studio loft in SoHo.",
        createdBy: personas.organizers.meera._id,
        isArchived: false,
    });

    venues.vikramCinema = await Venue.create({
        name: "Versova Screening Room",
        address: "7 Yari Road, Andheri West",
        city: "Mumbai",
        state: "Maharashtra",
        country: "India",
        coordinates: { lat: 19.1364, lng: 72.8165 },
        locationAccuracy: "exact",
        parking: "Valet available at Versova Promenade",
        entryNotes: "Doors seal 10 minutes after screening begins.",
        venueType: "Screening Theatre",
        capacity: 140,
        costPerDay: 42000,
        description: "4K laser screening studio.",
        createdBy: personas.organizers.vikram._id,
        isArchived: false,
    });

    return { catBySlug, venues };
}

function buildVenueSnapshot(venue) {
    return {
        name: venue.name,
        address: venue.address,
        city: venue.city,
        state: venue.state,
        country: venue.country,
        coordinates: venue.coordinates,
        parking: venue.parking,
        entryNotes: venue.entryNotes,
    };
}

async function seedEvents(personas, media, catBySlug, venues) {
    const catIds = (...slugs) =>
        slugs.map((s) => catBySlug.get(s)?._id).filter(Boolean);

    const todayIstDate = getLocalTodayMidnightAsUtcDate("Asia/Kolkata");

    const makeEvent = async (def) => {
        const eventDate = def.date || daysFromNow(def.daysOffset);
        const startTime = def.startTime || "10:00 AM";
        const durationHours = def.durationHours || 4;
        const timezone = def.timezone || "Asia/Kolkata";
        const { startsAt, endsAt } = computeCanonicalEventTimestamps(eventDate, startTime, timezone, durationHours);

        const cover = media.get(def.mediaKey);
        const gallery = (def.galleryKeys || []).map((k, idx) => ({
            url: media.get(k).url,
            alt: `${def.title} Highlight ${idx + 1}`,
        }));

        const location = { mode: def.mode };
        if (def.mode === "physical" || def.mode === "hybrid") {
            location.physical = {
                venueId: def.venue._id,
                venueSnapshot: buildVenueSnapshot(def.venue),
            };
        }
        if (def.mode === "online" || def.mode === "hybrid") {
            location.online = def.online || {
                platform: "Frontrow Live Stage",
                joinUrl: `https://live.frontrow.demo/room/${crypto.randomBytes(4).toString("hex")}`,
                accessNotes: "Encrypted ticket pass unlocks your personalized stream link 15 minutes before start.",
            };
        }

        const totalCap = def.tickets.reduce((sum, t) => sum + t.quantity, 0);
        const doc = await Event.create({
            title: def.title,
            description: def.description,
            categories: def.categories,
            tags: def.tags,
            eventType: def.eventType || "public",
            date: eventDate,
            startTime,
            durationHours,
            timezone,
            currency: def.currency,
            originalCurrency: def.currency,
            currencyRateMode: def.currencyRateMode || "live",
            lockedExchangeRates: def.lockedExchangeRates || null,
            exchangeRatesLockedAt: def.lockedExchangeRates ? daysFromNow(-5) : null,
            payoutConfig: def.payoutConfig || { useDefaultMethod: true },
            startsAt,
            endsAt,
            location,
            images: {
                cover: { url: cover.url, alt: `${def.title} Cover` },
                card: { url: cover.url, alt: `${def.title} Card` },
                gallery,
            },
            tickets: def.tickets.map((t) => ({
                name: t.name,
                price: t.price,
                currency: def.currency,
                originalCurrency: def.currency,
                quantity: t.quantity,
                sold: 0,
            })),
            capacity: totalCap,
            allowWaitList: Boolean(def.allowWaitList),
            highlights: def.highlights || [
                "Curated headline sessions and interactive Q&A",
                "AES-256-GCM encrypted QR admission pass",
                "Instant PDF/HTML ticket wallet delivery",
            ],
            schedule: def.schedule || [
                { time: startTime, title: "Doors Open & QR Check-in" },
                { time: "Main Session", title: "Featured Experience" },
                { time: "Closing", title: "Community Mixer" },
            ],
            rating: def.rating || 0,
            bookingsCount: 0,
            viewCount: def.viewCount || 250,
            reviews: [],
            invitations: def.invitations || [],
            seriesId: def.seriesId || undefined,
            editionNumber: def.editionNumber || 1,
            editionLabel: def.editionLabel || "",
            parentEvent: def.parentEvent || null,
            policies: def.policies || {
                refund: "Full refund available up to 48 hours before event start.",
                ageLimit: def.eventType === "private" ? "21+ with valid photo ID" : "All ages welcome",
                entry: "Valid QR pass required at check-in.",
            },
            organizer: def.organizer._id,
            organizerSnapshot: {
                name: def.organizer.organizerProfile?.businessInfo?.businessName || `${def.organizer.profile.firstName} ${def.organizer.profile.lastName}`,
                bio: def.organizer.profile.bio,
                website: def.organizer.organizerProfile?.businessInfo?.website || def.organizer.profile.website,
            },
            approvalStatus: def.approvalStatus || "approved",
            rejectionMessage: def.rejectionMessage || undefined,
            approvedAt: def.approvalStatus === "approved" ? daysFromNow(Math.min(-1, (def.daysOffset ?? 0) - 7)) : undefined,
            isDeleted: Boolean(def.isDeleted),
        });

        return doc;
    };

    const { aarav, isha, meera, vikram } = personas.organizers;
    const { ananya, liam, priya } = personas.users;

    const events = {};

    // --- AARAV (Music & Live Festival) ---
    events.mumbaiFest = await makeEvent({
        title: "Echoes of Sound: Mumbai Monsoon Music Festival",
        description: "Two-stage seafront festival uniting indie electronic, classical fusion, and visual projection artists along Bandra Bayfront.",
        categories: catIds("music", "culture", "synthwave"),
        tags: ["festival", "mumbai", "live-music", "featured"],
        mode: "physical",
        venue: venues.mumbaiBayfront,
        organizer: aarav,
        daysOffset: 14,
        startTime: "04:00 PM",
        durationHours: 7,
        timezone: "Asia/Kolkata",
        currency: "INR",
        mediaKey: "events/music-festival-main",
        galleryKeys: ["events/music-festival-crowd", "reviews/concert-lights"],
        tickets: [
            { name: "Early Bird GA", price: 1499, quantity: 120 },
            { name: "Fan Pit Pass", price: 2999, quantity: 60 },
            { name: "Backstage VIP", price: 6499, quantity: 25 },
        ],
        allowWaitList: true,
        viewCount: 4820,
        approvalStatus: "approved",
    });

    // LIVE TODAY (Dec 26, 2026) — active in Asia/Kolkata right now for TicketVerifier
    events.liveTodayAcoustic = await makeEvent({
        title: "Frontrow Live Acoustic Showcase — Winter Sessions",
        description: "Today's live intimate acoustic & unplugged showcase at Lower Parel Acoustic Vault. Gate scanners active all day for real-time QR admission verification.",
        categories: catIds("music", "art"),
        tags: ["live-today", "acoustic", "mumbai", "gate-active"],
        mode: "physical",
        venue: venues.mumbaiStudio,
        organizer: aarav,
        date: todayIstDate,
        daysOffset: 0,
        startTime: "08:00 AM",
        durationHours: 14,
        timezone: "Asia/Kolkata",
        currency: "INR",
        mediaKey: "events/acoustic-live",
        galleryKeys: ["reviews/concert-stage"],
        tickets: [
            { name: "Standard Seating", price: 999, quantity: 80 },
            { name: "Front Row Lounge", price: 2499, quantity: 20 },
        ],
        viewCount: 1940,
        approvalStatus: "approved",
    });

    const todayCheck = isEventDayActive(events.liveTodayAcoustic, new Date());
    if (!todayCheck.isEventDay) {
        throw new Error(`Live today event failed isEventDayActive check: ${JSON.stringify(todayCheck)}`);
    }

    events.londonPhilharmonic = await makeEvent({
        title: "Southbank Indie & Philharmonic Crossover",
        description: "A 42-piece chamber orchestra performing reimagined indie anthems and modern cinematic scores on London's South Bank.",
        categories: catIds("music", "theater"),
        tags: ["london", "orchestra", "indie", "philharmonic"],
        mode: "physical",
        venue: venues.londonHall,
        organizer: aarav,
        daysOffset: 28,
        startTime: "07:30 PM",
        durationHours: 3,
        timezone: "Europe/London",
        currency: "GBP",
        mediaKey: "events/philharmonic-stage",
        galleryKeys: ["events/acoustic-live"],
        tickets: [
            { name: "Balcony Seat", price: 45, quantity: 100 },
            { name: "Stalls Premium", price: 95, quantity: 60 },
        ],
        viewCount: 1620,
        approvalStatus: "approved",
    });

    events.pastVinylNight = await makeEvent({
        title: "Midnight Vinyl & Electronic Resonance",
        description: "Sold-out audiophile vinyl showcase and modular synth night recorded live in Mumbai.",
        categories: catIds("music", "synthwave"),
        tags: ["vinyl", "electronic", "past", "reviewed"],
        mode: "physical",
        venue: venues.mumbaiStudio,
        organizer: aarav,
        daysOffset: -21,
        startTime: "08:00 PM",
        durationHours: 5,
        timezone: "Asia/Kolkata",
        currency: "INR",
        mediaKey: "events/electronic-vinyl",
        galleryKeys: ["reviews/concert-lights", "reviews/concert-stage"],
        tickets: [
            { name: "Collector Pass", price: 1299, quantity: 100 },
            { name: "Listening Booth VIP", price: 2799, quantity: 30 },
        ],
        viewCount: 2890,
        approvalStatus: "approved",
    });

    events.privateJazzLondon = await makeEvent({
        title: "Crossroads Jazz & Craft Spirits Evening",
        description: "Invite-only late evening quartet performance paired with small-batch tasting flights.",
        categories: catIds("music", "drink"),
        tags: ["private", "jazz", "london", "invite-only"],
        eventType: "private",
        mode: "physical",
        venue: venues.londonHall,
        organizer: aarav,
        daysOffset: 19,
        startTime: "08:00 PM",
        durationHours: 3.5,
        timezone: "Europe/London",
        currency: "GBP",
        mediaKey: "events/jazz-mixology",
        tickets: [{ name: "Invited Patron Pass", price: 75, quantity: 50 }],
        invitations: [
            { email: priya.email, user: priya._id, invitedBy: aarav._id, status: "pending", invitedAt: daysFromNow(-3), token: crypto.randomBytes(12).toString("hex") },
            { email: liam.email, user: liam._id, invitedBy: aarav._id, status: "accepted", invitedAt: daysFromNow(-5), token: crypto.randomBytes(12).toString("hex") },
        ],
        viewCount: 410,
        approvalStatus: "approved",
    });

    events.pastRooftop = await makeEvent({
        title: "Autumn Rooftop Sundowner Sessions",
        description: "Sunset house & live percussion session overlooking the Mumbai skyline.",
        categories: catIds("music", "community"),
        tags: ["sundowner", "mumbai", "past"],
        mode: "physical",
        venue: venues.mumbaiBayfront,
        organizer: aarav,
        daysOffset: -55,
        startTime: "05:30 PM",
        durationHours: 4.5,
        timezone: "Asia/Kolkata",
        currency: "INR",
        mediaKey: "events/rooftop-sundowner",
        tickets: [{ name: "Sunset Pass", price: 1199, quantity: 150 }],
        viewCount: 1540,
        approvalStatus: "approved",
    });

    // --- ISHA (Tech & AI Summit — Series, Fixed Currency, Private, Sold-Out Waitlist) ---
    const seriesId = "series-global-ai-agents-2026";
    events.aiSeriesEd1 = await makeEvent({
        title: "Global AI & Autonomous Agents Summit — Bengaluru",
        description: "Edition 1 of our flagship international series covering production agentic workflows, eval harnesses, and real-time inference.",
        categories: catIds("technology", "agentic", "science"),
        tags: ["ai", "agents", "series", "bengaluru"],
        mode: "hybrid",
        venue: venues.bengaluruAtrium,
        organizer: isha,
        daysOffset: -40,
        startTime: "09:30 AM",
        durationHours: 8,
        timezone: "Asia/Kolkata",
        currency: "INR",
        mediaKey: "events/ai-summit-bengaluru",
        galleryKeys: ["reviews/summit-keynote"],
        tickets: [
            { name: "Builder Pass", price: 2499, quantity: 200 },
            { name: "Virtual Stream", price: 499, quantity: 300 },
        ],
        seriesId,
        editionNumber: 1,
        editionLabel: "Edition 1 — Bengaluru",
        viewCount: 5400,
        approvalStatus: "approved",
    });

    events.aiSeriesEd2 = await makeEvent({
        title: "Global AI & Autonomous Agents Summit — Singapore",
        description: "Edition 2 in Singapore brings APAC AI researchers, systems architects, and enterprise builders together for 2 tracks of live engineering demos.",
        categories: catIds("technology", "agentic", "business"),
        tags: ["ai", "agents", "series", "singapore", "featured"],
        mode: "hybrid",
        venue: venues.singaporeMarina,
        organizer: isha,
        daysOffset: 11,
        startTime: "09:00 AM",
        durationHours: 8,
        timezone: "Asia/Singapore",
        currency: "SGD",
        mediaKey: "events/ai-summit-singapore",
        galleryKeys: ["events/ai-summit-bengaluru"],
        tickets: [
            { name: "In-Person Delegate", price: 180, quantity: 140 },
            { name: "Global Livestream", price: 35, quantity: 250 },
        ],
        seriesId,
        editionNumber: 2,
        editionLabel: "Edition 2 — Singapore",
        parentEvent: events.aiSeriesEd1._id,
        viewCount: 3920,
        approvalStatus: "approved",
    });

    events.aiSeriesEd3 = await makeEvent({
        title: "Global AI & Autonomous Agents Summit — San Francisco",
        description: "Edition 3 along San Francisco's Embarcadero featuring foundational model teams, robotics founders, and security researchers.",
        categories: catIds("technology", "agentic", "robotics"),
        tags: ["ai", "agents", "series", "san-francisco"],
        mode: "hybrid",
        venue: venues.sfPier,
        organizer: isha,
        daysOffset: 45,
        startTime: "09:00 AM",
        durationHours: 8,
        timezone: "America/Los_Angeles",
        currency: "USD",
        mediaKey: "events/ai-summit-sf",
        tickets: [
            { name: "Conference Pass", price: 299, quantity: 180 },
            { name: "Executive VIP", price: 699, quantity: 40 },
        ],
        seriesId,
        editionNumber: 3,
        editionLabel: "Edition 3 — San Francisco",
        parentEvent: events.aiSeriesEd1._id,
        viewCount: 3110,
        approvalStatus: "approved",
    });

    events.fixedRateMasterclass = await makeEvent({
        title: "Zero-Latency Distributed Systems Masterclass",
        description: "Deep-dive online engineering intensive covering consensus protocols, CRDTs, and lock-free MongoDB transactional architectures. Priced with locked fixed currency exchange rates.",
        categories: catIds("technology", "education"),
        tags: ["distributed-systems", "online", "fixed-fx"],
        mode: "online",
        organizer: isha,
        daysOffset: 8,
        startTime: "06:00 PM",
        durationHours: 4,
        timezone: "America/Los_Angeles",
        currency: "USD",
        currencyRateMode: "fixed",
        lockedExchangeRates: FIXED_USD_RATES,
        mediaKey: "events/distributed-systems",
        tickets: [
            { name: "Live Workshop Seat", price: 79, quantity: 120 },
            { name: "Team 3-Pack + Recordings", price: 199, quantity: 30 },
        ],
        viewCount: 1850,
        approvalStatus: "approved",
    });

    events.privateRoundtable = await makeEvent({
        title: "Founders & Frontier AI Closed-Door Roundtable",
        description: "Chatham House Rule executive roundtable connecting seed-to-Series-B AI founders and angel operators.",
        categories: catIds("business", "networking", "technology"),
        tags: ["private", "founders", "invite-only", "bengaluru"],
        eventType: "private",
        mode: "hybrid",
        venue: venues.bengaluruAtrium,
        organizer: isha,
        daysOffset: 22,
        startTime: "05:00 PM",
        durationHours: 3,
        timezone: "Asia/Kolkata",
        currency: "INR",
        mediaKey: "events/founders-roundtable",
        tickets: [{ name: "Founder Invite Pass", price: 0, quantity: 40 }],
        invitations: [
            { email: priya.email, user: priya._id, invitedBy: isha._id, status: "accepted", invitedAt: daysFromNow(-6), token: crypto.randomBytes(12).toString("hex") },
            { email: ananya.email, user: ananya._id, invitedBy: isha._id, status: "registered", invitedAt: daysFromNow(-7), token: crypto.randomBytes(12).toString("hex") },
            { email: "rhea.sen@ventures.example.com", user: null, invitedBy: isha._id, status: "pending", invitedAt: daysFromNow(-2), token: crypto.randomBytes(12).toString("hex") },
        ],
        viewCount: 640,
        approvalStatus: "approved",
    });

    // Sold-Out Event #1 with Waitlist
    events.soldOutRobotics = await makeEvent({
        title: "DeepTech Hardware & Robotics Expo 2027",
        description: "Hands-on humanoid robotics arena, edge-AI silicon teardowns, and autonomous drone flight cage. Currently sold out — join the waitlist for automatic seat release promotion.",
        categories: catIds("robotics", "technology", "science"),
        tags: ["robotics", "sold-out", "waitlist", "bengaluru"],
        mode: "physical",
        venue: venues.bengaluruAtrium,
        organizer: isha,
        daysOffset: 32,
        startTime: "10:00 AM",
        durationHours: 6,
        timezone: "Asia/Kolkata",
        currency: "INR",
        mediaKey: "events/robotics-expo",
        tickets: [
            { name: "Arena Pass", price: 1999, quantity: 5 },
            { name: "Lab VIP", price: 4499, quantity: 3 },
        ],
        allowWaitList: true,
        viewCount: 4120,
        approvalStatus: "approved",
    });

    // Sold-Out Event #2 (EUR, Online, Notified waitlist state)
    events.soldOutKubernetes = await makeEvent({
        title: "Cloud Native Kubernetes Live Lab",
        description: "Interactive multi-cluster service mesh & eBPF observability lab. All seats claimed; notified waitlist members have 24 hours to convert.",
        categories: catIds("technology", "education"),
        tags: ["kubernetes", "eur", "sold-out", "waitlist"],
        mode: "online",
        organizer: isha,
        daysOffset: 16,
        startTime: "03:00 PM",
        durationHours: 4,
        timezone: "Europe/Berlin",
        currency: "EUR",
        mediaKey: "events/kubernetes-lab",
        tickets: [{ name: "Lab Sandbox Seat", price: 65, quantity: 4 }],
        allowWaitList: true,
        viewCount: 2340,
        approvalStatus: "approved",
    });

    events.pendingQuantum = await makeEvent({
        title: "Quantum Cryptography Deep Dive",
        description: "Post-quantum TLS migration workshop awaiting admin review.",
        categories: catIds("science", "quantum"),
        tags: ["quantum", "security", "pending"],
        mode: "online",
        organizer: isha,
        daysOffset: 39,
        startTime: "04:00 PM",
        durationHours: 3,
        timezone: "America/Los_Angeles",
        currency: "USD",
        mediaKey: "events/quantum-crypto",
        tickets: [{ name: "Online Seat", price: 59, quantity: 100 }],
        approvalStatus: "pending",
        viewCount: 85,
    });

    // --- MEERA (Wellness, Arts & Culinary — Free, Paid, Pending, Rejected, Soft-deleted) ---
    events.freeYogaCommunity = await makeEvent({
        title: "Sunday Sunrise Breathwork & Community Yoga",
        description: "Free neighborhood morning flow under the palms at Lodhi Botanical Conservatory. Open to beginners and seasoned practitioners alike.",
        categories: catIds("wellness", "fitness", "community"),
        tags: ["free", "yoga", "new-delhi", "community"],
        mode: "physical",
        venue: venues.delhiConservatory,
        organizer: meera,
        daysOffset: 6,
        startTime: "06:30 AM",
        durationHours: 2,
        timezone: "Asia/Kolkata",
        currency: "INR",
        mediaKey: "events/yoga-sunrise",
        tickets: [{ name: "Free Community Mat", price: 0, quantity: 80 }],
        allowWaitList: true,
        viewCount: 2150,
        approvalStatus: "approved",
    });

    events.culinaryLab = await makeEvent({
        title: "Artisanal Spice, Fermentation & Culinary Lab",
        description: "Chef-led small-group tasting and fermentation lab exploring heirloom Indian spices, wild cultures, and seasonal plating.",
        categories: catIds("food", "culture"),
        tags: ["culinary", "workshop", "new-delhi"],
        mode: "physical",
        venue: venues.delhiConservatory,
        organizer: meera,
        daysOffset: 17,
        startTime: "12:00 PM",
        durationHours: 3.5,
        timezone: "Asia/Kolkata",
        currency: "INR",
        mediaKey: "events/culinary-spice",
        tickets: [
            { name: "Tasting Counter", price: 1850, quantity: 30 },
            { name: "Chef's Table", price: 3400, quantity: 12 },
        ],
        viewCount: 1380,
        approvalStatus: "approved",
    });

    events.nycCeramics = await makeEvent({
        title: "Contemporary Clay, Ceramics & Botanical Studio",
        description: "Tactile afternoon wheel-throwing and stoneware glazing workshop in our sunlit SoHo loft.",
        categories: catIds("art", "design", "ceramics"),
        tags: ["ceramics", "nyc", "art", "workshop"],
        mode: "physical",
        venue: venues.nycLoft,
        organizer: meera,
        daysOffset: 26,
        startTime: "02:00 PM",
        durationHours: 3,
        timezone: "America/New_York",
        currency: "USD",
        mediaKey: "events/ceramics-studio",
        tickets: [{ name: "Wheel & Materials Pass", price: 110, quantity: 24 }],
        viewCount: 980,
        approvalStatus: "approved",
    });

    events.pastSoundBath = await makeEvent({
        title: "Mindful Sound Bath & Oolong Tea Ceremony",
        description: "Restorative Tibetan singing bowl session followed by single-origin oolong service and livestream Q&A.",
        categories: catIds("wellness", "drink"),
        tags: ["sound-bath", "tea", "past", "london"],
        mode: "hybrid",
        venue: venues.londonHall,
        organizer: meera,
        daysOffset: -12,
        startTime: "05:00 PM",
        durationHours: 2.5,
        timezone: "Europe/London",
        currency: "GBP",
        mediaKey: "events/sound-bath-tea",
        galleryKeys: ["reviews/tea-ceremony"],
        tickets: [
            { name: "In-Studio Sanctuary", price: 38, quantity: 40 },
            { name: "Live Audio Stream", price: 14, quantity: 100 },
        ],
        viewCount: 1210,
        approvalStatus: "approved",
    });

    events.pendingPhotowalk = await makeEvent({
        title: "Heritage Architecture & Street Photography Walk",
        description: "Morning photo walk across Lodhi Art District & Humayun's Tomb precincts with street composition critiques.",
        categories: catIds("photography", "art", "travel"),
        tags: ["photography", "new-delhi", "pending"],
        mode: "physical",
        venue: venues.delhiConservatory,
        organizer: meera,
        daysOffset: 29,
        startTime: "07:00 AM",
        durationHours: 3,
        timezone: "Asia/Kolkata",
        currency: "INR",
        mediaKey: "events/heritage-photowalk",
        tickets: [{ name: "Walker Pass", price: 799, quantity: 35 }],
        approvalStatus: "pending",
        viewCount: 140,
    });

    events.pendingNutrition = await makeEvent({
        title: "Holistic Nutrition & Longevity Forum",
        description: "Evidence-based panel with clinical nutritionists and metabolic health researchers.",
        categories: catIds("health", "wellness", "science"),
        tags: ["health", "nutrition", "pending"],
        mode: "online",
        organizer: meera,
        daysOffset: 34,
        startTime: "06:30 PM",
        durationHours: 2.5,
        timezone: "America/New_York",
        currency: "USD",
        mediaKey: "events/nutrition-forum",
        tickets: [{ name: "Digital Pass", price: 29, quantity: 150 }],
        approvalStatus: "pending",
        viewCount: 95,
    });

    events.rejectedCandlelight = await makeEvent({
        title: "Unverified Rooftop Candlelight Pop-Up",
        description: "Evening open-flame pop-up concert.",
        categories: catIds("music", "art"),
        tags: ["rejected", "new-delhi"],
        mode: "physical",
        venue: venues.delhiConservatory,
        organizer: meera,
        daysOffset: 21,
        startTime: "07:30 PM",
        durationHours: 3,
        timezone: "Asia/Kolkata",
        currency: "INR",
        mediaKey: "events/candlelight-popup",
        tickets: [{ name: "General", price: 1200, quantity: 60 }],
        approvalStatus: "rejected",
        rejectionMessage: "Open-flame candlelight arrangements inside the botanical conservatory require a separate fire-marshal clearance certificate.",
        viewCount: 60,
    });

    events.deletedBotanical = await makeEvent({
        title: "Spring Botanical Sculpture Preview (Archived)",
        description: "Past seasonal exhibition retained in soft-deleted state for audit integrity.",
        categories: catIds("art", "outdoor"),
        tags: ["archived", "nyc"],
        mode: "physical",
        venue: venues.nycLoft,
        organizer: meera,
        daysOffset: -75,
        startTime: "03:00 PM",
        durationHours: 4,
        timezone: "America/New_York",
        currency: "USD",
        mediaKey: "events/botanical-sculpture",
        tickets: [{ name: "Gallery Entry", price: 45, quantity: 60 }],
        approvalStatus: "approved",
        isDeleted: true,
        viewCount: 490,
    });

    // --- VIKRAM (Pending Organizer — 2 Pending Events) ---
    events.pendingIndieFilm = await makeEvent({
        title: "Indie Short Film & Cinematography Showcase",
        description: "Curated screening of 6 award-winning independent South Asian short films followed by director Q&A.",
        categories: catIds("film", "art"),
        tags: ["cinema", "indie", "mumbai", "pending"],
        mode: "physical",
        venue: venues.vikramCinema,
        organizer: vikram,
        daysOffset: 36,
        startTime: "06:30 PM",
        durationHours: 3,
        timezone: "Asia/Kolkata",
        currency: "INR",
        mediaKey: "events/indie-film",
        tickets: [{ name: "Screening Pass", price: 499, quantity: 100 }],
        approvalStatus: "pending",
        viewCount: 112,
    });

    events.pendingStorytellers = await makeEvent({
        title: "Storytellers & Screenwriters Open Mic",
        description: "Live table-read and pitching circle for emerging screenwriters.",
        categories: catIds("literature", "film"),
        tags: ["writing", "online", "pending"],
        mode: "online",
        organizer: vikram,
        daysOffset: 42,
        startTime: "08:00 PM",
        durationHours: 2,
        timezone: "Asia/Kolkata",
        currency: "INR",
        mediaKey: "events/storytellers-mic",
        tickets: [{ name: "Participant Pass", price: 249, quantity: 60 }],
        approvalStatus: "pending",
        viewCount: 74,
    });

    // Add 1 event-scoped custom category linked to the Mumbai festival
    const spatialCat = await Category.create({
        name: "Spatial",
        slug: "spatial",
        description: "Spatial audio and 360-degree projection art stage",
        tags: ["spatial-audio", "projection"],
        priority: 45,
        isActive: true,
        scope: "event",
        approvalStatus: "approved",
        ownerOrganizer: aarav._id,
        scopedEvent: events.mumbaiFest._id,
        createdBy: aarav._id,
    });
    await Event.updateOne({ _id: events.mumbaiFest._id }, { $addToSet: { categories: spatialCat._id } });

    return events;
}

async function seedSavedEventsDraftsAndPayouts(personas, events, catBySlug, venues, media) {
    // Saved events on Power Attendee (>= 4) & Global Explorer (>= 3)
    await User.updateOne(
        { _id: personas.users.ananya._id },
        {
            $set: {
                savedEvents: [
                    events.mumbaiFest._id,
                    events.liveTodayAcoustic._id,
                    events.aiSeriesEd2._id,
                    events.freeYogaCommunity._id,
                    events.culinaryLab._id,
                ],
            },
        }
    );
    await User.updateOne(
        { _id: personas.users.liam._id },
        {
            $set: {
                savedEvents: [
                    events.londonPhilharmonic._id,
                    events.aiSeriesEd3._id,
                    events.fixedRateMasterclass._id,
                ],
            },
        }
    );
    await User.updateOne(
        { _id: personas.users.priya._id },
        { $set: { savedEvents: [events.soldOutRobotics._id, events.privateRoundtable._id] } }
    );

    // Organizer Payouts across statuses & schedules
    await OrganizerPayout.insertMany([
        {
            organizer: personas.organizers.aarav._id,
            razorpayAccountId: "acct_showcase_aarav01",
            status: "verified",
            primaryMethod: "bank",
            payoutSchedule: "after_event",
            duringEventAdvancePercent: 50,
            platformFeePercent: 10,
            bank: {
                accountHolder: "Resonance Live Experiences Pvt Ltd",
                accountNumber: "50200048192041",
                ifsc: "HDFC0000142",
                bankName: "HDFC Bank",
            },
        },
        {
            organizer: personas.organizers.isha._id,
            razorpayAccountId: "acct_showcase_isha02",
            status: "verified",
            primaryMethod: "upi",
            payoutSchedule: "during_event",
            duringEventAdvancePercent: 60,
            platformFeePercent: 10,
            upi: {
                vpa: "frontierstack@icici",
                accountHolder: "Frontier Stack Guild LLP",
            },
        },
        {
            organizer: personas.organizers.meera._id,
            razorpayAccountId: "acct_showcase_solstice03",
            status: "pending",
            primaryMethod: "razorpay_linked",
            payoutSchedule: "per_booking",
            duringEventAdvancePercent: 50,
            platformFeePercent: 10,
            bank: {
                accountHolder: "Solstice Atelier & Wellness Co.",
                accountNumber: "91802003481922",
                ifsc: "UTIB0000221",
                bankName: "Axis Bank",
            },
        },
        {
            organizer: personas.organizers.vikram._id,
            razorpayAccountId: "acct_showcase_vikram04",
            status: "pending",
            primaryMethod: "bank",
            payoutSchedule: "after_event",
            bank: {
                accountHolder: "Celluloid Frame Collective",
                accountNumber: "30910022481099",
                ifsc: "ICIC0000311",
                bankName: "ICICI Bank",
            },
        },
        {
            organizer: personas.organizers.sanya._id,
            razorpayAccountId: "acct_showcase_sanya05",
            status: "rejected",
            primaryMethod: "bank",
            payoutSchedule: "after_event",
            bank: {
                accountHolder: "Velvet Terrace Pop-Ups",
                accountNumber: "10040088192011",
                ifsc: "SBIN0000691",
                bankName: "State Bank of India",
            },
        },
    ]);

    // Active EventDrafts for Aarav, Isha, Vikram
    const draftCount = (
        await EventDraft.insertMany([
            {
                organizer: personas.organizers.aarav._id,
                title: "Draft: Monsoon Vinyl & Visual Arts Weekender",
                description: "Two-day curated listening room and generative projection installation at Bandra Bayfront.",
                categories: [catBySlug.get("music")._id, catBySlug.get("art")._id],
                tags: ["draft", "vinyl", "mumbai"],
                eventType: "public",
                date: daysFromNow(62),
                startTime: "06:00 PM",
                durationHours: 5,
                timezone: "Asia/Kolkata",
                currency: "INR",
                location: {
                    mode: "physical",
                    physical: { venueSnapshot: buildVenueSnapshot(venues.mumbaiBayfront) },
                },
                images: {
                    card: { url: media.get("events/electronic-vinyl").url, publicId: media.get("events/electronic-vinyl").publicId },
                    cover: { url: media.get("events/electronic-vinyl").url, publicId: media.get("events/electronic-vinyl").publicId },
                    gallery: [],
                },
                tickets: [
                    { name: "Weekend Pass", price: 2499, quantity: 200, currency: "INR" },
                    { name: "Collector VIP", price: 4999, quantity: 40, currency: "INR" },
                ],
                capacity: 240,
                allowWaitList: true,
                highlights: ["Quadraphonic sound system", "Live projection mapping"],
                schedule: [{ time: "06:00 PM", title: "Doors & Vinyl Marketplace" }],
                policies: { refund: "48h full refund", ageLimit: "18+", entry: "QR pass" },
                lastStep: 3,
            },
            {
                organizer: personas.organizers.isha._id,
                title: "Draft: Edge AI & TinyML Hardware Hackathon",
                description: "24-hour hardware build sprint for embedded inference boards.",
                categories: [catBySlug.get("technology")._id, catBySlug.get("robotics")._id],
                tags: ["draft", "hackathon", "tinyml"],
                eventType: "public",
                date: daysFromNow(58),
                startTime: "09:00 AM",
                durationHours: 10,
                timezone: "Asia/Kolkata",
                currency: "INR",
                location: {
                    mode: "hybrid",
                    physical: { venueSnapshot: buildVenueSnapshot(venues.bengaluruAtrium) },
                    online: { platform: "Frontrow Live Stage", joinUrl: "https://live.frontrow.demo/room/tinyml", accessNotes: "Remote builders welcome" },
                },
                images: {
                    card: { url: media.get("events/robotics-expo").url, publicId: media.get("events/robotics-expo").publicId },
                    cover: { url: media.get("events/robotics-expo").url, publicId: media.get("events/robotics-expo").publicId },
                    gallery: [],
                },
                tickets: [{ name: "Builder Team Seat", price: 499, quantity: 150, currency: "INR" }],
                capacity: 150,
                allowWaitList: true,
                lastStep: 2,
            },
            {
                organizer: personas.organizers.vikram._id,
                title: "Draft: Documentary Filmmakers Editing Clinic",
                description: "Work-in-progress rough-cut feedback clinic for independent documentary editors.",
                categories: [catBySlug.get("film")._id],
                tags: ["draft", "documentary"],
                eventType: "private",
                date: daysFromNow(50),
                startTime: "03:00 PM",
                durationHours: 3,
                timezone: "Asia/Kolkata",
                currency: "INR",
                location: {
                    mode: "physical",
                    physical: { venueSnapshot: buildVenueSnapshot(venues.vikramCinema) },
                },
                tickets: [{ name: "Fellow Pass", price: 0, quantity: 40, currency: "INR" }],
                capacity: 40,
                lastStep: 1,
            },
        ])
    ).length;

    return draftCount;
}

async function seedBookingsPaymentsIntentsAndReviews(personas, events, media) {
    const { ananya, liam, priya } = personas.users;
    const { aarav, isha, meera, vikram, sanya } = personas.organizers;
    const { aditi } = personas.admins;

    let paymentCount = 0;
    let bookingCount = 0;
    let intentCount = 0;

    // 1. Organizer Registration Payments (Razorpay & Stripe, paid/created/failed, refunded)
    const orgRegSpecs = [
        { org: aarav, status: "paid", gateway: "razorpay", method: "netbanking", daysAgo: 180, refundStatus: "none" },
        { org: isha, status: "paid", gateway: "stripe", method: "card", daysAgo: 145, refundStatus: "none" },
        { org: meera, status: "paid", gateway: "razorpay", method: "upi", daysAgo: 95, refundStatus: "none" },
        { org: vikram, status: "paid", gateway: "razorpay", method: "card", daysAgo: 4, refundStatus: "none" },
        { org: personas.organizers.dev, status: "created", gateway: "razorpay", method: "upi", daysAgo: 13, refundStatus: "none" },
        { org: sanya, status: "paid", gateway: "razorpay", method: "card", daysAgo: 28, refundStatus: "processed", refundReason: "Organizer application rejected; registration fee refunded." },
    ];

    for (let i = 0; i < orgRegSpecs.length; i++) {
        const s = orgRegSpecs[i];
        const createdAt = daysFromNow(-s.daysAgo);
        await Payment.create({
            user: s.org._id,
            organizer: s.org._id,
            purpose: "organizer_registration",
            applicationData: {
                businessName: s.org.organizerProfile?.businessInfo?.businessName,
                businessType: s.org.organizerProfile?.businessInfo?.businessType,
                city: s.org.profile?.address?.city,
            },
            razorpayOrderId: s.gateway === "razorpay" ? `order_show_org_${i + 1}` : `cs_test_show_org_${i + 1}`,
            razorpayPaymentId: s.status === "paid" ? `${s.gateway === "stripe" ? "pi" : "pay"}_show_org_${i + 1}` : undefined,
            razorpaySignature: s.status === "paid" ? (s.gateway === "stripe" ? "stripe_checkout" : `sig_show_org_${crypto.randomBytes(8).toString("hex")}`) : undefined,
            amount: 199900,
            currency: "INR",
            originalAmount: 199900,
            originalCurrency: "INR",
            status: s.status,
            paymentMethod: s.method,
            paymentGateway: s.gateway,
            gatewayMode: "test",
            billingDetails: {
                name: `${s.org.profile.firstName} ${s.org.profile.lastName}`,
                email: s.org.email,
                phone: s.org.profile.phone,
                city: s.org.profile?.address?.city || "",
                country: s.org.profile?.address?.country || "India",
                businessName: s.org.organizerProfile?.businessInfo?.businessName || "",
            },
            refundStatus: s.refundStatus,
            refundId: s.refundStatus === "processed" ? `rfnd_show_org_${i + 1}` : undefined,
            refundAmount: s.refundStatus === "processed" ? 199900 : undefined,
            refundReason: s.refundReason,
            createdAt,
            updatedAt: createdAt,
        });
        paymentCount++;
    }

    // Track sold counts to guarantee sold <= quantity
    const soldTracker = new Map();
    const recordBooking = async ({
        user,
        event,
        ticketName,
        qty = 1,
        status = "confirmed",
        refundStatus = "not_applicable",
        paymentGateway = "razorpay",
        paymentMethod = "card",
        daysAgo = 5,
        checkedIn = false,
        attendanceMode = null,
        fxApplied = 1,
        billingCurrency = null,
    }) => {
        const ticket = event.tickets.find((t) => t.name === ticketName);
        if (!ticket) throw new Error(`Ticket '${ticketName}' not found on event '${event.title}'`);

        const key = `${event._id}:${ticket.name}`;
        const currentSold = soldTracker.get(key) || 0;
        if (status === "confirmed" && currentSold + qty > ticket.quantity) {
            throw new Error(`Overbooking guard triggered on ${event.title} -> ${ticket.name}`);
        }

        const unitPrice = Number(ticket.price || 0);
        const originalAmount = unitPrice * qty;
        const paidCurrency = billingCurrency || event.currency || "INR";
        const amountPaid = Number((originalAmount * fxApplied).toFixed(2));
        const createdAt = daysFromNow(-daysAgo);
        const resolvedMode =
            attendanceMode ||
            (event.location?.mode === "online" ? "online" : "physical");

        let paymentDoc = null;
        if (amountPaid > 0) {
            const payRefund =
                status === "refunded" ? "processed" : status === "cancelled" ? "pending" : "none";
            paymentDoc = await Payment.create({
                user: user._id,
                event: event._id,
                organizer: event.organizer,
                purpose: "event_booking",
                razorpayOrderId:
                    paymentGateway === "stripe"
                        ? `cs_test_show_bk_${bookingCount + 1}`
                        : `order_show_bk_${bookingCount + 1}`,
                razorpayPaymentId:
                    paymentGateway === "stripe"
                        ? `pi_show_bk_${bookingCount + 1}`
                        : `pay_show_bk_${bookingCount + 1}`,
                razorpaySignature:
                    paymentGateway === "stripe"
                        ? "stripe_checkout"
                        : `sig_show_bk_${crypto.randomBytes(8).toString("hex")}`,
                amount: Math.round(amountPaid * 100),
                currency: paidCurrency,
                originalAmount: Math.round(originalAmount * 100),
                originalCurrency: event.currency || "INR",
                currencyRateMode: event.currencyRateMode || "live",
                exchangeRateApplied: fxApplied,
                status: "paid",
                paymentMethod,
                paymentGateway,
                gatewayMode: "test",
                billingDetails: {
                    name: `${user.profile.firstName} ${user.profile.lastName}`,
                    email: user.email,
                    phone: user.profile.phone || "",
                    address: user.settings?.billing?.address || user.profile?.address?.street || "",
                    city: user.settings?.billing?.city || user.profile?.address?.city || "",
                    state: user.settings?.billing?.state || user.profile?.address?.state || "",
                    zipCode: user.settings?.billing?.zip || user.profile?.address?.zipCode || "",
                    country: user.settings?.billing?.country || user.profile?.address?.country || "",
                    taxId: user.settings?.billing?.taxId || "",
                    businessName: user.settings?.billing?.businessName || "",
                },
                gatewayDetails: {
                    method: paymentMethod,
                    vpa: paymentMethod === "upi" ? `${user.userId}@okaxis` : "",
                    card: paymentMethod === "card" ? { last4: "4821", network: "Visa", type: "credit", issuer: "HDFC" } : undefined,
                    email: user.email,
                    contact: user.profile.phone || "",
                    status: "captured",
                    capturedAt: createdAt,
                },
                refundStatus: payRefund,
                refundId: payRefund === "processed" ? `rfnd_show_bk_${bookingCount + 1}` : undefined,
                refundAmount: payRefund === "processed" ? Math.round(amountPaid * 100) : undefined,
                refundReason: payRefund !== "none" ? "Attendee requested schedule change cancellation" : undefined,
                createdAt,
                updatedAt: createdAt,
            });
            paymentCount++;
        }

        const bookingIdObj = new mongoose.Types.ObjectId();
        const ticketCode = generateTicketCode(bookingIdObj);
        const qrPayload = buildTicketQrPayload({
            _id: bookingIdObj,
            event: event._id,
            organizer: event.organizer,
            user: user._id,
            ticket: { name: ticket.name, quantity: qty },
            attendanceMode: resolvedMode,
            attendee: { first_name: user.profile.firstName, last_name: user.profile.lastName },
            ticketCode,
        }, event);
        const qrToken = encryptTicketPayload(qrPayload);
        const qrCode = status === "confirmed" ? await QRCode.toDataURL(qrToken) : null;

        const booking = await Booking.create({
            _id: bookingIdObj,
            user: user._id,
            event: event._id,
            organizer: event.organizer,
            ticket: { name: ticket.name, price: unitPrice, quantity: qty },
            attendee: {
                first_name: user.profile.firstName,
                last_name: user.profile.lastName,
                email: user.email,
                phone: user.profile.phone || "+919800000000",
                billing_address: user.settings?.billing?.address || user.profile?.address?.street || "100 Main St",
                city: user.settings?.billing?.city || user.profile?.address?.city || "Mumbai",
                state: user.settings?.billing?.state || user.profile?.address?.state || "Maharashtra",
                zip_code: user.settings?.billing?.zip || user.profile?.address?.zipCode || "400001",
            },
            attendanceMode: resolvedMode,
            amountPaid,
            currency: paidCurrency,
            originalAmountPaid: originalAmount,
            originalCurrency: event.currency || "INR",
            currencyRateMode: event.currencyRateMode || "live",
            exchangeRateApplied: fxApplied,
            payment: paymentDoc ? paymentDoc._id : undefined,
            qrCode,
            qrToken,
            ticketCode,
            checkIn: checkedIn
                ? {
                      isCheckedIn: true,
                      checkedInAt: daysFromNow(Math.min(0, -daysAgo + 1)),
                      checkedInBy: event.organizer,
                      gateLabel: "Main Gate A",
                      scanCount: 1,
                      lastScannedAt: daysFromNow(Math.min(0, -daysAgo + 1)),
                  }
                : undefined,
            status,
            refundStatus,
            historicalSnapshot: createHistoricalSnapshot(event),
            createdAt,
            updatedAt: createdAt,
        });
        bookingCount++;

        if (status === "confirmed") {
            soldTracker.set(key, currentSold + qty);
            await Event.updateOne(
                { _id: event._id, "tickets.name": ticket.name },
                { $inc: { "tickets.$.sold": qty, bookingsCount: qty } }
            );
        }

        return booking;
    };

    // --- Power Attendee (Ananya): 6 months of bookings across all states ---
    const ananyaPastVinylBk = await recordBooking({ user: ananya, event: events.pastVinylNight, ticketName: "Listening Booth VIP", qty: 1, status: "confirmed", paymentGateway: "razorpay", paymentMethod: "upi", daysAgo: 25, checkedIn: true });
    const ananyaPastAiBk = await recordBooking({ user: ananya, event: events.aiSeriesEd1, ticketName: "Builder Pass", qty: 2, status: "confirmed", paymentGateway: "razorpay", paymentMethod: "card", daysAgo: 48, checkedIn: true, attendanceMode: "physical" });
    await recordBooking({ user: ananya, event: events.pastRooftop, ticketName: "Sunset Pass", qty: 2, status: "confirmed", paymentGateway: "razorpay", paymentMethod: "upi", daysAgo: 65, checkedIn: true });
    await recordBooking({ user: ananya, event: events.liveTodayAcoustic, ticketName: "Front Row Lounge", qty: 1, status: "confirmed", paymentGateway: "razorpay", paymentMethod: "upi", daysAgo: 3, checkedIn: false });
    await recordBooking({ user: ananya, event: events.mumbaiFest, ticketName: "Fan Pit Pass", qty: 2, status: "confirmed", paymentGateway: "razorpay", paymentMethod: "card", daysAgo: 8, checkedIn: false });
    await recordBooking({ user: ananya, event: events.culinaryLab, ticketName: "Tasting Counter", qty: 1, status: "confirmed", paymentGateway: "razorpay", paymentMethod: "upi", daysAgo: 12, checkedIn: false });
    await recordBooking({ user: ananya, event: events.freeYogaCommunity, ticketName: "Free Community Mat", qty: 1, status: "confirmed", daysAgo: 2, checkedIn: false });
    await recordBooking({ user: ananya, event: events.privateRoundtable, ticketName: "Founder Invite Pass", qty: 1, status: "confirmed", daysAgo: 5, checkedIn: false, attendanceMode: "physical" });
    await recordBooking({ user: ananya, event: events.mumbaiFest, ticketName: "Early Bird GA", qty: 1, status: "cancelled", refundStatus: "pending", paymentGateway: "razorpay", paymentMethod: "card", daysAgo: 19 });
    await recordBooking({ user: ananya, event: events.aiSeriesEd2, ticketName: "In-Person Delegate", qty: 1, status: "refunded", refundStatus: "processed", paymentGateway: "stripe", paymentMethod: "card", daysAgo: 130 });

    // --- Global Explorer (Liam): Multi-currency USD/GBP/EUR via Stripe & Razorpay ---
    const liamPastSoundBk = await recordBooking({ user: liam, event: events.pastSoundBath, ticketName: "In-Studio Sanctuary", qty: 1, status: "confirmed", paymentGateway: "stripe", paymentMethod: "card", daysAgo: 16, checkedIn: true, attendanceMode: "physical" });
    await recordBooking({ user: liam, event: events.londonPhilharmonic, ticketName: "Stalls Premium", qty: 2, status: "confirmed", paymentGateway: "stripe", paymentMethod: "card", daysAgo: 6, checkedIn: false });
    await recordBooking({ user: liam, event: events.aiSeriesEd3, ticketName: "Conference Pass", qty: 1, status: "confirmed", paymentGateway: "stripe", paymentMethod: "card", daysAgo: 10, checkedIn: false, attendanceMode: "physical" });
    await recordBooking({ user: liam, event: events.fixedRateMasterclass, ticketName: "Live Workshop Seat", qty: 1, status: "confirmed", paymentGateway: "stripe", paymentMethod: "card", daysAgo: 4, checkedIn: false, fxApplied: 0.79, billingCurrency: "GBP" });
    await recordBooking({ user: liam, event: events.privateJazzLondon, ticketName: "Invited Patron Pass", qty: 1, status: "confirmed", paymentGateway: "stripe", paymentMethod: "card", daysAgo: 3, checkedIn: false });
    await recordBooking({ user: liam, event: events.liveTodayAcoustic, ticketName: "Standard Seating", qty: 2, status: "confirmed", paymentGateway: "razorpay", paymentMethod: "card", daysAgo: 1, checkedIn: true }); // Already checked-in on live event
    await recordBooking({ user: liam, event: events.nycCeramics, ticketName: "Wheel & Materials Pass", qty: 1, status: "refunded", refundStatus: "processed", paymentGateway: "stripe", paymentMethod: "card", daysAgo: 28 });

    // --- Waitlisted & Invited Attendee (Priya) ---
    await recordBooking({ user: priya, event: events.aiSeriesEd2, ticketName: "Global Livestream", qty: 1, status: "confirmed", paymentGateway: "razorpay", paymentMethod: "upi", daysAgo: 7, checkedIn: false, attendanceMode: "online" });
    await recordBooking({ user: priya, event: events.liveTodayAcoustic, ticketName: "Standard Seating", qty: 1, status: "confirmed", paymentGateway: "razorpay", paymentMethod: "upi", daysAgo: 2, checkedIn: false });
    await recordBooking({ user: priya, event: events.freeYogaCommunity, ticketName: "Free Community Mat", qty: 1, status: "confirmed", daysAgo: 1, checkedIn: false });
    await recordBooking({ user: priya, event: events.privateRoundtable, ticketName: "Founder Invite Pass", qty: 1, status: "confirmed", daysAgo: 4, checkedIn: false, attendanceMode: "online" });

    // --- Fill 100% of Sold-Out Events ---
    await recordBooking({ user: ananya, event: events.soldOutRobotics, ticketName: "Arena Pass", qty: 3, status: "confirmed", paymentGateway: "razorpay", paymentMethod: "card", daysAgo: 9 });
    await recordBooking({ user: liam, event: events.soldOutRobotics, ticketName: "Arena Pass", qty: 2, status: "confirmed", paymentGateway: "stripe", paymentMethod: "card", daysAgo: 8 });
    await recordBooking({ user: aditi, event: events.soldOutRobotics, ticketName: "Lab VIP", qty: 3, status: "confirmed", paymentGateway: "razorpay", paymentMethod: "upi", daysAgo: 7 });

    await recordBooking({ user: liam, event: events.soldOutKubernetes, ticketName: "Lab Sandbox Seat", qty: 2, status: "confirmed", paymentGateway: "stripe", paymentMethod: "card", daysAgo: 11 });
    await recordBooking({ user: ananya, event: events.soldOutKubernetes, ticketName: "Lab Sandbox Seat", qty: 2, status: "confirmed", paymentGateway: "razorpay", paymentMethod: "card", daysAgo: 10 });

    // Extra standalone failed/pending event payments for gateway telemetry
    await Payment.create([
        {
            user: liam._id,
            event: events.aiSeriesEd3._id,
            organizer: isha._id,
            purpose: "event_booking",
            razorpayOrderId: "cs_test_show_fail_1",
            amount: 69900,
            currency: "USD",
            originalAmount: 69900,
            originalCurrency: "USD",
            status: "failed",
            paymentMethod: "card",
            paymentGateway: "stripe",
            gatewayMode: "test",
            refundStatus: "none",
            createdAt: daysFromNow(-6),
        },
        {
            user: priya._id,
            event: events.mumbaiFest._id,
            organizer: aarav._id,
            purpose: "event_booking",
            razorpayOrderId: "order_show_pending_2",
            amount: 299900,
            currency: "INR",
            originalAmount: 299900,
            originalCurrency: "INR",
            status: "created",
            paymentMethod: "upi",
            paymentGateway: "razorpay",
            gatewayMode: "test",
            refundStatus: "none",
            createdAt: daysFromNow(-1),
        },
    ]);
    paymentCount += 2;

    // BookingIntents (created, paid, booking_created; Razorpay & Stripe)
    const intents = await BookingIntent.insertMany([
        {
            user: ananya._id,
            event: events.mumbaiFest._id,
            organizer: aarav._id,
            ticket: { name: "Fan Pit Pass", price: 2999, currency: "INR", originalCurrency: "INR", quantity: 2 },
            attendee: { first_name: "Ananya", last_name: "Kapoor", email: ananya.email },
            attendanceMode: "physical",
            razorpayOrderId: "order_show_bk_5",
            paymentGateway: "razorpay",
            gatewayMode: "test",
            paymentMethod: "card",
            status: "booking_created",
            createdAt: daysFromNow(-8),
        },
        {
            user: liam._id,
            event: events.fixedRateMasterclass._id,
            organizer: isha._id,
            ticket: { name: "Live Workshop Seat", price: 79, currency: "USD", originalCurrency: "USD", quantity: 1 },
            attendee: { first_name: "Liam", last_name: "Brooks", email: liam.email },
            originalCurrency: "USD",
            currencyRateMode: "fixed",
            exchangeRateApplied: 0.79,
            attendanceMode: "online",
            razorpayOrderId: "cs_test_show_bk_14",
            paymentGateway: "stripe",
            gatewayMode: "test",
            paymentMethod: "card",
            status: "booking_created",
            createdAt: daysFromNow(-4),
        },
        {
            user: priya._id,
            event: events.mumbaiFest._id,
            organizer: aarav._id,
            ticket: { name: "Fan Pit Pass", price: 2999, currency: "INR", originalCurrency: "INR", quantity: 1 },
            attendee: { first_name: "Priya", last_name: "Nair", email: priya.email },
            attendanceMode: "physical",
            razorpayOrderId: "order_show_pending_2",
            paymentGateway: "razorpay",
            gatewayMode: "test",
            paymentMethod: "upi",
            status: "created",
            createdAt: daysFromNow(-1),
        },
        {
            user: liam._id,
            event: events.londonPhilharmonic._id,
            organizer: aarav._id,
            ticket: { name: "Balcony Seat", price: 45, currency: "GBP", originalCurrency: "GBP", quantity: 2 },
            attendee: { first_name: "Liam", last_name: "Brooks", email: liam.email },
            attendanceMode: "physical",
            razorpayOrderId: "cs_test_show_intent_paid",
            paymentGateway: "stripe",
            gatewayMode: "test",
            paymentMethod: "card",
            status: "paid",
            createdAt: daysFromNow(-2),
        },
    ]);
    intentCount = intents.length;

    // --- Verified Photo Reviews + 1 Moderated (isTakenDown: true) Review ---
    const pastVinyl = await Event.findById(events.pastVinylNight._id);
    pastVinyl.reviews = [
        {
            user: ananya._id,
            booking: ananyaPastVinylBk._id,
            name: "Ananya Kapoor",
            rating: 5,
            comment: "Incredible quadraphonic sound and smooth QR scan at Kamala Mills. The modular vinyl set was unforgettable!",
            images: [
                { url: media.get("reviews/concert-lights").url, publicId: media.get("reviews/concert-lights").publicId, alt: "Stage lights" },
                { url: media.get("reviews/concert-stage").url, publicId: media.get("reviews/concert-stage").publicId, alt: "Vinyl rig" },
            ],
            isTakenDown: false,
        },
        {
            user: null,
            booking: null,
            name: "Siddharth Rao",
            rating: 4,
            comment: "Loved the acoustics and intimate crowd vibe.",
            images: [],
            isTakenDown: false,
        },
        {
            user: null,
            booking: null,
            name: "Anonymous Spam Account",
            rating: 1,
            comment: "Promotional links removed by moderation.",
            images: [],
            isTakenDown: true,
            takenDownBy: aditi._id,
            takenDownAt: daysFromNow(-14),
            takedownReason: "Off-topic commercial spam links posted in review body.",
        },
    ];
    await pastVinyl.save(); // Triggers computeAverageRating (4.5, ignoring isTakenDown:true)

    const pastAi = await Event.findById(events.aiSeriesEd1._id);
    pastAi.reviews = [
        {
            user: ananya._id,
            booking: ananyaPastAiBk._id,
            name: "Ananya Kapoor",
            rating: 5,
            comment: "Best engineering depth of any AI summit in Bengaluru this year. Practical eval demos throughout!",
            images: [
                { url: media.get("reviews/summit-keynote").url, publicId: media.get("reviews/summit-keynote").publicId, alt: "Keynote hall" },
            ],
            isTakenDown: false,
        },
    ];
    await pastAi.save();

    const pastSound = await Event.findById(events.pastSoundBath._id);
    pastSound.reviews = [
        {
            user: liam._id,
            booking: liamPastSoundBk._id,
            name: "Liam Brooks",
            rating: 5,
            comment: "Deeply restorative acoustics and thoughtful tea pairing afterwards.",
            images: [
                { url: media.get("reviews/tea-ceremony").url, publicId: media.get("reviews/tea-ceremony").publicId, alt: "Tea service" },
            ],
            isTakenDown: false,
        },
    ];
    await pastSound.save();

    return { paymentCount, bookingCount, intentCount };
}

async function seedWaitlistsAndScanners(personas, events) {
    const { priya, liam, ananya } = personas.users;
    const { aarav, isha } = personas.organizers;

    // 1. EventWaitlist entries (waiting, notified, converted, left)
    const waitlists = await EventWaitlist.insertMany([
        {
            event: events.soldOutRobotics._id,
            user: priya._id,
            ticketName: "Arena Pass",
            quantity: 1,
            name: "Priya Nair",
            email: priya.email,
            position: 1,
            status: "waiting",
        },
        {
            event: events.soldOutRobotics._id,
            user: liam._id,
            ticketName: "Arena Pass",
            quantity: 1,
            name: "Liam Brooks",
            email: liam.email,
            position: 2,
            status: "waiting",
        },
        {
            event: events.soldOutKubernetes._id,
            user: priya._id,
            ticketName: "Lab Sandbox Seat",
            quantity: 1,
            name: "Priya Nair",
            email: priya.email,
            position: 1,
            status: "notified",
            notifiedAt: daysFromNow(-0.2),
            expiresAt: daysFromNow(1),
        },
        {
            event: events.soldOutRobotics._id,
            user: ananya._id,
            ticketName: "Lab VIP",
            quantity: 1,
            name: "Ananya Kapoor",
            email: ananya.email,
            position: 1,
            status: "converted",
        },
        {
            event: events.freeYogaCommunity._id,
            user: liam._id,
            ticketName: "Free Community Mat",
            quantity: 1,
            name: "Liam Brooks",
            email: liam.email,
            position: 1,
            status: "left",
        },
    ]);

    // 2. ScannerAccess (permanent & temporary gate staff credentials)
    const scannerSpecs = [
        {
            organizer: aarav._id,
            name: "Aarav Main Gate Supervisor",
            gateLabel: "All Venues — Main Gate",
            accessCode: "scan_aarav_main",
            scope: "permanent",
            event: null,
            expiresAt: null,
            scanCount: 14,
            lastUsedAt: daysFromNow(-1),
            notes: "Permanent organizer-wide gate scanner for Resonance Live",
        },
        {
            organizer: aarav._id,
            name: "Winter Sessions Gate A",
            gateLabel: "Gate A — Acoustic Hall",
            accessCode: "scan_live_gatea",
            scope: "temporary",
            event: events.liveTodayAcoustic._id,
            expiresAt: daysFromNow(1),
            scanCount: 1,
            lastUsedAt: new Date(),
            notes: "Temporary scanner active TODAY (Dec 26, 2026) for Frontrow Live Acoustic Showcase",
        },
        {
            organizer: aarav._id,
            name: "Monsoon Fest VIP Gate",
            gateLabel: "VIP Wristband Lane",
            accessCode: "scan_fest_vip",
            scope: "temporary",
            event: events.mumbaiFest._id,
            expiresAt: daysFromNow(15),
            scanCount: 0,
            lastUsedAt: null,
            notes: "Temporary scanner scoped to Echoes of Sound Festival",
        },
        {
            organizer: isha._id,
            name: "Frontier Summit Check-in",
            gateLabel: "Innovation Lobby Desk",
            accessCode: "scan_isha_summit",
            scope: "permanent",
            event: null,
            expiresAt: null,
            scanCount: 8,
            lastUsedAt: daysFromNow(-5),
            notes: "Permanent organizer-wide scanner for Frontier Stack Guild",
        },
    ];

    const scannerCreds = [];
    for (const s of scannerSpecs) {
        const passcode = generateScannerPasscode(10);
        const passcodeHash = await bcrypt.hash(passcode, 10);
        await ScannerAccess.create({
            organizer: s.organizer,
            name: s.name,
            gateLabel: s.gateLabel,
            accessCode: s.accessCode,
            passcodeHash,
            scope: s.scope,
            event: s.event,
            expiresAt: s.expiresAt,
            isActive: true,
            scanCount: s.scanCount,
            lastUsedAt: s.lastUsedAt,
        });
        scannerCreds.push({
            group: "Gate Scanner",
            persona: s.name,
            email: s.accessCode,
            userId: s.scope,
            password: passcode,
            role: "scanner",
            notes: s.notes,
        });
    }

    return { waitlistCount: waitlists.length, scannerCreds };
}

async function seedNotificationsNewsletterAndLogs(personas, events) {
    const { ananya, liam, priya, rohan } = personas.users;
    const { aarav, isha, meera, vikram, dev, sanya } = personas.organizers;
    const { aditi, arjun } = personas.admins;
    const ha = personas.headAdmin;

    // 1. Notifications across enum types
    const notifications = await Notification.insertMany([
        {
            recipient: ananya._id,
            sender: aarav._id,
            type: "booking_confirmed",
            title: "Ticket Confirmed: Frontrow Live Acoustic Showcase",
            message: "Your Front Row Lounge pass for today's acoustic showcase is active in your Ticket Wallet.",
            data: { eventId: events.liveTodayAcoustic._id },
            action: { type: "internal-navigation", destination: "/my-bookings" },
            isRead: false,
            createdAt: daysFromNow(-1),
        },
        {
            recipient: ananya._id,
            sender: aarav._id,
            type: "booking_cancelled",
            title: "Cancellation Received: Echoes of Sound",
            message: "Your Early Bird GA pass cancellation has been logged and refund processing is underway.",
            data: { eventId: events.mumbaiFest._id },
            action: { type: "internal-navigation", destination: "/my-bookings" },
            isRead: true,
            readAt: daysFromNow(-18),
            createdAt: daysFromNow(-19),
        },
        {
            recipient: priya._id,
            sender: isha._id,
            type: "event_invitation",
            title: "Private Invitation: Founders & Frontier AI Roundtable",
            message: "Frontier Stack Guild invited you to an exclusive roundtable in Bengaluru.",
            data: { eventId: events.privateRoundtable._id },
            action: { type: "internal-navigation", destination: `/events/${events.privateRoundtable.slug}` },
            isRead: false,
            createdAt: daysFromNow(-3),
        },
        {
            recipient: priya._id,
            sender: isha._id,
            type: "ticket_status_changed",
            title: "Waitlist Spot Available: Cloud Native Kubernetes Live Lab",
            message: "A Lab Sandbox Seat opened up! Claim your ticket within 24 hours before the hold expires.",
            data: { eventId: events.soldOutKubernetes._id },
            action: { type: "internal-navigation", destination: `/events/${events.soldOutKubernetes.slug}` },
            isRead: false,
            createdAt: daysFromNow(-0.2),
        },
        {
            recipient: aarav._id,
            sender: ananya._id,
            type: "event_review",
            title: "New 5★ Verified Review on Midnight Vinyl & Electronic Resonance",
            message: "Ananya Kapoor posted a verified review with 2 event photos.",
            data: { eventId: events.pastVinylNight._id },
            action: { type: "internal-navigation", destination: `/events/${events.pastVinylNight.slug}` },
            isRead: false,
            createdAt: daysFromNow(-15),
        },
        {
            recipient: aarav._id,
            sender: aditi._id,
            type: "event_approved",
            title: "Event Approved: Echoes of Sound",
            message: "Your festival listing is now live on Frontrow public discovery.",
            data: { eventId: events.mumbaiFest._id },
            action: { type: "internal-navigation", destination: "/dashboard" },
            isRead: true,
            readAt: daysFromNow(-10),
            createdAt: daysFromNow(-11),
        },
        {
            recipient: meera._id,
            sender: aditi._id,
            type: "event_rejected",
            title: "Event Moderation Update: Unverified Rooftop Candlelight Pop-Up",
            message: "Open-flame arrangements inside the conservatory require fire-marshal clearance.",
            data: { eventId: events.rejectedCandlelight._id },
            action: { type: "internal-navigation", destination: "/dashboard" },
            isRead: false,
            createdAt: daysFromNow(-4),
        },
        {
            recipient: meera._id,
            sender: aditi._id,
            type: "category_reviewed",
            title: "Category Proposal Update: Breathwork",
            message: "Use existing global category 'Wellness' instead of organizer-only 'Breathwork' for global discovery.",
            data: { status: "rejected", category: "Breathwork" },
            action: { type: "none" },
            isRead: false,
            createdAt: daysFromNow(-6),
        },
        {
            recipient: vikram._id,
            sender: ha._id,
            type: "organizer_applied",
            title: "Organizer Application Received",
            message: "Celluloid Frame Collective is in the admin verification queue (7 days remaining in review window).",
            data: { status: "pending" },
            action: { type: "internal-navigation", destination: "/dashboard" },
            isRead: true,
            readAt: daysFromNow(-3),
            createdAt: daysFromNow(-3),
        },
        {
            recipient: dev._id,
            sender: null,
            type: "organizer_profile_incomplete",
            title: "Action Required: Organizer Onboarding Past 10-Day Deadline",
            message: "Your organizer application profile is incomplete past the 10-day deadline. Complete verification to unlock dashboard actions.",
            data: { overdue: true },
            action: { type: "internal-navigation", destination: "/organizer-application" },
            isRead: false,
            createdAt: daysFromNow(-3),
        },
        {
            recipient: sanya._id,
            sender: aditi._id,
            type: "organizer_rejected",
            title: "Organizer Application Rejected",
            message: "Venue fire-safety certificate and municipal sound clearance expired; resubmit updated compliance documents.",
            data: { status: "rejected" },
            action: { type: "none" },
            isRead: false,
            createdAt: daysFromNow(-12),
        },
        {
            recipient: aditi._id,
            sender: meera._id,
            type: "category_proposed",
            title: "New Category Proposal: Ceramics",
            message: "Solstice Atelier proposed 'Ceramics' for global promotion.",
            data: { category: "Ceramics" },
            action: { type: "internal-navigation", destination: "/admin/categories" },
            isRead: false,
            createdAt: daysFromNow(-2),
        },
        {
            recipient: arjun._id,
            sender: rohan._id,
            type: "system",
            title: "Suspension Appeal Submitted: rohan_verma",
            message: "Account rohan.verma@frontrow.demo submitted a recovery appeal awaiting Operations review.",
            data: { userId: rohan._id },
            action: { type: "internal-navigation", destination: "/admin/users" },
            isRead: false,
            createdAt: daysFromNow(-2),
        },
        {
            recipient: ha._id,
            sender: null,
            type: "announcement",
            title: "Frontrow Showcase Environment Synced",
            message: "All 19 collections seeded with Dec 2026 showcase events, Cloudinary assets, and encrypted passes.",
            data: { seeded: true },
            action: { type: "internal-navigation", destination: "/admin" },
            isRead: false,
            createdAt: new Date(),
        },
    ]);

    // 2. Newsletter Subscribers (linked + guest, subscribed + unsubscribed)
    const subscribers = await NewsletterSubscriber.insertMany([
        {
            email: ananya.email,
            user: ananya._id,
            status: "subscribed",
            source: "account_settings",
            preferences: { eventAnnouncements: true, earlyBirdOffers: true, weeklyDigest: true },
            subscribedAt: daysFromNow(-120),
        },
        {
            email: liam.email,
            user: liam._id,
            status: "subscribed",
            source: "home_page",
            preferences: { eventAnnouncements: true, earlyBirdOffers: true, weeklyDigest: false },
            subscribedAt: daysFromNow(-45),
        },
        {
            email: priya.email,
            user: priya._id,
            status: "subscribed",
            source: "registration",
            preferences: { eventAnnouncements: true, earlyBirdOffers: false, weeklyDigest: true },
            subscribedAt: daysFromNow(-25),
        },
        {
            email: "culture.insider@example.com",
            user: null,
            status: "subscribed",
            source: "home_page",
            preferences: { eventAnnouncements: true, earlyBirdOffers: true, weeklyDigest: true },
            subscribedAt: daysFromNow(-18),
        },
        {
            email: "former.reader@example.com",
            user: null,
            status: "unsubscribed",
            source: "home_page",
            preferences: { eventAnnouncements: false, earlyBirdOffers: false, weeklyDigest: false },
            subscribedAt: daysFromNow(-90),
            unsubscribedAt: daysFromNow(-10),
        },
    ]);

    // 3. AuditLogs (realistic actions + marked items)
    const auditLogs = await AuditLog.insertMany([
        {
            userId: aditi._id,
            action: "EVENT_APPROVE",
            resource: "Event",
            resourceId: events.mumbaiFest._id,
            description: "Approved Echoes of Sound: Mumbai Monsoon Music Festival",
            status: "approved",
            details: { eventTitle: events.mumbaiFest.title, reviewer: aditi.userId },
            ipAddress: "103.21.124.10",
            userAgent: "Mozilla/5.0 Chrome/131.0",
            statusCode: 200,
            success: true,
            isMarked: true,
            markedBy: ha._id,
            markedAt: daysFromNow(-5),
            createdAt: daysFromNow(-11),
        },
        {
            userId: aditi._id,
            action: "EVENT_REJECT",
            resource: "Event",
            resourceId: events.rejectedCandlelight._id,
            description: "Rejected Unverified Rooftop Candlelight Pop-Up due to missing fire clearance",
            status: "rejected",
            details: { eventTitle: events.rejectedCandlelight.title },
            ipAddress: "103.21.124.10",
            userAgent: "Mozilla/5.0 Chrome/131.0",
            statusCode: 200,
            success: true,
            createdAt: daysFromNow(-4),
        },
        {
            userId: arjun._id,
            action: "ADMIN_ACTION",
            resource: "User",
            resourceId: personas.users.kabir._id,
            description: "Rejected suspension recovery appeal for kabir_mehta",
            status: "rejected",
            details: { targetUser: "kabir_mehta" },
            ipAddress: "103.21.124.18",
            userAgent: "Mozilla/5.0 Chrome/131.0",
            statusCode: 200,
            success: true,
            isMarked: true,
            markedBy: arjun._id,
            markedAt: daysFromNow(-9),
            createdAt: daysFromNow(-10),
        },
        {
            userId: ha._id,
            action: "ROLE_CHANGE",
            resource: "Admin",
            resourceId: personas.admins.neha._id,
            description: "Provisioned read-only analyst admin permissions for neha_analyst",
            status: "completed",
            details: { targetAdmin: "neha_analyst", mode: "read-only" },
            ipAddress: "103.21.124.1",
            userAgent: "Mozilla/5.0 Chrome/131.0",
            statusCode: 200,
            success: true,
            createdAt: daysFromNow(-14),
        },
        {
            userId: ananya._id,
            action: "BOOKING_CREATE",
            resource: "Booking",
            resourceId: events.liveTodayAcoustic._id,
            description: "Confirmed Front Row Lounge booking for Frontrow Live Acoustic Showcase",
            status: "confirmed",
            details: { gateway: "razorpay", amount: "2499" },
            ipAddress: "103.21.124.42",
            userAgent: "Mozilla/5.0 Chrome/131.0",
            statusCode: 201,
            success: true,
            createdAt: daysFromNow(-3),
        },
        {
            userId: liam._id,
            action: "PAYMENT_VERIFY",
            resource: "Payment",
            resourceId: events.fixedRateMasterclass._id,
            description: "Verified Stripe Checkout session for Zero-Latency Distributed Systems Masterclass",
            status: "paid",
            details: { gateway: "stripe", currency: "GBP" },
            ipAddress: "82.132.240.12",
            userAgent: "Mozilla/5.0 Safari/605.1.15",
            statusCode: 200,
            success: true,
            createdAt: daysFromNow(-4),
        },
        {
            userId: isha._id,
            action: "EVENT_CREATE",
            resource: "Event",
            resourceId: events.aiSeriesEd3._id,
            description: "Published Edition 3 of Global AI & Autonomous Agents Summit series",
            status: "created",
            details: { seriesId: "series-global-ai-agents-2026" },
            ipAddress: "49.207.211.88",
            userAgent: "Mozilla/5.0 Chrome/131.0",
            statusCode: 201,
            success: true,
            createdAt: daysFromNow(-15),
        },
        {
            userId: personas.admins.neha._id,
            action: "AUTH_LOGIN",
            resource: "User",
            resourceId: personas.admins.neha._id,
            description: "Analyst admin session authenticated",
            status: "authenticated",
            ipAddress: "103.21.124.99",
            userAgent: "Mozilla/5.0 Chrome/131.0",
            statusCode: 200,
            success: true,
            createdAt: daysFromNow(-1),
        },
    ]);

    // 4. ErrorLogs across pending/in_progress/resolved, error/warn/info/fatal, and isMarked
    const errorLogs = await ErrorLog.insertMany([
        {
            message: "Stripe checkout webhook signature mismatch on retry attempt",
            statusCode: 400,
            stack: "ApiError: Invalid Stripe webhook signature\n    at handleStripeWebhook (payment.controller.js:1412:19)",
            route: "/api/payments/stripe/webhook",
            method: "POST",
            controller: "payment.controller",
            service: "stripe.webhook",
            user: { id: liam._id, role: liam.role, email: liam.email },
            request: { body: { gateway: "stripe" }, params: {}, query: {} },
            environment: "production",
            severity: "error",
            status: "pending",
            isMarked: true,
            markedBy: arjun._id,
            markedAt: daysFromNow(-1),
            createdAt: daysFromNow(-2),
        },
        {
            message: "Puppeteer Chromium executable missing; ticket rendered via HTML fallback",
            statusCode: 200,
            stack: "Error: Could not find Chromium\n    at generateTicketPdf (generateTicketPdf.js:78:15)",
            route: "/api/bookings/ticket/download",
            method: "GET",
            controller: "booking.controller",
            service: "pdf.generator",
            user: { id: ananya._id, role: ananya.role, email: ananya.email },
            environment: "production",
            severity: "warn",
            status: "in_progress",
            isMarked: true,
            markedBy: arjun._id,
            markedAt: daysFromNow(-2),
            createdAt: daysFromNow(-4),
        },
        {
            message: "Primary exchange rate provider timed out; fell back to frankfurter.app",
            statusCode: 504,
            stack: "AbortError: Request timed out after 6000ms\n    at refreshExchangeRates (currency.service.js:68:13)",
            route: "/api/currency/rates",
            method: "GET",
            controller: "currency.routes",
            service: "currency.provider",
            environment: "staging",
            severity: "info",
            status: "resolved",
            isResolved: true,
            resolvedBy: aditi._id,
            resolvedAt: daysFromNow(-3),
            isMarked: false,
            createdAt: daysFromNow(-6),
        },
        {
            message: "MongoDB connection pool transient socket reset during bulk analytics aggregation",
            statusCode: 500,
            stack: "MongoNetworkError: connection closed\n    at buildAnalyticsSnapshot (analytics.service.js:94:22)",
            route: "/api/analytics/snapshot",
            method: "GET",
            controller: "analytics.controller",
            service: "analytics.snapshot",
            user: { id: isha._id, role: isha.role, email: isha.email },
            environment: "production",
            severity: "fatal",
            status: "resolved",
            isResolved: true,
            resolvedBy: ha._id,
            resolvedAt: daysFromNow(-7),
            isMarked: true,
            markedBy: ha._id,
            markedAt: daysFromNow(-7),
            createdAt: daysFromNow(-8),
        },
        {
            message: "Geocoding quota warning on venue lookup; cached coordinates used",
            statusCode: 429,
            stack: "Error: OVER_QUERY_LIMIT\n    at geocodeVenueAddress (geocoding.service.js:104:11)",
            route: "/api/venues",
            method: "POST",
            controller: "venue.controller",
            service: "geocoding.google",
            user: { id: meera._id, role: meera.role, email: meera.email },
            environment: "development",
            severity: "warn",
            status: "pending",
            isMarked: false,
            createdAt: daysFromNow(-1),
        },
    ]);

    return {
        notifications: notifications.length,
        subscribers: subscribers.length,
        auditLogs: auditLogs.length,
        errorLogs: errorLogs.length,
    };
}

async function seedAnalyticsSnapshots(personas) {
    const timeFrames = ["7d", "30d", "90d", "1y"];
    const targets = [
        personas.users.ananya,
        personas.users.liam,
        personas.users.priya,
        personas.organizers.aarav,
        personas.organizers.isha,
        personas.organizers.meera,
        personas.admins.aditi,
        personas.headAdmin,
    ].filter(Boolean);

    let count = 0;
    for (const u of targets) {
        for (const tf of timeFrames) {
            const computed = await buildAnalyticsSnapshot({
                user: u,
                role: u.role,
                timeFrame: tf,
                eventId: null,
            });
            await AnalyticsSnapshot.findOneAndUpdate(
                { owner: u._id, role: u.role, timeFrame: tf, eventId: null },
                { $set: { ...computed, lastCalculatedAt: new Date() } },
                { upsert: true, new: true }
            );
            count++;
        }
    }
    return count;
}

async function syncReadmeDemoAccounts(credentials) {
    if (SKIP_README) {
        console.log("[README] --no-readme specified; skipping README.md demo accounts sync.");
        return;
    }

    const raw = await fs.readFile(ROOT_README_PATH, "utf8");
    const startTag = "<!-- DEMO_ACCOUNTS_START -->";
    const endTag = "<!-- DEMO_ACCOUNTS_END -->";
    const startIdx = raw.indexOf(startTag);
    const endIdx = raw.indexOf(endTag);

    if (startIdx === -1 || endIdx === -1 || endIdx < startIdx) {
        throw new Error(`Could not locate ${startTag} ... ${endTag} markers in ${ROOT_README_PATH}`);
    }

    const rows = credentials
        .map((c) => {
            const safeNotes = String(c.notes || "").replace(/\|/g, "\\|");
            return `| ${c.group} — ${c.persona} | \`${c.email}\` (\`${c.userId}\`) | \`${c.password}\` | ${safeNotes} |`;
        })
        .join("\n");

    const block = [
        startTag,
        "### Demo Accounts (Auto-Synced Showcase Credentials)",
        "",
        "> Generated with cryptographically random credentials via `npm run db:seed:showcase --prefix server -- --confirm-reset`. The singleton `headAdmin` account is intentionally excluded.",
        "",
        "| Role / Persona | Email / Access Code (`userId` / `scope`) | Password / Passcode | Showcase Capabilities |",
        "| :--- | :--- | :--- | :--- |",
        rows,
        endTag,
    ].join("\n");

    const updated = raw.slice(0, startIdx) + block + raw.slice(endIdx + endTag.length);
    await fs.writeFile(ROOT_README_PATH, updated, "utf8");
    console.log(`[README] Synced ${credentials.length} demo accounts into ${ROOT_README_PATH}`);
}

async function main() {
    if (!MONGO_URI) {
        console.error("FATAL: MONGO_URI environment variable is required.");
        process.exit(1);
    }
    if (!CONFIRM_RESET) {
        console.error("BLOCKED: Clean-slate showcase seeding requires explicit --confirm-reset CLI flag.");
        console.error("Run: npm run db:seed:showcase --prefix server -- --confirm-reset");
        process.exit(1);
    }

    console.log("==================================================");
    console.log("Frontrow Showcase Database Seeder");
    console.log("==================================================");

    await mongoose.connect(MONGO_URI);
    console.log(`[DB] Connected to database: ${mongoose.connection.name}`);

    const media = await prepareShowcaseMedia();
    const { headAdmin } = await cleanSlateReset();

    const personas = await seedPersonas(media, headAdmin);
    const addrCount = await seedRolePermissionsAndAddresses(personas);
    const { catBySlug, venues } = await seedCategoriesAndVenues(personas);
    const events = await seedEvents(personas, media, catBySlug, venues);
    const draftCount = await seedSavedEventsDraftsAndPayouts(personas, events, catBySlug, venues, media);
    const { paymentCount, bookingCount, intentCount } = await seedBookingsPaymentsIntentsAndReviews(
        personas,
        events,
        media
    );
    const { waitlistCount, scannerCreds } = await seedWaitlistsAndScanners(personas, events);
    const logCounts = await seedNotificationsNewsletterAndLogs(personas, events);
    const snapshotCount = await seedAnalyticsSnapshots(personas);

    const allCredentials = [...personas.credentials, ...scannerCreds];
    await syncReadmeDemoAccounts(allCredentials);

    console.log("\n=== SHOWCASE SEED SUMMARY ===");
    console.log(`Cloudinary assets verified: ${media.totalAssets} (reused: ${media.reusedCount}, fetched: ${media.uploadedFromFetchCount}, fallback: ${media.uploadedFromFallbackCount})`);
    console.log(`Addresses created: ${addrCount}`);
    console.log(`Events created: ${Object.keys(events).length}`);
    console.log(`EventDrafts created: ${draftCount}`);
    console.log(`Payments: ${paymentCount}, Bookings: ${bookingCount}, BookingIntents: ${intentCount}`);
    console.log(`Waitlists: ${waitlistCount}, Gate Scanners: ${scannerCreds.length}`);
    console.log(`Notifications: ${logCounts.notifications}, Subscribers: ${logCounts.subscribers}, AuditLogs: ${logCounts.auditLogs}, ErrorLogs: ${logCounts.errorLogs}`);
    console.log(`AnalyticsSnapshots upserted: ${snapshotCount}`);

    const db = mongoose.connection.db;
    const cols = await db.listCollections().toArray();
    console.log("\n=== FINAL COLLECTION COUNTS ===");
    for (const c of cols.sort((a, b) => a.name.localeCompare(b.name))) {
        const cnt = await db.collection(c.name).countDocuments();
        console.log(`  ${c.name.padEnd(24, " ")}: ${cnt}`);
    }

    await mongoose.disconnect();
    console.log("\nShowcase seeding completed successfully.");
}

main().catch(async (err) => {
    console.error("[Showcase Seeder] FAILED:", err);
    try {
        await mongoose.disconnect();
    } catch {
        // ignore
    }
    process.exit(1);
});
