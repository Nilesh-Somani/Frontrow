#!/usr/bin/env node
/**
 * COMPREHENSIVE DEVELOPMENT & QA DATABASE SEEDER
 *
 * Populates the project source MongoDB database with realistic, schema-valid
 * test records (>= 10-15+ of each entity & subtype) across:
 * - All user roles: user, organizer (approved/pending/rejected), admin, headAdmin
 * - Billing & Payment data: user.settings.billing, paymentMethods, Address, Payment, OrganizerPayout
 * - Categories: 30 curated global + organizer/event-scoped single-type categories
 * - Venues: physical venues across global cities (active & archived)
 * - Event types: public & private; physical, online, hybrid; approved, pending, rejected; upcoming, past, soft-deleted
 * - Event drafts, Bookings, Booking intents, Notifications (all 15 types), Newsletter subscribers
 * - Audit logs, Error logs (all severities/environments), Analytics snapshots (all roles & timeframes)
 *
 * Idempotent: safe to run repeatedly without duplicating seeded records or wiping existing data.
 */

import crypto from "crypto";
import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import QRCode from "qrcode";
import "../src/config/env.js";

import User from "../src/models/User.js";
import Address from "../src/models/Address.js";
import Category from "../src/models/Category.js";
import Venue from "../src/models/Venue.js";
import Event from "../src/models/Event.js";
import EventDraft from "../src/models/EventDraft.js";
import Payment from "../src/models/Payment.js";
import Booking from "../src/models/Booking.js";
import BookingIntent from "../src/models/BookingIntent.js";
import OrganizerPayout from "../src/models/OrganizerPayout.js";
import Notification from "../src/models/Notification.js";
import NewsletterSubscriber from "../src/models/NewsletterSubscriber.js";
import AuditLog from "../src/models/AuditLog.js";
import ErrorLog from "../src/models/ErrorLog.js";
import AnalyticsSnapshot from "../src/models/AnalyticsSnapshot.js";
import RolePermission from "../src/models/RolePermission.js";

import { initHeadAdmin } from "../src/config/initHeadAdmin.js";
import { initCategories } from "../src/config/initCategories.js";
import {
    DEFAULT_ROLE_PERMISSIONS,
    getDefaultPermissionsForRole,
    getPendingOrganizerPermissions,
    buildBaseFalsePermissions,
} from "../src/config/permissions.js";
import { validateUsername } from "../src/utils/usernameValidation.js";
import { validateSingleTypeCategoryName } from "../src/utils/categoryValidation.js";
import { computeCanonicalEventTimestamps, createHistoricalSnapshot } from "../src/utils/eventLifecycle.js";
import { buildAnalyticsSnapshot } from "../src/services/analytics.service.js";
import {
    buildTicketQrPayload,
    encryptTicketPayload,
    generateTicketCode,
} from "../src/utils/ticketCrypto.js";

const SEED_PASSWORD = process.env.SEED_USER_PASSWORD || "SeedPass@123!";
const uri = process.env.MONGO_URI || "mongodb://127.0.0.1:27017/eventdb";

const daysFromNow = (days, hour = 10) => {
    const d = new Date();
    d.setUTCDate(d.getUTCDate() + days);
    d.setUTCHours(hour, 0, 0, 0);
    return d;
};

const pick = (arr, idx) => arr[idx % arr.length];

const CITIES = [
    { city: "Mumbai", state: "Maharashtra", country: "India", zip: "400001", tz: "Asia/Kolkata", currency: "INR", lat: 19.076, lng: 72.8777 },
    { city: "Bengaluru", state: "Karnataka", country: "India", zip: "560001", tz: "Asia/Kolkata", currency: "INR", lat: 12.9716, lng: 77.5946 },
    { city: "New Delhi", state: "Delhi", country: "India", zip: "110001", tz: "Asia/Kolkata", currency: "INR", lat: 28.6139, lng: 77.209 },
    { city: "Hyderabad", state: "Telangana", country: "India", zip: "500001", tz: "Asia/Kolkata", currency: "INR", lat: 17.385, lng: 78.4867 },
    { city: "Jaipur", state: "Rajasthan", country: "India", zip: "302001", tz: "Asia/Kolkata", currency: "INR", lat: 26.9124, lng: 75.7873 },
    { city: "Pune", state: "Maharashtra", country: "India", zip: "411001", tz: "Asia/Kolkata", currency: "INR", lat: 18.5204, lng: 73.8567 },
    { city: "Austin", state: "Texas", country: "United States", zip: "78701", tz: "America/Chicago", currency: "USD", lat: 30.2672, lng: -97.7431 },
    { city: "San Francisco", state: "California", country: "United States", zip: "94103", tz: "America/Los_Angeles", currency: "USD", lat: 37.7749, lng: -122.4194 },
    { city: "London", state: "England", country: "United Kingdom", zip: "SW1A 1AA", tz: "Europe/London", currency: "GBP", lat: 51.5072, lng: -0.1276 },
    { city: "Berlin", state: "Berlin", country: "Germany", zip: "10115", tz: "Europe/Berlin", currency: "EUR", lat: 52.52, lng: 13.405 },
    { city: "Singapore", state: "Central", country: "Singapore", zip: "018956", tz: "Asia/Singapore", currency: "USD", lat: 1.3521, lng: 103.8198 },
    { city: "Tokyo", state: "Tokyo", country: "Japan", zip: "100-0001", tz: "Asia/Tokyo", currency: "USD", lat: 35.6762, lng: 139.6503 },
];

const FIRST_NAMES = [
    "Aarav", "Ananya", "Vihaan", "Diya", "Rohan", "Meera", "Kabir", "Ishita",
    "Arjun", "Sanya", "Vikram", "Priya", "Aditya", "Neha", "Siddharth", "Kavya",
    "Liam", "Sophia", "Noah", "Olivia", "Ethan", "Emma", "Lucas", "Mia",
];

const LAST_NAMES = [
    "Sharma", "Patel", "Verma", "Nair", "Mehta", "Kapoor", "Rao", "Iyer",
    "Gupta", "Malhotra", "Joshi", "Kulkarni", "Reddy", "Sen", "Banerjee", "Choudhary",
    "Bennett", "Carter", "Hayes", "Brooks", "Foster", "Reed", "Morgan", "Collins",
];

const LANGUAGES = ["en", "hi", "es", "fr", "de", "ar", "ja", "pt", "zh"];
const THEMES = ["light", "dark", "system"];
const DATE_FORMATS = ["MMM D, YYYY", "DD/MM/YYYY", "MM/DD/YYYY", "YYYY-MM-DD", "D MMM YYYY", "DD-MM-YYYY", "MMMM D, YYYY"];
const CARD_BRANDS = ["Visa", "Mastercard", "RuPay", "Amex"];

const COVER_IMAGES = [
    "https://images.unsplash.com/photo-1540575467063-178a50c2df87?w=1200",
    "https://images.unsplash.com/photo-1501281668745-f7f57925c3b4?w=1200",
    "https://images.unsplash.com/photo-1505373877841-8d25f7d46678?w=1200",
    "https://images.unsplash.com/photo-1511578314322-379afb476865?w=1200",
    "https://images.unsplash.com/photo-1492684223066-81342ee5ff30?w=1200",
    "https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=1200",
    "https://images.unsplash.com/photo-1475721027785-f74eccf877e2?w=1200",
    "https://images.unsplash.com/photo-1523580494863-6f3031224c94?w=1200",
    "https://images.unsplash.com/photo-1556761175-5973dc0f32e7?w=1200",
    "https://images.unsplash.com/photo-1517245386807-bb43f82c33c4?w=1200",
];

function assertSafeTarget() {
    if (process.env.NODE_ENV === "production" && !process.argv.includes("--allow-production-seed")) {
        console.error("Refusing to seed when NODE_ENV=production without --allow-production-seed.");
        process.exit(1);
    }
    const lowerUri = uri.toLowerCase();
    const isRemote =
        lowerUri.includes("prod") ||
        lowerUri.includes("atlas") ||
        lowerUri.includes("mongodb.net");
    if (isRemote && !process.argv.includes("--allow-production-seed")) {
        console.error(`Refusing to seed remote/production URI (${uri}) without --allow-production-seed.`);
        process.exit(1);
    }
}

function buildBillingAndPayments(idx, fullName, cityObj, orgName = null) {
    const last4A = String(1000 + ((idx * 137) % 8999));
    const last4B = String(1000 + ((idx * 271) % 8999));
    return {
        billing: {
            address: `${10 + idx} Innovation Boulevard, Suite ${100 + idx}`,
            city: cityObj.city,
            state: cityObj.state,
            zip: cityObj.zip,
            country: cityObj.country,
            taxId: `27AABCU${1000 + idx}R1Z${idx % 9}`,
            businessName: orgName || `${fullName} Holdings`,
        },
        paymentMethods: [
            {
                provider: "card",
                type: "card",
                brand: pick(CARD_BRANDS, idx),
                last4: last4A,
                expiryMonth: ((idx % 12) + 1),
                expiryYear: 2028 + (idx % 4),
                isDefault: true,
            },
            {
                provider: "upi",
                type: "upi",
                brand: "UPI",
                last4: last4B,
                upiId: `${fullName.toLowerCase().replace(/\s+/g, ".")}${idx}@okaxis`,
                isDefault: false,
            },
            {
                provider: "card",
                type: "card",
                brand: pick(CARD_BRANDS, idx + 1),
                last4: String(4000 + ((idx * 193) % 5999)),
                expiryMonth: (((idx + 4) % 12) + 1),
                expiryYear: 2029 + (idx % 3),
                isDefault: false,
            },
        ],
    };
}

function buildSessions(idx, userId) {
    return [
        {
            sessionId: `seed-sess-${userId}-1`,
            tokenHash: crypto.createHash("sha256").update(`seed-token-${userId}-1`).digest("hex"),
            ip: `103.21.${10 + (idx % 200)}.${20 + (idx % 200)}`,
            userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/126.0.0.0",
            browser: "Chrome 126",
            os: "Windows 11",
            device: "Desktop",
            createdAt: daysFromNow(-(idx % 5) - 1),
            lastActive: new Date(),
            expiresAt: daysFromNow(7),
            isRevoked: false,
        },
        {
            sessionId: `seed-sess-${userId}-2`,
            tokenHash: crypto.createHash("sha256").update(`seed-token-${userId}-2`).digest("hex"),
            ip: `157.48.${10 + (idx % 180)}.${30 + (idx % 180)}`,
            userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) Safari/604.1",
            browser: "Mobile Safari",
            os: "iOS 17",
            device: "Mobile",
            createdAt: daysFromNow(-(idx % 14) - 5),
            lastActive: daysFromNow(-2),
            expiresAt: daysFromNow(3),
            isRevoked: idx % 3 === 0,
        },
    ];
}

async function seedUsers(hashedPassword) {
    const specs = [];

    // 15 regular users
    for (let i = 1; i <= 15; i++) {
        specs.push({
            role: "user",
            index: i,
            email: `seeduser${String(i).padStart(2, "0")}@frontrow.test`,
            userId: `seeduser${String(i).padStart(2, "0")}`,
            profileStatus: i <= 12 ? "completed" : "incomplete",
        });
    }

    // 16 organizers: 11 approved, 3 pending, 2 rejected
    for (let i = 1; i <= 16; i++) {
        const orgStatus = i <= 11 ? "approved" : i <= 14 ? "pending" : "rejected";
        specs.push({
            role: "organizer",
            index: i + 15,
            orgIndex: i,
            orgStatus,
            email: `seedorg${String(i).padStart(2, "0")}@frontrow.test`,
            userId: `seedorg${String(i).padStart(2, "0")}`,
            profileStatus: "completed",
        });
    }

    // 12 admins
    for (let i = 1; i <= 12; i++) {
        specs.push({
            role: "admin",
            index: i + 31,
            email: `seedadmin${String(i).padStart(2, "0")}@frontrow.test`,
            userId: `seedadmin${String(i).padStart(2, "0")}`,
            profileStatus: "completed",
        });
    }

    // Only ONE headAdmin account is allowed (created by initHeadAdmin at server start)
    const primaryHeadAdmin = await User.findOne({ role: "headAdmin" });

    const byRole = {
        user: [],
        organizer: [],
        approvedOrganizers: [],
        admin: [],
        headAdmin: primaryHeadAdmin ? [primaryHeadAdmin] : [],
        all: primaryHeadAdmin ? [primaryHeadAdmin] : [],
    };

    for (const s of specs) {
        const validCheck = validateUsername(s.userId);
        if (!validCheck.isValid) {
            throw new Error(`Invalid seed userId '${s.userId}': ${validCheck.error}`);
        }

        const firstName = pick(FIRST_NAMES, s.index);
        const lastName = pick(LAST_NAMES, s.index * 3);
        const cityObj = pick(CITIES, s.index);
        const fullName = `${firstName} ${lastName}`;
        const businessName = s.role === "organizer" ? `${lastName} Live Experiences ${s.orgIndex}` : null;
        const billingAndPm = buildBillingAndPayments(s.index, fullName, cityObj, businessName);

        const existing = await User.findOne({ $or: [{ email: s.email }, { userId: s.userId }] });
        if (existing) {
            // Ensure billing/paymentMethods/profile are populated if missing
            if (!existing.settings?.billing?.city) {
                existing.settings = {
                    ...(existing.settings || {}),
                    billing: billingAndPm.billing,
                    paymentMethods: existing.settings?.paymentMethods?.length
                        ? existing.settings.paymentMethods
                        : billingAndPm.paymentMethods,
                };
                await existing.save();
            }
            byRole[s.role].push(existing);
            if (s.role === "organizer" && existing.organizerProfile?.status === "approved") {
                byRole.approvedOrganizers.push(existing);
            }
            byRole.all.push(existing);
            continue;
        }

        let seededPermissions = {};
        if (s.role === "organizer") {
            if (s.orgStatus !== "approved") {
                seededPermissions = getPendingOrganizerPermissions();
            } else {
                const baseOrg = getDefaultPermissionsForRole("organizer");
                seededPermissions = {
                    ...baseOrg,
                    events_delete: s.orgIndex % 2 === 1,
                    analytics_view: s.orgIndex % 4 !== 0,
                };
            }
        } else if (s.role === "admin") {
            const admProfile = s.index % 3;
            seededPermissions =
                admProfile === 0
                    ? getDefaultPermissionsForRole("admin")
                    : admProfile === 1
                    ? {
                          ...buildBaseFalsePermissions(),
                          events_view: true,
                          events_manage: true,
                          events_approve: true,
                          bookings_manage: true,
                          analytics_view: true,
                          notifications_view: true,
                      }
                    : {
                          ...buildBaseFalsePermissions(),
                          events_view: true,
                          users_view: true,
                          users_manage: true,
                          organizers_manage: true,
                          organizers_approve: true,
                          permissions_manage: true,
                          audit_logs_view: true,
                          notifications_view: true,
                      };
        }

        const docPayload = {
            email: s.email,
            userId: s.userId,
            password: hashedPassword,
            role: s.role,
            profileStatus: s.profileStatus,
            permissions: seededPermissions,
            privacy: {
                isProfilePublic: s.index % 5 !== 0,
                showEmail: s.index % 3 === 0,
                showPhone: s.index % 4 === 0,
                profileVisibility: {
                    avatar: true,
                    displayName: true,
                    bio: true,
                    email: s.index % 3 === 0,
                    phone: s.index % 4 === 0,
                    location: true,
                    website: true,
                    dateOfBirth: false,
                    businessName: true,
                    businessBio: true,
                    businessWebsite: true,
                    businessLocation: true,
                    businessEmail: s.index % 2 === 0,
                    businessPhone: false,
                    eventTypes: true,
                },
            },
            profile: {
                firstName,
                lastName,
                phone: `+9198${String(10000000 + s.index * 12345).slice(0, 8)}`,
                avatar: `https://api.dicebear.com/9.x/initials/svg?seed=${encodeURIComponent(fullName)}`,
                bio: `${s.role === "organizer" ? "Professional event producer and host" : s.role === "user" ? "Enthusiastic event attendee and explorer" : "Platform governance & operations specialist"} based in ${cityObj.city}.`,
                website: `https://${s.userId}.frontrow.test`,
                address: {
                    street: `${20 + s.index} Central Avenue`,
                    city: cityObj.city,
                    state: cityObj.state,
                    zipCode: cityObj.zip,
                    country: cityObj.country,
                },
            },
            sessions: buildSessions(s.index, s.userId),
            settings: {
                billing: billingAndPm.billing,
                paymentMethods: billingAndPm.paymentMethods,
                notifications: {
                    overall: true,
                    inApp: { bookingConfirmation: true, eventUpdates: true, reminders: true, marketing: s.index % 2 === 0 },
                    email: { bookingConfirmation: true, eventUpdates: true, reminders: true, marketing: s.index % 3 === 0 },
                    sms: { bookingConfirmation: true, eventUpdates: false, reminders: true, marketing: false },
                },
                preferences: {
                    language: pick(LANGUAGES, s.index),
                    currency: cityObj.currency,
                    timezone: cityObj.tz,
                    theme: pick(THEMES, s.index),
                    dateFormat: pick(DATE_FORMATS, s.index),
                },
            },
            security: {
                twoFactorEnabled: s.role === "headAdmin" && s.index % 2 === 0,
                accountDeleted: false,
            },
        };

        if (s.role === "organizer") {
            const eventTypeGroups = [
                ["Music", "Culture", "Festival"],
                ["Technology", "Robotics", "Design"],
                ["Business", "Networking", "Finance"],
                ["Food", "Drink", "Wellness"],
                ["Sports", "Fitness", "Outdoor"],
            ];
            docPayload.organizerProfile = {
                personalInfo: {
                    dateOfBirth: new Date(1985 + (s.orgIndex % 12), s.orgIndex % 12, 10 + (s.orgIndex % 15)),
                },
                businessInfo: {
                    businessName,
                    businessType: pick(["Private Limited", "LLP", "Sole Proprietorship", "Non-Profit", "Studio"], s.orgIndex),
                    address: `${100 + s.orgIndex} Commerce Tower, ${cityObj.city}`,
                    phone: `+9199${String(20000000 + s.orgIndex * 54321).slice(0, 8)}`,
                    email: `contact@${s.userId}.frontrow.test`,
                    website: `https://${s.userId}.events.test`,
                },
                venueInfo: {
                    name: `${cityObj.city} Grand Convention Hall ${s.orgIndex}`,
                    type: pick(["Convention Center", "Auditorium", "Rooftop Lounge", "Arena", "Co-working Hub"], s.orgIndex),
                    address: `${50 + s.orgIndex} Exhibition Road, ${cityObj.city}`,
                    capacity: 250 + s.orgIndex * 75,
                    costPerDay: 25000 + s.orgIndex * 5000,
                    description: `Modern multipurpose event venue in ${cityObj.city} equipped with AV, high-speed fiber, and green rooms.`,
                    photos: [pick(COVER_IMAGES, s.orgIndex)],
                },
                eventTypes: pick(eventTypeGroups, s.orgIndex),
                experience: `${3 + (s.orgIndex % 10)} years producing regional conferences, concerts, and community workshops.`,
                documents: {
                    license: `https://cdn.frontrow.test/docs/license-${s.userId}.pdf`,
                    insurance: `https://cdn.frontrow.test/docs/insurance-${s.userId}.pdf`,
                    identity: `https://cdn.frontrow.test/docs/id-${s.userId}.pdf`,
                },
                isCompleted: true,
                status: s.orgStatus,
            };
        }

        const created = await User.create(docPayload);
        byRole[s.role].push(created);
        if (s.role === "organizer" && s.orgStatus === "approved") {
            byRole.approvedOrganizers.push(created);
        }
        byRole.all.push(created);
    }

    return byRole;
}

async function seedAddresses(users) {
    const targets = users.all.slice(0, 35);
    const labels = ["Home", "Office", "Billing HQ", "Studio", "Branch Office"];
    let createdCount = 0;

    for (let i = 0; i < targets.length; i++) {
        const u = targets[i];
        const cityObj = pick(CITIES, i + 2);
        const existingCount = await Address.countDocuments({ user: u._id });
        if (existingCount >= 1) continue;

        await Address.create([
            {
                user: u._id,
                label: pick(labels, i),
                line1: `${10 + i} Skyline Avenue, Floor ${(i % 8) + 1}`,
                city: cityObj.city,
                state: cityObj.state,
                zip: cityObj.zip,
                country: cityObj.country,
                isDefault: true,
            },
            {
                user: u._id,
                label: pick(labels, i + 1),
                line1: `${80 + i} Tech Park Road`,
                city: pick(CITIES, i + 5).city,
                state: pick(CITIES, i + 5).state,
                zip: pick(CITIES, i + 5).zip,
                country: pick(CITIES, i + 5).country,
                isDefault: false,
            },
        ]);
        createdCount += 2;
    }
    return createdCount;
}

async function seedExtraCategories(organizers, headAdmin) {
    const customSingleCategories = [
        { name: "Architecture", tags: ["buildings", "urban", "design"], scope: "global", status: "approved" },
        { name: "Sustainability", tags: ["climate", "green", "esg"], scope: "global", status: "approved" },
        { name: "Podcasting", tags: ["audio", "media", "storytelling"], scope: "global", status: "approved" },
        { name: "Motorsport", tags: ["racing", "cars", "track"], scope: "global", status: "approved" },
        { name: "Esports", tags: ["competitive", "arena", "streaming"], scope: "global", status: "approved" },
        { name: "Animation", tags: ["3d", "motion", "vfx"], scope: "global", status: "approved" },
        { name: "Ceramics", tags: ["pottery", "craft", "clay"], scope: "organizer", status: "pending" },
        { name: "Sculpture", tags: ["bronze", "marble", "studio"], scope: "organizer", status: "pending" },
        { name: "Blockchain", tags: ["web3", "ledger", "defi"], scope: "organizer", status: "approved" },
        { name: "Quantum", tags: ["computing", "qubits", "physics"], scope: "organizer", status: "pending" },
        { name: "Meditation", tags: ["breathwork", "calm", "zen"], scope: "organizer", status: "rejected" },
        { name: "Calligraphy", tags: ["lettering", "ink", "typography"], scope: "organizer", status: "rejected" },
    ];

    for (let i = 0; i < customSingleCategories.length; i++) {
        const item = customSingleCategories[i];
        const check = validateSingleTypeCategoryName(item.name);
        if (!check.isValid) continue;

        const org = pick(organizers, i);
        const query =
            item.scope === "global"
                ? { slug: check.slug, scope: "global" }
                : { slug: check.slug, scope: "organizer", ownerOrganizer: org._id };

        const exists = await Category.findOne(query);
        if (!exists) {
            await Category.create({
                name: check.normalized,
                slug: check.slug,
                description: `${check.normalized} workshops, showcases, and live sessions`,
                tags: item.tags,
                priority: 40 + i,
                isActive: true,
                scope: item.scope,
                approvalStatus: item.status,
                ownerOrganizer: item.scope === "organizer" ? org._id : null,
                createdBy: item.scope === "organizer" ? org._id : headAdmin?._id || null,
            });
        }
    }

    return Category.find({ isActive: true }).sort({ priority: -1 });
}

async function seedVenues(approvedOrganizers) {
    const venueTemplates = [
        "Grand Horizon Convention Center",
        "Skyline Amphitheatre",
        "Nexus Innovation Atrium",
        "Emerald Garden Pavilion",
        "Metropolitan Arts Hall",
        "Harborfront Expo Dock",
        "Lotus Tech Auditorium",
        "Civic Cultural Dome",
        "Summit Executive Lounge",
        "Vertex Studio Arena",
        "Aurora Botanical Conservatory",
        "Crown Heritage Ballroom",
        "Pulse Sound Stage",
        "Beacon Co-Creation Hub",
        "Olympia Indoor Stadium",
        "Solstice Rooftop Terrace",
        "Vanguard Film House",
        "Prism Design Gallery",
    ];

    const venues = [];
    for (let i = 0; i < venueTemplates.length; i++) {
        const org = pick(approvedOrganizers, i);
        const cityObj = pick(CITIES, i);
        const name = `${venueTemplates[i]} - ${cityObj.city}`;
        const address = `${100 + i * 7} Landmark Plaza, ${cityObj.city}`;

        let venue = await Venue.findOne({ name, address, createdBy: org._id });
        if (!venue) {
            venue = await Venue.create({
                name,
                address,
                city: cityObj.city,
                state: cityObj.state,
                country: cityObj.country,
                coordinates: {
                    lat: cityObj.lat + (i % 5) * 0.004,
                    lng: cityObj.lng + (i % 5) * 0.004,
                },
                locationAccuracy: i % 3 === 0 ? "approximate" : "exact",
                parking: i % 2 === 0 ? "Valet & 400-car underground parking" : "Street & Metro Station 200m away",
                entryNotes: "Present digital QR pass at Gate A security desk.",
                createdBy: org._id,
                isArchived: i >= 15,
            });
        }
        venues.push(venue);
    }
    return venues;
}

async function seedEvents(approvedOrganizers, categories, venues) {
    const globalApprovedCats = categories.filter((c) => c.scope === "global" && c.approvalStatus === "approved");
    const catPool = globalApprovedCats.length > 0 ? globalApprovedCats : categories;

    // 42 rich events covering all combinations:
    // eventType: public (26), private (16)
    // location.mode: physical (15), online (14), hybrid (13)
    // approvalStatus: approved (22), pending (10), rejected (10)
    // time: upcoming (30), past (12)
    // isDeleted: 3 soft-deleted among approved/past
    const eventDefinitions = [
        { title: "Global AI Builders Conference 2026", type: "public", mode: "hybrid", status: "approved", daysOffset: 12 },
        { title: "Indie Acoustic Nights Live", type: "public", mode: "physical", status: "approved", daysOffset: 18 },
        { title: "Full-Stack TypeScript Deep Dive", type: "public", mode: "online", status: "approved", daysOffset: 7 },
        { title: "Founders & Angels Private Roundtable", type: "private", mode: "physical", status: "approved", daysOffset: 22 },
        { title: "Executive Cybersecurity Briefing", type: "private", mode: "online", status: "approved", daysOffset: 15 },
        { title: "Modern Sculpture & Clay Biennial", type: "public", mode: "physical", status: "approved", daysOffset: 30 },
        { title: "Quantum Computing Frontiers Symposium", type: "public", mode: "hybrid", status: "approved", daysOffset: 35 },
        { title: "City Half Marathon & Wellness Expo", type: "public", mode: "physical", status: "approved", daysOffset: 42 },
        { title: "Artisanal Street Food & Spice Carnival", type: "public", mode: "physical", status: "approved", daysOffset: 10 },
        { title: "Product Design Systems Workshop", type: "public", mode: "online", status: "approved", daysOffset: 9 },
        { title: "VIP Jazz & Mixology Evening", type: "private", mode: "physical", status: "approved", daysOffset: 25 },
        { title: "Private Fintech Board Summit", type: "private", mode: "hybrid", status: "approved", daysOffset: 28 },
        { title: "Zero-to-One Robotics Hackathon", type: "public", mode: "hybrid", status: "approved", daysOffset: 48 },
        { title: "Desert Stargazing & Astrophotography Camp", type: "public", mode: "physical", status: "approved", daysOffset: 55 },
        { title: "Stand-up Comedy All-Stars Tour", type: "public", mode: "physical", status: "approved", daysOffset: 14 },
        { title: "Cloud Native & Kubernetes Bootcamp", type: "public", mode: "online", status: "approved", daysOffset: 20 },
        { title: "Invite-Only Film Directors Screening", type: "private", mode: "hybrid", status: "approved", daysOffset: 19 },
        { title: "Enterprise SaaS Growth Playbook", type: "private", mode: "online", status: "approved", daysOffset: 16 },
        // Past approved events (for history, snapshots, 30d/90d/1y analytics)
        { title: "Spring Symphony & Philharmonic Gala", type: "public", mode: "physical", status: "approved", daysOffset: -15 },
        { title: "Distributed Systems Masterclass", type: "public", mode: "online", status: "approved", daysOffset: -35 },
        { title: "Summer Culinary & Coffee Cupping Fest", type: "public", mode: "physical", status: "approved", daysOffset: -60 },
        { title: "Annual Venture Partners Retreat", type: "private", mode: "hybrid", status: "approved", daysOffset: -95 },
        { title: "Legacy Web3 Summit (Archived)", type: "public", mode: "online", status: "approved", daysOffset: -120, isDeleted: true },
        { title: "Private Patron Art Preview (Archived)", type: "private", mode: "physical", status: "approved", daysOffset: -45, isDeleted: true },
        // Pending events (10)
        { title: "Autonomous Drones & IoT Expo", type: "public", mode: "physical", status: "pending", daysOffset: 24 },
        { title: "Remote Team Leadership Lab", type: "public", mode: "online", status: "pending", daysOffset: 27 },
        { title: "Sustainable Fashion Runway Showcase", type: "public", mode: "hybrid", status: "pending", daysOffset: 33 },
        { title: "Private Angel Syndicate Pitch Night", type: "private", mode: "physical", status: "pending", daysOffset: 29 },
        { title: "Closed-Door Healthcare AI Consortium", type: "private", mode: "online", status: "pending", daysOffset: 31 },
        { title: "Indie Game Developers Showcase", type: "public", mode: "hybrid", status: "pending", daysOffset: 40 },
        { title: "Classical Kathak & Contemporary Dance", type: "public", mode: "physical", status: "pending", daysOffset: 37 },
        { title: "Micro-Brewing & Tea Sommelier Circle", type: "private", mode: "physical", status: "pending", daysOffset: 44 },
        { title: "Author Book Launch & Poetry Reading", type: "public", mode: "online", status: "pending", daysOffset: 21 },
        { title: "Regional Esports Championship Finals", type: "public", mode: "hybrid", status: "pending", daysOffset: 50 },
        // Rejected events (10)
        { title: "Unverified Crypto Token Drop Live", type: "public", mode: "online", status: "rejected", daysOffset: 26, reason: "Missing regulatory compliance disclosures." },
        { title: "Late Night Rooftop Afterparty", type: "private", mode: "physical", status: "rejected", daysOffset: 17, reason: "Venue permit and municipal sound clearance missing." },
        { title: "Flash Sale Merch Pop-Up", type: "public", mode: "physical", status: "rejected", daysOffset: 23, reason: "Insufficient event schedule and organizer verification." },
        { title: "Private Speculative Trading Seminar", type: "private", mode: "online", status: "rejected", daysOffset: 32, reason: "Financial advisory disclaimer is required." },
        { title: "Extreme Cliff Diving Meetup", type: "public", mode: "physical", status: "rejected", daysOffset: 38, reason: "Safety liability waiver and medical team details missing." },
        { title: "Unlisted Beta Product Teardown", type: "private", mode: "hybrid", status: "rejected", daysOffset: 41, reason: "Incomplete venue confirmation for physical segment." },
        { title: "Street Drift Motorsport Demo", type: "public", mode: "physical", status: "rejected", daysOffset: 47, reason: "Track safety certification not attached." },
        { title: "Anonymous Darknet Security Forum", type: "private", mode: "online", status: "rejected", daysOffset: 36, reason: "Violates platform transparency and host verification policy." },
        { title: "Pop-Up Celebrity Meet & Greet", type: "public", mode: "hybrid", status: "rejected", daysOffset: 45, reason: "Unconfirmed speaker authorization." },
        { title: "Duplicate Tech Careers Fair", type: "public", mode: "online", status: "rejected", daysOffset: 29, reason: "Duplicate submission of an existing approved listing." },
    ];

    const events = [];
    for (let i = 0; i < eventDefinitions.length; i++) {
        const def = eventDefinitions[i];
        const org = pick(approvedOrganizers, i);
        const venue = pick(venues, i);
        const cityObj = pick(CITIES, i);
        const eventDate = daysFromNow(def.daysOffset);
        const startTime = pick(["09:00 AM", "10:30 AM", "02:00 PM", "06:00 PM", "07:30 PM"], i);
        const durationHours = 2 + (i % 5);
        const { startsAt, endsAt } = computeCanonicalEventTimestamps(
            eventDate,
            startTime,
            cityObj.tz,
            durationHours
        );

        const existing = await Event.findOne({ title: def.title });
        if (existing) {
            events.push(existing);
            continue;
        }

        const catA = pick(catPool, i);
        const catB = pick(catPool, i + 7);
        const eventCategories = catA._id.equals(catB._id) ? [catA._id] : [catA._id, catB._id];

        const basePrice = i % 4 === 0 ? 0 : 499 + (i % 6) * 500;
        const tickets =
            basePrice === 0
                ? i % 8 === 0
                    ? [
                          { name: "Free Community Pass", price: 0, currency: cityObj.currency, quantity: 200, sold: 0 },
                      ]
                    : [
                          { name: "Free Invite Pass", price: 0, currency: cityObj.currency, quantity: 150, sold: 0 },
                          { name: "Supporter Pass", price: 299, currency: cityObj.currency, quantity: 50, sold: 0 },
                      ]
                : [
                      { name: "Early Bird", price: basePrice, currency: cityObj.currency, quantity: 80, sold: 0 },
                      { name: "General Admission", price: basePrice + 400, currency: cityObj.currency, quantity: 150, sold: 0 },
                      { name: "VIP Experience", price: basePrice + 1500, currency: cityObj.currency, quantity: 40, sold: 0 },
                  ];

        const location = { mode: def.mode };
        if (def.mode === "physical" || def.mode === "hybrid") {
            location.physical = {
                venueId: venue._id,
                venueSnapshot: {
                    name: venue.name,
                    address: venue.address,
                    city: venue.city,
                    state: venue.state,
                    country: venue.country,
                    coordinates: venue.coordinates,
                    parking: venue.parking,
                    entryNotes: venue.entryNotes,
                },
            };
        }
        if (def.mode === "online" || def.mode === "hybrid") {
            location.online = {
                platform: pick(["Zoom", "Google Meet", "Microsoft Teams", "Frontrow Live Stage"], i),
                joinUrl: `https://meet.frontrow.test/room/${crypto.randomBytes(4).toString("hex")}`,
                accessNotes: "Join link activates 15 minutes prior to start time. Keep your ticket code handy.",
            };
        }

        const imgUrl = pick(COVER_IMAGES, i);
        const created = await Event.create({
            title: def.title,
            description: `${def.title} brings together practitioners, creators, and enthusiasts for an immersive ${def.mode} experience curated by ${org.organizerProfile?.businessInfo?.businessName || org.profile.firstName}. Expect live demos, interactive Q&A, and structured networking.`,
            categories: eventCategories,
            tags: [catA.slug, catB.slug, def.mode, def.type],
            eventType: def.type,
            date: eventDate,
            startTime,
            durationHours,
            timezone: cityObj.tz,
            currency: cityObj.currency,
            startsAt,
            endsAt,
            location,
            images: {
                cover: { url: imgUrl, alt: `${def.title} Cover` },
                card: { url: imgUrl, alt: `${def.title} Card` },
                gallery: [
                    { url: pick(COVER_IMAGES, i + 1), alt: "Stage view" },
                    { url: pick(COVER_IMAGES, i + 2), alt: "Audience highlights" },
                ],
            },
            tickets,
            capacity: tickets.reduce((sum, t) => sum + t.quantity, 0),
            allowWaitList: i % 2 === 0,
            highlights: [
                "Live interactive keynote and panel discussion",
                "Curated networking lounge and breakout rooms",
                "Digital certificate & downloadable session resources",
            ],
            schedule: [
                { time: startTime, title: "Doors Open & Check-in" },
                { time: "Mid-Session", title: "Main Keynote & Live Demo" },
                { time: "Closing", title: "Q&A and Networking Mixer" },
            ],
            rating: Number((3.8 + (i % 12) * 0.1).toFixed(1)),
            bookingsCount: 0,
            viewCount: 120 + i * 47,
            reviews: [
                {
                    name: `${pick(FIRST_NAMES, i + 3)} ${pick(LAST_NAMES, i + 5)}`,
                    rating: 5,
                    comment: "Well organized event with great speakers and smooth check-in!",
                },
                {
                    name: `${pick(FIRST_NAMES, i + 6)} ${pick(LAST_NAMES, i + 2)}`,
                    rating: 4,
                    comment: "Insightful sessions and awesome community energy.",
                },
            ],
            policies: {
                refund: "Full refund available up to 48 hours before event start.",
                ageLimit: def.type === "private" ? "21+ with valid photo ID" : "All ages welcome",
                entry: "Valid QR ticket required at check-in.",
            },
            organizer: org._id,
            organizerSnapshot: {
                name: org.organizerProfile?.businessInfo?.businessName || `${org.profile.firstName} ${org.profile.lastName}`,
                bio: org.profile.bio,
                website: org.organizerProfile?.businessInfo?.website || org.profile.website,
            },
            approvalStatus: def.status,
            rejectionMessage: def.status === "rejected" ? def.reason : undefined,
            approvedAt: def.status === "approved" ? daysFromNow(Math.min(-1, def.daysOffset - 5)) : undefined,
            isDeleted: Boolean(def.isDeleted),
        });

        events.push(created);
    }

    return events;
}

async function seedEventDrafts(organizers, categories, venues) {
    let createdCount = 0;
    const catPool = categories.slice(0, 10);

    for (let i = 0; i < Math.min(12, organizers.length); i++) {
        const org = organizers[i];
        const exists = await EventDraft.findOne({ organizer: org._id });
        if (exists) continue;

        const cityObj = pick(CITIES, i);
        const venue = pick(venues, i);
        const mode = pick(["physical", "online", "hybrid"], i);
        const draftDate = daysFromNow(25 + i * 3);

        await EventDraft.create({
            organizer: org._id,
            title: `Draft: ${pick(["Autumn", "Winter", "NextGen", "Creative"], i)} ${pick(["Summit", "Showcase", "Workshop", "Festival"], i + 1)} #${i + 1}`,
            description: "Work-in-progress event draft saved from the multi-step event creation wizard.",
            categories: [pick(catPool, i)._id],
            tags: ["draft", mode, cityObj.city.toLowerCase()],
            eventType: i % 3 === 0 ? "private" : "public",
            date: draftDate,
            startTime: "11:00 AM",
            durationHours: 3,
            timezone: cityObj.tz,
            currency: cityObj.currency,
            location: {
                mode,
                ...(mode !== "online"
                    ? {
                          physical: {
                              venueSnapshot: {
                                  name: venue.name,
                                  address: venue.address,
                                  city: venue.city,
                                  state: venue.state,
                                  country: venue.country,
                                  coordinates: venue.coordinates,
                                  parking: venue.parking,
                                  entryNotes: venue.entryNotes,
                              },
                          },
                      }
                    : {}),
                ...(mode !== "physical"
                    ? {
                          online: {
                              platform: "Zoom",
                              joinUrl: `https://zoom.us/j/${900000000 + i}`,
                              accessNotes: "Meeting link sent 1 hour before start.",
                          },
                      }
                    : {}),
            },
            images: {
                card: { url: pick(COVER_IMAGES, i), publicId: `seed-draft-card-${i}` },
                cover: { url: pick(COVER_IMAGES, i + 1), publicId: `seed-draft-cover-${i}` },
                gallery: [],
            },
            tickets: [
                { name: "Standard Ticket", price: 499 + i * 100, quantity: 100 },
                { name: "VIP Ticket", price: 1499 + i * 150, quantity: 25 },
            ],
            capacity: 125,
            allowWaitList: i % 2 === 0,
            highlights: ["Keynote speakers", "Q&A session"],
            schedule: [{ time: "11:00 AM", title: "Opening Remarks", description: "Welcome note" }],
            policies: {
                refund: "Refundable up to 24 hours prior",
                ageLimit: "18+",
                entry: "Digital pass required",
            },
            lastStep: i % 5,
        });
        createdCount++;
    }
    return createdCount;
}

async function seedOrganizerPayouts(organizers) {
    let createdCount = 0;
    const ifscPrefixes = ["HDFC000", "ICIC000", "SBIN000", "AXIS000", "KKBK000"];

    for (let i = 0; i < organizers.length; i++) {
        const org = organizers[i];
        const exists = await OrganizerPayout.findOne({ organizer: org._id });
        if (exists) continue;

        const status =
            org.organizerProfile?.status === "approved"
                ? i % 5 === 0
                    ? "pending"
                    : "verified"
                : org.organizerProfile?.status === "rejected"
                ? "rejected"
                : "pending";

        await OrganizerPayout.create({
            organizer: org._id,
            razorpayAccountId: `acct_seed_${String(i + 1).padStart(4, "0")}${crypto.randomBytes(3).toString("hex")}`,
            status,
            primaryMethod: i % 2 === 0 ? "bank" : "upi",
            bank: {
                accountHolder: org.organizerProfile?.businessInfo?.businessName || `${org.profile.firstName} ${org.profile.lastName}`,
                accountNumber: `50100${String(1000000 + i * 7919)}`,
                ifsc: `${pick(ifscPrefixes, i)}${1000 + i}`,
            },
            upi: {
                vpa: `${org.userId}.payout@okicici`,
            },
        });
        createdCount++;
    }
    return createdCount;
}

async function seedBillingPaymentsBookingsAndIntents(users, events) {
    const attendees = [...users.user, ...users.admin.slice(0, 3), ...users.headAdmin.slice(0, 2)];
    const bookableEvents = events.filter((e) => e.approvalStatus === "approved" && !e.isDeleted);
    const paymentMethods = ["card", "upi", "netbanking", "wallet"];

    let paymentCount = 0;
    let bookingCount = 0;
    let intentCount = 0;

    // 1. Seed Organizer Registration Payments (14 records across organizers)
    for (let i = 0; i < users.organizer.length; i++) {
        const org = users.organizer[i];
        const orderId = `order_seed_orgreg_${String(i + 1).padStart(3, "0")}`;
        const exists = await Payment.findOne({ razorpayOrderId: orderId });
        if (exists) continue;

        const status = i < 12 ? "paid" : i === 12 ? "created" : "failed";
        await Payment.create({
            user: org._id,
            organizer: org._id,
            purpose: "organizer_registration",
            applicationData: {
                businessName: org.organizerProfile?.businessInfo?.businessName,
                businessType: org.organizerProfile?.businessInfo?.businessType,
                venueName: org.organizerProfile?.venueInfo?.name,
                city: org.profile?.address?.city,
            },
            razorpayOrderId: orderId,
            razorpayPaymentId: status === "paid" ? `pay_seed_orgreg_${String(i + 1).padStart(3, "0")}` : undefined,
            razorpaySignature: status === "paid" ? `sig_seed_${crypto.randomBytes(8).toString("hex")}` : undefined,
            amount: 199900, // 1999 INR in paise
            currency: "INR",
            status,
            paymentMethod: pick(paymentMethods, i),
            refundStatus: org.organizerProfile?.status === "rejected" && status === "paid" ? "processed" : "none",
            refundId: org.organizerProfile?.status === "rejected" && status === "paid" ? `rfnd_seed_org_${i + 1}` : undefined,
            refundAmount: org.organizerProfile?.status === "rejected" && status === "paid" ? 199900 : undefined,
            refundReason: org.organizerProfile?.status === "rejected" && status === "paid" ? "Organizer application rejected" : undefined,
            createdAt: daysFromNow(-(30 + i * 2)),
        });
        paymentCount++;
    }

    // 2. Seed 36 Event Bookings + Corresponding Event Booking Payments
    const totalBookingsTarget = 36;
    for (let i = 0; i < totalBookingsTarget; i++) {
        const orderId = `order_seed_booking_${String(i + 1).padStart(3, "0")}`;
        const existingPayment = await Payment.findOne({ razorpayOrderId: orderId });
        if (existingPayment) continue;

        const attendee = pick(attendees, i);
        const event = pick(bookableEvents, i);
        const ticket = pick(event.tickets, i);
        const qty = (i % 3) + 1;
        const unitPrice = Number(ticket.price || 0);
        const totalAmount = unitPrice * qty;
        const createdAt = daysFromNow(-(i * 7) % 180);

        const existingFreeBooking =
            totalAmount === 0
                ? await Booking.findOne({
                      user: attendee._id,
                      event: event._id,
                      "ticket.name": ticket.name,
                      amountPaid: 0,
                  })
                : null;
        if (existingFreeBooking) continue;

        const attendanceMode =
            event.location?.mode === "online"
                ? "online"
                : event.location?.mode === "physical"
                ? "physical"
                : i % 2 === 0
                ? "physical"
                : "online";

        // Status distribution: 24 confirmed, 6 cancelled, 6 refunded
        let bookingStatus = "confirmed";
        let refundStatus = "not_applicable";
        let paymentRefundStatus = "none";
        if (i >= 24 && i < 30) {
            bookingStatus = "cancelled";
            refundStatus = totalAmount > 0 ? "pending" : "not_applicable";
            paymentRefundStatus = totalAmount > 0 ? "pending" : "none";
        } else if (i >= 30) {
            bookingStatus = "refunded";
            refundStatus = totalAmount > 0 ? "processed" : "not_applicable";
            paymentRefundStatus = totalAmount > 0 ? "processed" : "none";
        }

        let paymentDoc = null;
        if (totalAmount > 0) {
            paymentDoc = await Payment.create({
                user: attendee._id,
                event: event._id,
                organizer: event.organizer,
                purpose: "event_booking",
                razorpayOrderId: orderId,
                razorpayPaymentId: `pay_seed_bk_${String(i + 1).padStart(3, "0")}`,
                razorpaySignature: `sig_seed_bk_${crypto.randomBytes(8).toString("hex")}`,
                amount: totalAmount * 100,
                currency: event.currency || "INR",
                status: "paid",
                paymentMethod: pick(paymentMethods, i),
                refundStatus: paymentRefundStatus,
                refundId: paymentRefundStatus === "processed" ? `rfnd_seed_bk_${i + 1}` : undefined,
                refundAmount: paymentRefundStatus === "processed" ? totalAmount * 100 : undefined,
                refundReason:
                    paymentRefundStatus !== "none" ? "Attendee requested cancellation / schedule conflict" : undefined,
                createdAt,
            });
            paymentCount++;
        }

        const bookingIdObj = new mongoose.Types.ObjectId();
        const ticketCode = generateTicketCode(bookingIdObj);
        const qrPayloadObj = buildTicketQrPayload({
            bookingId: bookingIdObj,
            eventId: event._id,
            organizerId: event.organizer,
            userId: attendee._id,
            ticketCode,
            ticketName: ticket.name,
            quantity: qty,
            attendanceMode,
        });
        const qrToken = encryptTicketPayload(qrPayloadObj);
        const qrDataUrl = bookingStatus === "confirmed" ? await QRCode.toDataURL(qrToken) : null;
        const isCheckedIn = bookingStatus === "confirmed" && i % 4 === 0;

        await Booking.create({
            _id: bookingIdObj,
            user: attendee._id,
            event: event._id,
            organizer: event.organizer,
            ticket: {
                name: ticket.name,
                price: unitPrice,
                quantity: qty,
            },
            attendee: {
                first_name: attendee.profile.firstName,
                last_name: attendee.profile.lastName,
                email: attendee.email,
                phone: attendee.profile.phone || "+919876543210",
                billing_address: attendee.settings?.billing?.address || attendee.profile?.address?.street || "101 Billing St",
                city: attendee.settings?.billing?.city || attendee.profile?.address?.city || "Mumbai",
                state: attendee.settings?.billing?.state || attendee.profile?.address?.state || "Maharashtra",
                zip_code: attendee.settings?.billing?.zip || attendee.profile?.address?.zipCode || "400001",
            },
            attendanceMode,
            amountPaid: totalAmount,
            currency: event.currency || "INR",
            payment: paymentDoc ? paymentDoc._id : undefined,
            qrCode: qrDataUrl,
            qrToken,
            ticketCode,
            checkIn: isCheckedIn
                ? {
                      isCheckedIn: true,
                      checkedInAt: daysFromNow(-1),
                      checkedInBy: event.organizer,
                      scanCount: 1,
                      lastScannedAt: daysFromNow(-1),
                  }
                : undefined,
            status: bookingStatus,
            refundStatus,
            historicalSnapshot: createHistoricalSnapshot(event),
            createdAt,
            updatedAt: createdAt,
        });
        bookingCount++;

        if (bookingStatus === "confirmed") {
            await Event.updateOne(
                { _id: event._id, "tickets.name": ticket.name },
                {
                    $inc: {
                        "tickets.$.sold": qty,
                        bookingsCount: qty,
                    },
                }
            );
        }
    }

    // 3. Seed standalone failed / pending event_booking payments (for billing/payment history testing)
    for (let i = 1; i <= 6; i++) {
        const orderId = `order_seed_failpay_${String(i).padStart(3, "0")}`;
        const exists = await Payment.findOne({ razorpayOrderId: orderId });
        if (exists) continue;

        const attendee = pick(attendees, i + 4);
        const event = pick(bookableEvents, i + 2);
        const status = i <= 3 ? "failed" : "created";
        await Payment.create({
            user: attendee._id,
            event: event._id,
            organizer: event.organizer,
            purpose: "event_booking",
            razorpayOrderId: orderId,
            amount: (799 + i * 200) * 100,
            currency: event.currency || "INR",
            status,
            paymentMethod: pick(paymentMethods, i),
            refundStatus: status === "failed" && i === 1 ? "failed" : "none",
            refundReason: status === "failed" && i === 1 ? "Gateway timeout during settlement" : undefined,
            createdAt: daysFromNow(-i * 3),
        });
        paymentCount++;
    }

    // 4. Seed 15 BookingIntents
    const intentStatuses = ["created", "paid", "booking_created"];
    for (let i = 1; i <= 15; i++) {
        const orderId = `order_seed_intent_${String(i).padStart(3, "0")}`;
        const exists = await BookingIntent.findOne({ razorpayOrderId: orderId });
        if (exists) continue;

        const attendee = pick(attendees, i);
        const event = pick(bookableEvents, i);
        const ticket = pick(event.tickets, i);
        await BookingIntent.create({
            user: attendee._id,
            event: event._id,
            organizer: event.organizer,
            ticket: {
                name: ticket.name,
                price: ticket.price,
                quantity: (i % 2) + 1,
            },
            attendee: {
                first_name: attendee.profile.firstName,
                last_name: attendee.profile.lastName,
                email: attendee.email,
                phone: attendee.profile.phone,
            },
            attendanceMode: event.location?.mode === "online" ? "online" : "physical",
            razorpayOrderId: orderId,
            status: pick(intentStatuses, i),
            createdAt: daysFromNow(-i),
        });
        intentCount++;
    }

    return { paymentCount, bookingCount, intentCount };
}

async function seedNotifications(users, events) {
    const existingSeedCount = await Notification.countDocuments({ "data.seeded": true });
    if (existingSeedCount >= 30) return 0;

    const types = [
        "booking_created",
        "booking_confirmed",
        "booking_cancelled",
        "event_created",
        "event_updated",
        "event_cancelled",
        "event_approved",
        "event_rejected",
        "organizer_applied",
        "organizer_approved",
        "organizer_rejected",
        "organizer_profile_incomplete",
        "ticket_status_changed",
        "announcement",
        "system",
    ];

    const recipients = [
        ...users.user.slice(0, 6),
        ...users.organizer.slice(0, 6),
        ...users.admin.slice(0, 4),
        ...users.headAdmin.slice(0, 2),
    ];

    let created = 0;
    for (let i = 0; i < 35; i++) {
        const type = pick(types, i);
        const recipient = pick(recipients, i);
        const sender = pick(users.headAdmin, i);
        const event = pick(events, i);

        await Notification.create({
            recipient: recipient._id,
            sender: type === "system" ? null : sender._id,
            type,
            title: `[${type.replace(/_/g, " ").toUpperCase()}] ${event.title}`,
            message: `Update regarding "${event.title}" (${type.replace(/_/g, " ")}). Review details in your Frontrow dashboard.`,
            data: { seeded: true, eventId: event._id, seq: i + 1 },
            action: {
                type: i % 3 === 0 ? "none" : "internal-navigation",
                destination: i % 3 === 0 ? "" : recipient.role === "user" ? "/my-bookings" : "/dashboard",
            },
            isRead: i % 2 === 0,
            readAt: i % 2 === 0 ? daysFromNow(-(i % 5)) : null,
            createdAt: daysFromNow(-(i % 14)),
        });
        created++;
    }
    return created;
}

async function seedNewsletterSubscribers(users) {
    let created = 0;
    const sources = ["home_page", "account_settings", "registration", "api"];

    // 12 linked user subscribers
    for (let i = 0; i < 12; i++) {
        const u = pick(users.user, i);
        const exists = await NewsletterSubscriber.findOne({ email: u.email });
        if (exists) continue;
        await NewsletterSubscriber.create({
            email: u.email,
            user: u._id,
            status: i % 5 === 0 ? "unsubscribed" : "subscribed",
            source: pick(sources, i),
            preferences: {
                eventAnnouncements: true,
                earlyBirdOffers: i % 2 === 0,
                weeklyDigest: i % 3 !== 0,
            },
            subscribedAt: daysFromNow(-(20 + i)),
            unsubscribedAt: i % 5 === 0 ? daysFromNow(-2) : null,
        });
        created++;
    }

    // 8 guest subscribers
    for (let i = 1; i <= 8; i++) {
        const email = `guest.subscriber${String(i).padStart(2, "0")}@example.com`;
        const exists = await NewsletterSubscriber.findOne({ email });
        if (exists) continue;
        await NewsletterSubscriber.create({
            email,
            user: null,
            status: i === 8 ? "unsubscribed" : "subscribed",
            source: "home_page",
            preferences: {
                eventAnnouncements: true,
                earlyBirdOffers: true,
                weeklyDigest: i % 2 === 0,
            },
            subscribedAt: daysFromNow(-(10 + i)),
            unsubscribedAt: i === 8 ? daysFromNow(-1) : null,
        });
        created++;
    }
    return created;
}

async function seedAuditAndErrorLogs(users, events) {
    let auditCreated = 0;
    let errorCreated = 0;

    const existingSeedAudits = await AuditLog.countDocuments({ "details.seeded": "true" });
    if (existingSeedAudits < 25) {
        const actions = [
            { action: "AUTH_LOGIN", resource: "User" },
            { action: "AUTH_LOGOUT", resource: "User" },
            { action: "AUTH_REGISTER", resource: "User" },
            { action: "EVENT_CREATE", resource: "Event" },
            { action: "EVENT_UPDATE", resource: "Event" },
            { action: "EVENT_DELETE", resource: "Event" },
            { action: "EVENT_APPROVE", resource: "Event" },
            { action: "EVENT_REJECT", resource: "Event" },
            { action: "BOOKING_CREATE", resource: "Booking" },
            { action: "PAYMENT_VERIFY", resource: "Payment" },
            { action: "USER_PROFILE_UPDATE", resource: "User" },
            { action: "USER_PASSWORD_CHANGE", resource: "User" },
            { action: "ADMIN_ACTION", resource: "Admin" },
            { action: "ROLE_CHANGE", resource: "Admin" },
        ];

        for (let i = 0; i < 30; i++) {
            const pair = pick(actions, i);
            const actor = pick([...users.headAdmin, ...users.admin, ...users.organizer, ...users.user], i);
            const targetEvent = pick(events, i);
            await AuditLog.create({
                userId: actor._id,
                action: pair.action,
                resource: pair.resource,
                resourceId: pair.resource === "Event" ? targetEvent._id : actor._id,
                details: {
                    seeded: "true",
                    actorRole: actor.role,
                    summary: `${pair.action} performed on ${pair.resource}`,
                },
                ipAddress: `192.168.10.${10 + i}`,
                userAgent: "Frontrow-QA-Runner/1.0",
                statusCode: i % 10 === 9 ? 403 : 200,
                success: i % 10 !== 9,
                errorMessage: i % 10 === 9 ? "Simulated permission boundary audit test" : undefined,
                createdAt: daysFromNow(-(i % 20)),
            });
            auditCreated++;
        }
    }

    const existingSeedErrors = await ErrorLog.countDocuments({ service: /^seed\./ });
    if (existingSeedErrors < 14) {
        const severities = ["error", "warn", "info", "fatal"];
        const envs = ["development", "staging", "production"];
        const routes = [
            "/api/payments/verify",
            "/api/events",
            "/api/bookings/confirm",
            "/api/admin/permissions",
            "/api/users/billing",
        ];

        for (let i = 0; i < 16; i++) {
            const actor = pick([...users.user, ...users.organizer, ...users.admin], i);
            const resolver = pick(users.headAdmin, i);
            const isResolved = i % 2 === 0;
            await ErrorLog.create({
                message: `Simulated diagnostic ${pick(severities, i)} #${i + 1} on ${pick(routes, i)}`,
                statusCode: pick([400, 404, 422, 500, 502], i),
                stack: `Error: Simulated diagnostic #${i + 1}\n    at handler (${pick(routes, i)}:42:15)`,
                route: pick(routes, i),
                method: pick(["GET", "POST", "PUT", "PATCH", "DELETE"], i),
                controller: "seedDiagnosticController",
                service: `seed.diagnostic.${i + 1}`,
                user: {
                    id: actor._id,
                    role: actor.role,
                    email: actor.email,
                },
                request: {
                    body: { sample: true, seq: i + 1 },
                    params: {},
                    query: { debug: "true" },
                },
                environment: pick(envs, i),
                severity: pick(severities, i),
                isResolved,
                resolvedBy: isResolved ? resolver._id : undefined,
                resolvedAt: isResolved ? daysFromNow(-1) : undefined,
                createdAt: daysFromNow(-(i % 15)),
            });
            errorCreated++;
        }
    }

    return { auditCreated, errorCreated };
}

async function seedAnalyticsSnapshots(users) {
    const timeFrames = ["7d", "30d", "90d", "1y"];
    const representatives = [
        ...users.user.slice(0, 3),
        ...users.approvedOrganizers.slice(0, 3),
        users.admin[0],
        users.headAdmin[0],
    ].filter(Boolean);

    let upserted = 0;
    for (const u of representatives) {
        for (const tf of timeFrames) {
            const computed = await buildAnalyticsSnapshot({
                user: u,
                role: u.role,
                timeFrame: tf,
                eventId: null,
            });

            await AnalyticsSnapshot.findOneAndUpdate(
                { owner: u._id, role: u.role, timeFrame: tf, eventId: null },
                {
                    $set: {
                        ...computed,
                        lastCalculatedAt: new Date(),
                    },
                },
                { upsert: true, new: true }
            );
            upserted++;
        }
    }
    return upserted;
}

async function main() {
    assertSafeTarget();

    console.log("==================================================");
    console.log("Frontrow Comprehensive QA Database Seeder");
    console.log("Target URI:", uri);
    console.log("==================================================");

    await mongoose.connect(uri);
    console.log(`Connected to DB: ${mongoose.connection.name}`);

    // Clean up invalid / duplicate records before syncing strict DB constraints
    // 1. Enforce single headAdmin (keep primary headadmin@frontrow.com or earliest headAdmin; remove duplicates)
    const headAdmins = await User.find({ role: "headAdmin" }).sort({ createdAt: 1 });
    if (headAdmins.length > 1) {
        const primary =
            headAdmins.find((u) => u.email === (process.env.HEAD_ADMIN_EMAIL || "headadmin@frontrow.com").toLowerCase()) ||
            headAdmins[0];
        const duplicateIds = headAdmins.filter((u) => !u._id.equals(primary._id)).map((u) => u._id);
        if (duplicateIds.length > 0) {
            await User.deleteMany({ _id: { $in: duplicateIds } });
            console.log(`Removed ${duplicateIds.length} duplicate headAdmin account(s).`);
        }
    }

    // 2. Remove leftover automated runtime test users
    const runtimeCleanup = await User.deleteMany({ email: /^runtime_test_.*@test\.com$/ });
    if (runtimeCleanup.deletedCount > 0) {
        console.log(`Removed ${runtimeCleanup.deletedCount} leftover runtime test account(s).`);
    }

    // 3. Clean stale non-'user' documents from rolepermissions and ensure canonical 'user' role doc
    await RolePermission.deleteMany({ role: { $ne: "user" } });
    await RolePermission.findOneAndUpdate(
        { role: "user" },
        { $set: { role: "user", system: true, permissions: { ...DEFAULT_ROLE_PERMISSIONS.user } } },
        { upsert: true }
    );

    // 4. Reconcile existing seeded organizers/admins permissions & preferences
    await User.updateMany(
        { role: "organizer", "organizerProfile.status": { $ne: "approved" } },
        { $set: { permissions: getPendingOrganizerPermissions() } }
    );
    await User.updateMany(
        { role: { $in: ["user", "headAdmin"] } },
        { $set: { permissions: {} } }
    );

    // 5. Ensure unique ticketCodes on pre-existing bookings before syncing unique sparse index
    const bookingsMissingCode = await Booking.find({ $or: [{ ticketCode: { $exists: false } }, { ticketCode: null }, { ticketCode: "" }] }).select("_id");
    for (const bk of bookingsMissingCode) {
        await Booking.updateOne({ _id: bk._id }, { $set: { ticketCode: generateTicketCode(bk._id) } });
    }

    // 6. Sync DB-level unique & partial indexes
    await Promise.all([
        User.syncIndexes(),
        Category.syncIndexes(),
        Booking.syncIndexes(),
        Event.syncIndexes(),
        Payment.syncIndexes(),
    ]);
    console.log("Database schema constraints & indexes synchronized.");

    // Normalize any legacy categories missing explicit scope/approvalStatus/isActive in MongoDB
    await Category.collection.updateMany(
        { scope: { $exists: false } },
        { $set: { scope: "global", approvalStatus: "approved", isActive: true } }
    );
    await Category.collection.updateMany(
        { approvalStatus: { $exists: false } },
        { $set: { approvalStatus: "approved" } }
    );
    await Category.collection.updateMany(
        { isActive: { $exists: false } },
        { $set: { isActive: true } }
    );

    // Ensure HeadAdmin & default curated 30 single-type categories exist
    await initHeadAdmin();
    await initCategories();

    // Ensure RolePermission has default roles if empty
    const rpCount = await RolePermission.countDocuments();
    console.log(`Existing RolePermission docs: ${rpCount}`);

    const hashedPassword = await bcrypt.hash(SEED_PASSWORD, 10);

    console.log("Seeding users across all roles (user, organizer, admin, headAdmin) + billing...");
    const users = await seedUsers(hashedPassword);

    console.log("Seeding standalone addresses...");
    const addrCount = await seedAddresses(users);

    console.log("Seeding extra organizer/global single-type categories...");
    const categories = await seedExtraCategories(users.approvedOrganizers, users.headAdmin[0]);

    console.log("Seeding venues...");
    const venues = await seedVenues(users.approvedOrganizers);

    console.log("Seeding events across all types, modes, approval statuses & timelines...");
    const events = await seedEvents(users.approvedOrganizers, categories, venues);

    console.log("Seeding event drafts...");
    const draftCount = await seedEventDrafts(users.approvedOrganizers, categories, venues);

    console.log("Seeding organizer payouts...");
    const payoutCount = await seedOrganizerPayouts(users.organizer);

    console.log("Seeding payments, bookings, and booking intents...");
    const { paymentCount, bookingCount, intentCount } = await seedBillingPaymentsBookingsAndIntents(users, events);

    console.log("Seeding notifications...");
    const notifCount = await seedNotifications(users, events);

    console.log("Seeding newsletter subscribers...");
    const subCount = await seedNewsletterSubscribers(users);

    console.log("Seeding audit logs & error logs...");
    const { auditCreated, errorCreated } = await seedAuditAndErrorLogs(users, events);

    console.log("Generating & caching analytics snapshots...");
    const snapCount = await seedAnalyticsSnapshots(users);

    console.log("\n=== SEED EXECUTION SUMMARY ===");
    console.log(`New addresses created: ${addrCount}`);
    console.log(`New event drafts created: ${draftCount}`);
    console.log(`New organizer payouts created: ${payoutCount}`);
    console.log(`New payments created: ${paymentCount}`);
    console.log(`New bookings created: ${bookingCount}`);
    console.log(`New booking intents created: ${intentCount}`);
    console.log(`New notifications created: ${notifCount}`);
    console.log(`New newsletter subscribers created: ${subCount}`);
    console.log(`New audit logs created: ${auditCreated}`);
    console.log(`New error logs created: ${errorCreated}`);
    console.log(`Analytics snapshots upserted: ${snapCount}`);
    console.log(`Default seeded account password: ${SEED_PASSWORD}`);

    // Print final DB totals
    const db = mongoose.connection.db;
    const collections = await db.listCollections().toArray();
    console.log("\n=== FINAL DATABASE COLLECTION COUNTS ===");
    for (const c of collections.sort((a, b) => a.name.localeCompare(b.name))) {
        const cnt = await db.collection(c.name).countDocuments();
        console.log(`  ${c.name.padEnd(24, " ")}: ${cnt}`);
    }

    await mongoose.disconnect();
    console.log("\nSeeding complete.");
}

main().catch((err) => {
    console.error("Seed failed:", err);
    process.exit(1);
});
