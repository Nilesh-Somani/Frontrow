import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import crypto from "crypto";
import mongoose from "mongoose";
import QRCode from "qrcode";
import {
    razorpay,
    getRazorpayGateway,
    getAvailableRazorpayModes,
} from "../config/razorpay.js";
import {
    getAvailableStripeModes,
    resolveStripeCredentials,
    createStripeCheckoutSession,
    retrieveStripeCheckoutSession,
} from "../config/stripe.js";
import Payment from "../models/Payment.js";
import BookingIntent from "../models/BookingIntent.js";
import Booking from "../models/Booking.js";
import Event from "../models/Event.js";
import OrganizerPayout from "../models/OrganizerPayout.js";
import { generateTicketPdf } from "../utils/generateTicketPdf.js";
import {
    buildTicketQrPayload,
    encryptTicketPayload,
    generateTicketCode,
} from "../utils/ticketCrypto.js";
import cloudinary from "../config/cloudinary.js";
import User from "../models/User.js";
import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { getOrCreatePlatformSettings } from "../models/PlatformSettings.js";
import { checkAnyUserPermission } from "../middleware/permission.middleware.js";
import { sendNotification } from "../services/notification.service.js";
import { sendBookingConfirmationEmail } from "../services/bookingEmail.service.js";
import { createHistoricalSnapshot } from "../utils/eventLifecycle.js";
import { getPendingOrganizerPermissions } from "../config/permissions.js";
import { convertAmount, getExchangeRates } from "../services/currency.service.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const UPLOADS_DIR = path.resolve(__dirname, "../../uploads");

const ZERO_DECIMAL_CURRENCIES = new Set(["JPY", "KRW", "VND", "CLP", "PYG", "UGX", "RWF"]);

function timingSafeEqualStrings(a, b) {
    if (typeof a !== "string" || typeof b !== "string") return false;
    const bufA = Buffer.from(a, "utf8");
    const bufB = Buffer.from(b, "utf8");
    if (bufA.length === 0 || bufA.length !== bufB.length) return false;
    return crypto.timingSafeEqual(bufA, bufB);
}

function isCloudinaryConfigured() {
    const name = process.env.CLOUDINARY_CLOUD_NAME || process.env.CLOUDINARY_NAME;
    const key = process.env.CLOUDINARY_API_KEY;
    const secret = process.env.CLOUDINARY_API_SECRET;
    return Boolean(
        name &&
            key &&
            secret &&
            !String(name).includes("your_cloudinary") &&
            !String(key).includes("your_cloudinary") &&
            !String(secret).includes("your_cloudinary")
    );
}

function getAllowedFrontendOrigins() {
    const isProd = process.env.NODE_ENV === "production";
    const parseOrigins = (raw = "") =>
        String(raw || "")
            .split(",")
            .map((o) => o.trim().replace(/\/+$/, ""))
            .filter(Boolean);

    return Array.from(
        new Set([
            ...parseOrigins(process.env.FRONTEND_URL),
            ...parseOrigins(process.env.CLIENT_URL),
            ...parseOrigins(process.env.RENDER_EXTERNAL_URL),
            ...(!isProd ? ["http://localhost:5173", "http://127.0.0.1:5173"] : []),
        ])
    );
}

function validateRedirectUrl(candidateUrl, fallbackUrl) {
    if (!candidateUrl || typeof candidateUrl !== "string") {
        return fallbackUrl;
    }
    let parsed;
    try {
        parsed = new URL(candidateUrl.trim());
    } catch {
        throw new ApiError(400, "Invalid redirect URL");
    }
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
        throw new ApiError(400, "Redirect URL must use http or https");
    }
    const allowedOrigins = getAllowedFrontendOrigins();
    const normalizedOrigin = parsed.origin.replace(/\/+$/, "");
    if (allowedOrigins.length > 0 && !allowedOrigins.includes(normalizedOrigin)) {
        throw new ApiError(400, "Redirect URL origin is not allowed");
    }
    return parsed.toString();
}

async function reserveEventTicketsAtomically(eventId, ticketName, quantity) {
    const qty = Math.max(1, Number(quantity || 1));
    const eventDoc = await Event.findById(eventId).select("tickets capacity isDeleted");
    if (!eventDoc || eventDoc.isDeleted) {
        throw new ApiError(404, "Event not found or has been deleted");
    }
    const ticketTier = eventDoc.tickets?.find((t) => t.name === ticketName);
    if (!ticketTier) {
        throw new ApiError(400, `Ticket type "${ticketName}" not found`);
    }
    const maxAllowedSold = Number(ticketTier.quantity || 0) - qty;
    if (maxAllowedSold < 0) {
        const available = Math.max(0, Number(ticketTier.quantity || 0) - Number(ticketTier.sold || 0));
        throw new ApiError(409, `Only ${available} tickets available for "${ticketName}"`);
    }

    const filter = {
        _id: eventId,
        isDeleted: false,
        tickets: {
            $elemMatch: {
                name: ticketName,
                sold: { $lte: maxAllowedSold },
            },
        },
    };
    if (eventDoc.capacity) {
        filter.$or = [
            { bookingsCount: { $lte: eventDoc.capacity - qty } },
            { bookingsCount: { $exists: false } },
            { bookingsCount: null },
        ];
    }

    const updatedEvent = await Event.findOneAndUpdate(
        filter,
        {
            $inc: {
                "tickets.$[t].sold": qty,
                bookingsCount: qty,
            },
        },
        {
            new: true,
            arrayFilters: [{ "t.name": ticketName, "t.sold": { $lte: maxAllowedSold } }],
        }
    );

    if (!updatedEvent) {
        throw new ApiError(409, `Insufficient tickets available for "${ticketName}"`);
    }
    return updatedEvent;
}

function toRazorpaySubunits(amount, currency = "INR") {
    const curr = String(currency || "INR").toUpperCase();
    const factor = ZERO_DECIMAL_CURRENCIES.has(curr) ? 1 : 100;
    return Math.round(Number(amount || 0) * factor);
}

function normalizePhoneForRazorpay(phone = "") {
    const raw = String(phone || "").trim();
    if (!raw) return "";
    const hasPlus = raw.startsWith("+");
    const digits = raw.replace(/\D/g, "");
    if (!digits) return "";
    if (hasPlus) return `+${digits}`;
    return digits.length === 10 ? `+91${digits}` : digits;
}

const saveBufferToLocalUploads = (file) => {
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
    const rawExt = String(file.mimetype?.split("/")?.[1] || path.extname(file.originalname || "").slice(1) || "bin")
        .replace(/[^a-zA-Z0-9]/g, "")
        .toLowerCase();
    const ext = rawExt || "bin";
    const filename = `app-${Date.now()}-${crypto.randomBytes(6).toString("hex")}.${ext}`;
    fs.writeFileSync(path.join(UPLOADS_DIR, filename), file.buffer);
    return `/uploads/${filename}`;
};

const uploadApplicationFile = async (file) => {
    if (!isCloudinaryConfigured()) {
        return saveBufferToLocalUploads(file);
    }
    try {
        return await new Promise((resolve, reject) => {
            cloudinary.uploader
                .upload_stream(
                    { folder: "organizer-applications", resource_type: "auto" },
                    (error, result) => (error ? reject(error) : resolve(result.secure_url))
                )
                .end(file.buffer);
        });
    } catch {
        return saveBufferToLocalUploads(file);
    }
};

const uploadApplicationFiles = async (files) => {
    const entries = await Promise.all(
        Object.entries(files).map(async ([field, fieldFiles]) => [
            field,
            await Promise.all(fieldFiles.map(uploadApplicationFile)),
        ])
    );
    return Object.fromEntries(entries);
};

export const createOrganizerRegistrationOrder = async (req, res, next) => {
    try {
        const isEligibleRole = req.user.role === "user" || req.user.role === "organizer";
        if (!isEligibleRole) {
            throw new ApiError(400, "Only user or pending organizer accounts can apply for organizer registration");
        }
        if (req.user.organizerProfile?.status === "approved") {
            throw new ApiError(409, "Your organizer account is already approved");
        }
        if (req.user.organizerProfile?.isCompleted && req.user.organizerProfile?.status === "pending") {
            throw new ApiError(409, "An organizer application is already pending");
        }

        const requiredFields = [
            "firstName", "lastName", "email", "phone", "dateOfBirth", "businessName",
            "businessType", "businessAddress", "venueName", "venueType", "venueAddress",
            "venueCapacity", "venueCost", "venueDescription", "experience", "eventTypes",
        ];
        const missingField = requiredFields.find((field) => !req.body[field]);
        const files = req.files || {};
        let existingFiles = {};
        if (req.body.existingFiles) {
            try {
                existingFiles = typeof req.body.existingFiles === "string"
                    ? JSON.parse(req.body.existingFiles)
                    : req.body.existingFiles;
            } catch {
                existingFiles = {};
            }
        }

        const hasLicense = Boolean(files.businessLicense?.[0] || existingFiles.businessLicense);
        const hasInsurance = Boolean(files.insuranceDocument?.[0] || existingFiles.insuranceDocument);
        const hasIdentity = Boolean(files.identityDocument?.[0] || existingFiles.identityDocument);
        const hasVenuePhotos = Boolean(files.venuePhotos?.length || existingFiles.venuePhotos?.length);

        if (missingField || !hasLicense || !hasInsurance || !hasIdentity || !hasVenuePhotos) {
            throw new ApiError(400, "Complete the form and attach all required documents");
        }

        const uploadedFiles = await uploadApplicationFiles(files);
        const applicationFiles = {
            businessLicense: uploadedFiles.businessLicense?.length ? uploadedFiles.businessLicense : [existingFiles.businessLicense].filter(Boolean),
            insuranceDocument: uploadedFiles.insuranceDocument?.length ? uploadedFiles.insuranceDocument : [existingFiles.insuranceDocument].filter(Boolean),
            identityDocument: uploadedFiles.identityDocument?.length ? uploadedFiles.identityDocument : [existingFiles.identityDocument].filter(Boolean),
            venuePhotos: [
                ...(Array.isArray(existingFiles.venuePhotos) ? existingFiles.venuePhotos : []),
                ...(uploadedFiles.venuePhotos || []),
            ].slice(0, 6),
        };

        const payoutPreferences = {
            primaryMethod: ["bank", "upi", "razorpay_linked"].includes(req.body.payoutMethod)
                ? req.body.payoutMethod
                : "bank",
            payoutSchedule: ["after_event", "during_event", "per_booking"].includes(req.body.payoutSchedule)
                ? req.body.payoutSchedule
                : "after_event",
            duringEventAdvancePercent: Math.min(90, Math.max(10, Number(req.body.duringEventAdvancePercent) || 50)),
            bank: {
                accountHolder: String(req.body.payoutAccountHolder || "").trim(),
                accountNumber: String(req.body.payoutAccountNumber || "").trim(),
                ifsc: String(req.body.payoutIfsc || "").trim().toUpperCase(),
                bankName: String(req.body.payoutBankName || "").trim(),
            },
            upi: {
                vpa: String(req.body.payoutUpiVpa || "").trim(),
                accountHolder: String(req.body.payoutAccountHolder || "").trim(),
            },
        };

        const applicationData = { ...req.body, applicationFiles, payoutPreferences };
        const amount = Math.round(Number(process.env.ORGANIZER_REGISTRATION_FEE || 499) * 100);
        const settings = await getOrCreatePlatformSettings();
        const configuredMode = settings.razorpayMode === "live" ? "live" : "test";
        const gateway = getRazorpayGateway(configuredMode);
        if (configuredMode === "live" && !gateway.isConfigured) {
            throw new ApiError(
                400,
                "Razorpay Live mode is not configured on this server. Configure live keys or switch to Test mode."
            );
        }
        const receipt = `org_${crypto.randomBytes(8).toString("hex")}`;
        const orderNotes = {
            purpose: "organizer_registration",
            applicantName: `${req.body.firstName} ${req.body.lastName}`.trim().slice(0, 100),
            applicantEmail: String(req.body.email || "").slice(0, 120),
            businessName: String(req.body.businessName || "").slice(0, 100),
            payoutMethod: payoutPreferences.primaryMethod,
            payoutSchedule: payoutPreferences.payoutSchedule,
            gatewayMode: gateway.mode,
            environment: process.env.NODE_ENV || "development",
            userId: String(req.user._id),
        };

        let order;
        let isMockOrder = false;
        try {
            if (!gateway.isConfigured) {
                throw new Error(`Razorpay ${gateway.mode} keys not configured`);
            }
            order = await gateway.instance.orders.create({
                amount,
                currency: "INR",
                receipt,
                notes: orderNotes,
            });
        } catch (rzpErr) {
            if (process.env.NODE_ENV !== "production" && !gateway.isConfigured) {
                isMockOrder = true;
                order = {
                    id: `order_mock_${crypto.randomBytes(8).toString("hex")}`,
                    amount,
                    currency: "INR",
                };
            } else {
                const detail = rzpErr?.error?.description || rzpErr?.message || "Gateway error";
                const safeMsg =
                    process.env.NODE_ENV === "production"
                        ? "Failed to initiate organizer registration payment"
                        : "Failed to initiate organizer registration payment: " + detail;
                throw new ApiError(500, safeMsg);
            }
        }

        const billingDetails = {
            name: `${req.body.firstName} ${req.body.lastName}`.trim(),
            email: String(req.body.email || "").trim().toLowerCase(),
            phone: String(req.body.phone || "").trim(),
            address: String(req.body.businessAddress || "").trim(),
            businessName: String(req.body.businessName || "").trim(),
        };

        await Payment.create({
            user: req.user._id,
            purpose: "organizer_registration",
            applicationData,
            razorpayOrderId: order.id,
            amount,
            currency: "INR",
            originalAmount: amount / 100,
            originalCurrency: "INR",
            gatewayMode: gateway.mode,
            billingDetails,
            notes: orderNotes,
            status: "created",
        });

        return res.status(200).json(
            new ApiResponse(
                200,
                {
                    orderId: order.id,
                    amount,
                    currency: "INR",
                    razorpayKeyId: gateway.keyId,
                    mode: gateway.mode,
                    isMockOrder,
                    notes: orderNotes,
                    prefill: {
                        name: billingDetails.name,
                        email: billingDetails.email,
                        contact: normalizePhoneForRazorpay(billingDetails.phone),
                    },
                },
                "Organizer registration order created"
            )
        );
    } catch (error) {
        next(error);
    }
};

export const verifyOrganizerRegistrationPayment = async (req, res, next) => {
    try {
        const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body;
        const payment = await Payment.findOne({
            razorpayOrderId: razorpay_order_id,
            purpose: "organizer_registration",
            user: req.user._id,
        });
        if (!payment) throw new ApiError(404, "Registration payment not found");

        const isMockOrder = String(razorpay_order_id || "").startsWith("order_mock_");
        if (isMockOrder && process.env.NODE_ENV === "production") {
            throw new ApiError(400, "Mock Razorpay payments are not allowed in production");
        }
        const gateway = getRazorpayGateway(payment.gatewayMode || "test");
        if (!isMockOrder) {
            if (!gateway.keySecret) {
                if (process.env.NODE_ENV === "production") {
                    throw new ApiError(500, "Razorpay credentials are not configured on server");
                }
            } else {
                const expected = crypto
                    .createHmac("sha256", gateway.keySecret)
                    .update(`${razorpay_order_id}|${razorpay_payment_id}`)
                    .digest("hex");
                if (!razorpay_signature || !timingSafeEqualStrings(expected, String(razorpay_signature))) {
                    throw new ApiError(400, "Payment verification failed");
                }
            }
        }

        if (payment.status !== "paid") {
            payment.status = "paid";
            payment.razorpayPaymentId = razorpay_payment_id;
            payment.razorpaySignature = razorpay_signature;
            await payment.save();
        }

        const data = payment.applicationData;
        const files = data.applicationFiles;
        let parsedEventTypes = data.eventTypes;
        if (typeof parsedEventTypes === "string") {
            try {
                parsedEventTypes = JSON.parse(parsedEventTypes);
            } catch {
                parsedEventTypes = [parsedEventTypes];
            }
        }

        const user = await User.findById(req.user._id);
        user.profile = { ...user.profile, firstName: data.firstName, lastName: data.lastName, phone: data.phone };
        user.role = "organizer";
        user.permissions = getPendingOrganizerPermissions();
        user.markModified("permissions");
        user.organizerProfile = {
            personalInfo: { dateOfBirth: data.dateOfBirth },
            businessInfo: { businessName: data.businessName, businessType: data.businessType, address: data.businessAddress, phone: data.businessPhone, email: data.businessEmail, website: data.website },
            venueInfo: { name: data.venueName, type: data.venueType, address: data.venueAddress, capacity: Number(data.venueCapacity), costPerDay: Number(data.venueCost), description: data.venueDescription, photos: files.venuePhotos },
            eventTypes: Array.isArray(parsedEventTypes) ? parsedEventTypes : [parsedEventTypes],
            experience: data.experience,
            documents: { license: files.businessLicense[0], insurance: files.insuranceDocument[0], identity: files.identityDocument[0] },
            payoutPreferences: data.payoutPreferences || undefined,
            isCompleted: true,
            status: "pending",
        };
        user.organizerApplicationDraft = null;
        await user.save();

        if (data.payoutPreferences) {
            await OrganizerPayout.findOneAndUpdate(
                { organizer: user._id },
                {
                    $set: {
                        organizer: user._id,
                        primaryMethod: data.payoutPreferences.primaryMethod || "bank",
                        payoutSchedule: data.payoutPreferences.payoutSchedule || "after_event",
                        duringEventAdvancePercent: data.payoutPreferences.duringEventAdvancePercent || 50,
                        bank: data.payoutPreferences.bank || {},
                        upi: data.payoutPreferences.upi || {},
                    },
                },
                { upsert: true, new: true }
            );
        }

        return res.status(200).json(new ApiResponse(200, user, "Organizer application submitted successfully"));
    } catch (error) {
        next(error);
    }
};

/* =========================================
   PAYMENT GATEWAY CONFIG (Test & Live Modes)
========================================= */
function resolveEffectivePaymentMode(settingsMode, gatewayConfig) {
    const preferred = settingsMode === "live" ? "live" : "test";
    if (gatewayConfig?.modes?.[preferred]?.enabled) {
        return preferred;
    }
    const fallback = preferred === "live" ? "test" : "live";
    if (gatewayConfig?.modes?.[fallback]?.enabled) {
        return fallback;
    }
    return preferred;
}

export const getPaymentConfig = async (req, res, next) => {
    try {
        const [settings, config, stripeConfig] = await Promise.all([
            getOrCreatePlatformSettings(),
            Promise.resolve(getAvailableRazorpayModes()),
            Promise.resolve(getAvailableStripeModes()),
        ]);
        const activeMode = resolveEffectivePaymentMode(settings.razorpayMode, config);
        const stripeMode = settings.stripeMode === "live" ? "live" : "test";
        const paymentPlatform = settings.paymentPlatform || "razorpay";
        const razorpayEnabledByPlatform = paymentPlatform === "razorpay" || paymentPlatform === "both";
        const stripeEnabledByPlatform = paymentPlatform === "stripe" || paymentPlatform === "both";
        const stripeCreds = resolveStripeCredentials(stripeMode);
        const environment = process.env.NODE_ENV || "development";
        const canViewGatewayKeys = Boolean(
            req.user &&
                (req.user.role === "headAdmin" ||
                    (await checkAnyUserPermission(req.user, ["settings_manage", "permissions_manage"])))
        );

        const modes = canViewGatewayKeys
            ? {
                  test: {
                      enabled: Boolean(config.modes?.test?.enabled),
                      ...(config.modes?.test?.keyId ? { keyId: config.modes.test.keyId } : {}),
                  },
                  live: {
                      enabled: Boolean(config.modes?.live?.enabled),
                      ...(config.modes?.live?.keyId ? { keyId: config.modes.live.keyId } : {}),
                  },
              }
            : {
                  test: { enabled: Boolean(config.modes?.test?.enabled) },
                  live: { enabled: Boolean(config.modes?.live?.enabled) },
              };

        const enabledPaymentMethods = {
            card: settings.enabledPaymentMethods?.card ?? true,
            upi: settings.enabledPaymentMethods?.upi ?? true,
            netbanking: settings.enabledPaymentMethods?.netbanking ?? true,
            wallet: settings.enabledPaymentMethods?.wallet ?? true,
            emi: settings.enabledPaymentMethods?.emi ?? false,
            paylater: settings.enabledPaymentMethods?.paylater ?? false,
        };

        return res.status(200).json(
            new ApiResponse(
                200,
                {
                    paymentPlatform,
                    razorpay: {
                        enabled: razorpayEnabledByPlatform,
                        activeMode,
                        defaultMode: activeMode,
                    },
                    defaultMode: activeMode,
                    activeMode,
                    razorpayTestMode: activeMode === "test",
                    modes,
                    stripe: {
                        enabled: stripeEnabledByPlatform,
                        configured: Boolean(stripeConfig.modes?.[stripeMode]?.enabled),
                        mode: stripeMode,
                        publishableKey: stripeCreds.publishableKey || "",
                    },
                    enabledPaymentMethods,
                    environment,
                    isProduction: environment === "production",
                },
                "Payment gateway configuration fetched successfully"
            )
        );
    } catch (error) {
        next(error);
    }
};

/* =========================================
   CREATE ORDER
========================================= */
export const createOrder = async (req, res, next) => {
    try {
        const {
            eventId,
            ticketName,
            quantity: reqQty = 1,
            attendee = {},
            attendanceMode = "physical",
            paymentMethod = "",
            gateway: requestedGatewayRaw = "",
        } = req.body;

        const quantity = Math.max(1, Number(reqQty));

        const event = await Event.findById(eventId);
        if (!event || event.isDeleted) {
            throw new ApiError(404, "Event not found or has been deleted");
        }

        if (event.approvalStatus !== "approved") {
            throw new ApiError(400, "Event is not open for bookings (pending approval)");
        }

        const organizerId = event.organizer?._id || event.organizer;
        if (organizerId && req.user?._id && String(organizerId) === String(req.user._id)) {
            throw new ApiError(403, "Organizers cannot book tickets for their own events");
        }

        const ticket = event.tickets.find((t) => t.name === ticketName);
        if (!ticket) {
            throw new ApiError(400, `Ticket type "${ticketName}" not found`);
        }

        // Validate inventory & capacity
        const currentSold = ticket.sold || 0;
        const availableInTicket = ticket.quantity - currentSold;
        if (availableInTicket < quantity) {
            throw new ApiError(400, `Only ${availableInTicket} tickets available for "${ticket.name}"`);
        }

        if (event.capacity) {
            const currentBookings = event.bookingsCount || 0;
            if (currentBookings + quantity > event.capacity) {
                throw new ApiError(400, "Event has reached maximum overall capacity");
            }
        }

        const defaultBilling = req.user?.settings?.billing || {};
        const defaultAttendee = {
            first_name: attendee.first_name || req.user.profile?.firstName || "",
            last_name: attendee.last_name || req.user.profile?.lastName || "",
            email: attendee.email || req.user.email,
            phone: attendee.phone || req.user.profile?.phone || "",
            billing_address: attendee.billing_address || defaultBilling.address || "",
            city: attendee.city || defaultBilling.city || "",
            state: attendee.state || defaultBilling.state || "",
            zip_code: attendee.zip_code || defaultBilling.zip || "",
            country: attendee.country || defaultBilling.country || "",
            tax_id: attendee.tax_id || defaultBilling.taxId || "",
            business_name: attendee.business_name || defaultBilling.businessName || "",
        };

        const billingDetails = {
            name: `${defaultAttendee.first_name} ${defaultAttendee.last_name}`.trim(),
            email: String(defaultAttendee.email || "").trim().toLowerCase(),
            phone: String(defaultAttendee.phone || "").trim(),
            address: String(defaultAttendee.billing_address || "").trim(),
            city: String(defaultAttendee.city || "").trim(),
            state: String(defaultAttendee.state || "").trim(),
            zipCode: String(defaultAttendee.zip_code || "").trim(),
            country: String(defaultAttendee.country || "").trim(),
            taxId: String(defaultAttendee.tax_id || "").trim(),
            businessName: String(defaultAttendee.business_name || "").trim(),
        };

        const eventOriginalCurrency = String(
            event.originalCurrency || event.currency || ticket.originalCurrency || ticket.currency || "INR"
        ).toUpperCase();
        const rateMode = event.currencyRateMode === "fixed" ? "fixed" : "live";

        const settings = await getOrCreatePlatformSettings();
        const configuredMode = settings.razorpayMode === "live" ? "live" : "test";
        const paymentPlatform = settings.paymentPlatform || "razorpay";

        const allowedMethods = ["card", "upi", "netbanking", "wallet", "emi", "paylater"];
        let resolvedPaymentMethod = undefined;
        if (paymentMethod !== undefined && paymentMethod !== null && String(paymentMethod).trim() !== "") {
            const normalizedMethod = String(paymentMethod).trim().toLowerCase();
            if (!allowedMethods.includes(normalizedMethod)) {
                throw new ApiError(400, `Unsupported payment method "${paymentMethod}"`);
            }
            const methodEnabled =
                settings.enabledPaymentMethods?.[normalizedMethod] ??
                ["card", "upi", "netbanking", "wallet"].includes(normalizedMethod);
            if (!methodEnabled) {
                throw new ApiError(400, `Payment method "${normalizedMethod}" is currently disabled`);
            }
            resolvedPaymentMethod = normalizedMethod;
        }

        const requestedGateway = String(requestedGatewayRaw || "").trim().toLowerCase();
        if (requestedGateway && requestedGateway !== "razorpay" && requestedGateway !== "stripe") {
            throw new ApiError(400, "Unsupported payment gateway");
        }

        let selectedGateway;
        if (paymentPlatform === "razorpay") {
            if (requestedGateway === "stripe") {
                throw new ApiError(400, "Stripe checkout is currently disabled by platform settings");
            }
            selectedGateway = "razorpay";
        } else if (paymentPlatform === "stripe") {
            if (requestedGateway === "razorpay") {
                throw new ApiError(400, "Razorpay checkout is currently disabled by platform settings");
            }
            selectedGateway = "stripe";
        } else {
            selectedGateway = requestedGateway === "stripe" ? "stripe" : "razorpay";
        }

        // --- FREE TICKET FLOW (Zero Cost) ---
        if (ticket.price === 0) {
            // Atomically check and update inventory
            await reserveEventTicketsAtomically(eventId, ticketName, quantity);

            const payment = await Payment.create({
                user: req.user._id,
                event: eventId,
                organizer: event.organizer,
                razorpayOrderId: `free_${crypto.randomBytes(8).toString("hex")}`,
                amount: 0,
                status: "paid",
                gatewayMode: configuredMode,
            });

            const bookingId = new mongoose.Types.ObjectId();
            const ticketCode = generateTicketCode(bookingId);
            const qrToken = encryptTicketPayload(
                buildTicketQrPayload(
                    {
                        _id: bookingId,
                        event: eventId,
                        organizer: event.organizer,
                        user: req.user._id,
                        ticket: { name: ticket.name, price: 0, quantity },
                        attendee: defaultAttendee,
                        attendanceMode,
                        ticketCode,
                    },
                    event
                )
            );
            const qrCode = await QRCode.toDataURL(qrToken, {
                errorCorrectionLevel: "M",
                margin: 1,
                width: 320,
                color: { dark: "#1e1b4b", light: "#ffffff" },
            });

            const booking = await Booking.create({
                _id: bookingId,
                user: req.user._id,
                event: eventId,
                organizer: event.organizer,
                ticket: {
                    name: ticket.name,
                    price: 0,
                    quantity,
                },
                attendee: defaultAttendee,
                attendanceMode,
                payment: payment._id,
                amountPaid: 0,
                currency: event.currency || "INR",
                qrCode,
                qrToken,
                ticketCode,
                status: "confirmed",
                // Snapshot taken from authoritative DB event at creation time.
                // Survives future event renaming (live event stays authoritative)
                // and event deletion (snapshot used as fallback in My Bookings).
                historicalSnapshot: createHistoricalSnapshot(event),
            });

            const pdfPath = await generateTicketPdf(booking, event);
            booking.ticketPdf = pdfPath;
            await booking.save();

            sendBookingConfirmationEmail({ booking, event, pdfPath }).catch((emailErr) => {
                console.warn("Confirmation email warning:", emailErr?.message || emailErr);
            });

            // Notify user & organizer
            await sendNotification({
                recipient: req.user._id,
                sender: event.organizer,
                type: "booking_confirmed",
                title: "Free Booking Confirmed!",
                message: `You have successfully registered ${quantity} ticket(s) for "${event.title}".`,
                data: { bookingId: booking._id, eventId: event._id },
            });

            await sendNotification({
                recipient: event.organizer,
                sender: req.user._id,
                type: "booking_created",
                title: "New Booking Received",
                message: `${defaultAttendee.first_name} ${defaultAttendee.last_name} booked ${quantity} free ticket(s) for "${event.title}".`,
                data: { bookingId: booking._id, eventId: event._id },
            });

            return res.status(200).json(
                new ApiResponse(
                    200,
                    { isFree: true, booking, orderId: payment.razorpayOrderId, amount: 0 },
                    "Free booking confirmed successfully"
                )
            );
        }

        // --- PAID TICKET FLOW ---
        const base = ticket.price * quantity;
        const originalTotalMajor = Number((base * 1.18).toFixed(2));
        const orderCurrency = eventOriginalCurrency;
        const total = toRazorpaySubunits(originalTotalMajor, orderCurrency);
        const receipt = `rcpt_${crypto.randomBytes(6).toString("hex")}`;
        const environment = process.env.NODE_ENV || "development";

        if (selectedGateway === "stripe") {
            const stripeMode = settings.stripeMode === "live" ? "live" : "test";
            const stripeCreds = resolveStripeCredentials(stripeMode);

            if (stripeMode === "live" && !stripeCreds.isConfigured) {
                throw new ApiError(
                    400,
                    "Stripe Live mode is not configured on this server. Configure live keys or switch to Test mode."
                );
            }

            const clientOrigin = (
                getAllowedFrontendOrigins()[0] ||
                process.env.CLIENT_URL ||
                process.env.FRONTEND_URL ||
                "http://localhost:5173"
            ).replace(/\/+$/, "");
            const defaultSuccessUrl = `${clientOrigin}/booking/${event._id}?stripe_session_id={CHECKOUT_SESSION_ID}`;
            const defaultCancelUrl = `${clientOrigin}/booking/${event._id}?stripe_cancelled=1`;
            const successUrl = validateRedirectUrl(req.body.successUrl, defaultSuccessUrl);
            const cancelUrl = validateRedirectUrl(req.body.cancelUrl, defaultCancelUrl);

            const orderNotes = {
                eventId: String(event._id),
                eventTitle: String(event.title || "").slice(0, 120),
                ticketName: String(ticket.name || "").slice(0, 80),
                quantity: String(quantity),
                attendeeName: billingDetails.name.slice(0, 100),
                attendeeEmail: billingDetails.email.slice(0, 120),
                attendeePhone: billingDetails.phone.slice(0, 40),
                billingAddress: billingDetails.address.slice(0, 200),
                billingCity: billingDetails.city.slice(0, 60),
                billingState: billingDetails.state.slice(0, 60),
                billingZip: billingDetails.zipCode.slice(0, 20),
                preferredMethod: resolvedPaymentMethod || "card",
                gateway: "stripe",
                gatewayMode: stripeMode,
                environment,
                userId: String(req.user._id),
            };

            let session;
            let isMockOrder = false;
            try {
                if (!stripeCreds.isConfigured) {
                    throw new Error(`Stripe ${stripeMode} keys not configured`);
                }
                session = await createStripeCheckoutSession({
                    mode: stripeMode,
                    amountSubunits: total,
                    currency: orderCurrency,
                    lineItemName: `${event.title} — ${ticket.name}`,
                    description: `${quantity} × ${ticket.name} (${attendanceMode})`,
                    customerEmail: billingDetails.email || req.user.email,
                    metadata: {
                        eventId: String(event._id),
                        userId: String(req.user._id),
                        ticketName: String(ticket.name),
                        quantity: String(quantity),
                        gatewayMode: stripeMode,
                    },
                    successUrl,
                    cancelUrl,
                });
            } catch (stripeErr) {
                if (process.env.NODE_ENV !== "production" && !stripeCreds.isConfigured) {
                    isMockOrder = true;
                    const mockId = `cs_mock_${crypto.randomBytes(8).toString("hex")}`;
                    session = {
                        id: mockId,
                        url: `${clientOrigin}/booking/${event._id}?stripe_session_id=${mockId}`,
                        amount_total: total,
                        currency: orderCurrency.toLowerCase(),
                    };
                } else {
                    const safeMsg =
                        process.env.NODE_ENV === "production"
                            ? "Failed to initiate Stripe checkout"
                            : "Failed to initiate Stripe checkout: " + (stripeErr?.message || "Gateway error");
                    throw new ApiError(500, safeMsg);
                }
            }

            const stripePaymentMethod = resolvedPaymentMethod || "card";

            await Payment.create({
                user: req.user._id,
                event: eventId,
                organizer: event.organizer,
                razorpayOrderId: session.id,
                paymentGateway: "stripe",
                amount: total,
                currency: orderCurrency,
                originalAmount: originalTotalMajor,
                originalCurrency: eventOriginalCurrency,
                currencyRateMode: rateMode,
                exchangeRateApplied: 1,
                billingDetails,
                notes: orderNotes,
                status: "created",
                gatewayMode: stripeMode,
                paymentMethod: stripePaymentMethod,
            });

            await BookingIntent.create({
                user: req.user._id,
                event: eventId,
                organizer: event.organizer,
                ticket: {
                    name: ticket.name,
                    price: ticket.price,
                    currency: orderCurrency,
                    originalCurrency: eventOriginalCurrency,
                    quantity,
                },
                attendee: defaultAttendee,
                billingDetails,
                notes: orderNotes,
                originalCurrency: eventOriginalCurrency,
                currencyRateMode: rateMode,
                exchangeRateApplied: 1,
                attendanceMode,
                razorpayOrderId: session.id,
                paymentGateway: "stripe",
                gatewayMode: stripeMode,
                paymentMethod: stripePaymentMethod,
            });

            return res.status(200).json(
                new ApiResponse(
                    200,
                    {
                        gateway: "stripe",
                        sessionId: session.id,
                        orderId: session.id,
                        checkoutUrl: session.url || "",
                        publishableKey: stripeCreds.publishableKey || "",
                        amount: total,
                        currency: orderCurrency,
                        originalCurrency: eventOriginalCurrency,
                        currencyRateMode: rateMode,
                        mode: stripeMode,
                        environment,
                        isProduction: environment === "production",
                        isMockOrder,
                        notes: orderNotes,
                        billingDetails,
                    },
                    "Stripe checkout session created successfully"
                )
            );
        }

        const gateway = getRazorpayGateway(configuredMode);

        if (configuredMode === "live" && !gateway.isConfigured) {
            throw new ApiError(
                400,
                "Razorpay Live mode is not configured on this server. Configure live keys or switch to Test mode."
            );
        }

        const orderNotes = {
            eventId: String(event._id),
            eventTitle: String(event.title || "").slice(0, 120),
            ticketName: String(ticket.name || "").slice(0, 80),
            quantity: String(quantity),
            attendeeName: billingDetails.name.slice(0, 100),
            attendeeEmail: billingDetails.email.slice(0, 120),
            attendeePhone: billingDetails.phone.slice(0, 40),
            billingAddress: billingDetails.address.slice(0, 200),
            billingCity: billingDetails.city.slice(0, 60),
            billingState: billingDetails.state.slice(0, 60),
            billingZip: billingDetails.zipCode.slice(0, 20),
            preferredMethod: resolvedPaymentMethod || "checkout",
            gatewayMode: gateway.mode,
            environment,
            userId: String(req.user._id),
        };

        const prefill = {
            name: billingDetails.name,
            email: billingDetails.email,
            ...(normalizePhoneForRazorpay(billingDetails.phone)
                ? { contact: normalizePhoneForRazorpay(billingDetails.phone) }
                : {}),
            ...(resolvedPaymentMethod ? { method: resolvedPaymentMethod } : {}),
        };

        let order;
        let isMockOrder = false;
        try {
            if (!gateway.isConfigured) {
                throw new Error(`Razorpay ${gateway.mode} keys not configured`);
            }
            order = await gateway.instance.orders.create({
                amount: total,
                currency: orderCurrency,
                receipt,
                notes: orderNotes,
            });
        } catch (razorpayErr) {
            // In development/test fallback when Gateway credentials are absent or offline
            if (process.env.NODE_ENV !== "production" && !gateway.isConfigured) {
                isMockOrder = true;
                order = {
                    id: `order_mock_${crypto.randomBytes(8).toString("hex")}`,
                    amount: total,
                    currency: orderCurrency,
                };
            } else {
                const detail = razorpayErr?.error?.description || razorpayErr?.message || "Gateway rejected order";
                const safeMsg =
                    process.env.NODE_ENV === "production"
                        ? "Failed to initiate payment"
                        : "Failed to initiate payment: " + detail;
                throw new ApiError(500, safeMsg);
            }
        }

        await Payment.create({
            user: req.user._id,
            event: eventId,
            organizer: event.organizer,
            razorpayOrderId: order.id,
            paymentGateway: "razorpay",
            amount: total,
            currency: order.currency || orderCurrency,
            originalAmount: originalTotalMajor,
            originalCurrency: eventOriginalCurrency,
            currencyRateMode: rateMode,
            exchangeRateApplied: 1,
            billingDetails,
            notes: orderNotes,
            status: "created",
            gatewayMode: gateway.mode,
            ...(resolvedPaymentMethod ? { paymentMethod: resolvedPaymentMethod } : {}),
        });

        await BookingIntent.create({
            user: req.user._id,
            event: eventId,
            organizer: event.organizer,
            ticket: {
                name: ticket.name,
                price: ticket.price,
                currency: orderCurrency,
                originalCurrency: eventOriginalCurrency,
                quantity,
            },
            attendee: defaultAttendee,
            billingDetails,
            notes: orderNotes,
            originalCurrency: eventOriginalCurrency,
            currencyRateMode: rateMode,
            exchangeRateApplied: 1,
            attendanceMode,
            razorpayOrderId: order.id,
            paymentGateway: "razorpay",
            gatewayMode: gateway.mode,
            ...(resolvedPaymentMethod ? { paymentMethod: resolvedPaymentMethod } : {}),
        });

        return res.status(200).json(
            new ApiResponse(
                200,
                {
                    gateway: "razorpay",
                    orderId: order.id,
                    amount: order.amount || total,
                    currency: order.currency || orderCurrency,
                    originalCurrency: eventOriginalCurrency,
                    currencyRateMode: rateMode,
                    receipt,
                    razorpayKeyId: gateway.keyId,
                    mode: gateway.mode,
                    environment,
                    isProduction: environment === "production",
                    isMockOrder,
                    notes: orderNotes,
                    billingDetails,
                    prefill,
                },
                "Order created successfully"
            )
        );
    } catch (error) {
        next(error);
    }
};

/* =========================================
   SHARED BOOKING FULFILLMENT HELPER (Idempotent)
========================================= */
async function fulfillBookingFromIntent({ payment, gateway = null, isStripePayment = false }) {
    const intent = await BookingIntent.findOne({
        razorpayOrderId: payment.razorpayOrderId,
    });

    if (!intent) {
        throw new ApiError(400, "Booking intent not found");
    }

    if (intent.status === "booking_created") {
        const existingBooking = await Booking.findOne({ payment: payment._id });
        return { booking: existingBooking, alreadyCreated: true };
    }

    // Atomically claim the intent so concurrent verify/webhook calls do not double-book
    const claimedIntent = await BookingIntent.findOneAndUpdate(
        { _id: intent._id, status: "created" },
        { $set: { status: "paid" } },
        { new: true }
    );

    if (!claimedIntent) {
        const existingBooking = await Booking.findOne({ payment: payment._id });
        if (existingBooking) {
            return { booking: existingBooking, alreadyCreated: true };
        }
        throw new ApiError(409, "Booking fulfillment is already in progress");
    }

    let event;
    const qty = Math.max(1, Number(claimedIntent.ticket?.quantity || 1));
    try {
        // Atomically check sold + qty <= quantity and increment inventory
        event = await reserveEventTicketsAtomically(
            claimedIntent.event,
            claimedIntent.ticket.name,
            qty
        );
    } catch (err) {
        await BookingIntent.updateOne(
            { _id: claimedIntent._id, status: "paid" },
            { $set: { status: "created" } }
        ).catch(() => {});
        throw err;
    }

    let booking;
    try {
        const bookingId = new mongoose.Types.ObjectId();
        const ticketCode = generateTicketCode(bookingId);
        const qrToken = encryptTicketPayload(
            buildTicketQrPayload(
                {
                    _id: bookingId,
                    event: claimedIntent.event,
                    organizer: claimedIntent.organizer,
                    user: claimedIntent.user,
                    ticket: {
                        name: claimedIntent.ticket.name,
                        price: claimedIntent.ticket.price,
                        quantity: qty,
                    },
                    attendee: claimedIntent.attendee,
                    attendanceMode: claimedIntent.attendanceMode,
                    ticketCode,
                },
                event
            )
        );
        const qrCode = await QRCode.toDataURL(qrToken, {
            errorCorrectionLevel: "M",
            margin: 1,
            width: 320,
            color: { dark: "#1e1b4b", light: "#ffffff" },
        });

        const paidCurr = (payment.currency || event?.currency || "INR").toUpperCase();
        const subunitDivisor = ZERO_DECIMAL_CURRENCIES.has(paidCurr) ? 1 : 100;
        const paidMajor = payment.amount / subunitDivisor;

        booking = await Booking.create({
            _id: bookingId,
            user: claimedIntent.user,
            event: claimedIntent.event,
            organizer: claimedIntent.organizer,
            ticket: {
                name: claimedIntent.ticket.name,
                price: claimedIntent.ticket.price,
                quantity: qty,
            },
            attendee: claimedIntent.attendee,
            attendanceMode: claimedIntent.attendanceMode,
            payment: payment._id,
            amountPaid: paidMajor,
            currency: paidCurr,
            originalAmountPaid: payment.originalAmount ?? paidMajor,
            originalCurrency: payment.originalCurrency || event?.originalCurrency || paidCurr,
            currencyRateMode: payment.currencyRateMode || event?.currencyRateMode || "live",
            exchangeRateApplied: payment.exchangeRateApplied || 1,
            qrCode,
            qrToken,
            ticketCode,
            status: "confirmed",
            historicalSnapshot: event ? createHistoricalSnapshot(event) : undefined,
        });

        claimedIntent.status = "booking_created";
        await claimedIntent.save();
    } catch (err) {
        // Roll back inventory reservation and intent state on unexpected failure
        await Event.updateOne(
            {
                _id: claimedIntent.event,
                tickets: { $elemMatch: { name: claimedIntent.ticket.name, sold: { $gte: qty } } },
            },
            {
                $inc: {
                    "tickets.$.sold": -qty,
                    bookingsCount: -qty,
                },
            }
        ).catch(() => {});
        await BookingIntent.updateOne(
            { _id: claimedIntent._id, status: "paid" },
            { $set: { status: "created" } }
        ).catch(() => {});
        throw err;
    }

    try {
        const pdfPath = await generateTicketPdf(booking, event);
        booking.ticketPdf = pdfPath;
        await booking.save();
    } catch (pdfErr) {
        console.warn("PDF ticket generation warning:", pdfErr.message);
    }

    sendBookingConfirmationEmail({ booking, event, pdfPath: booking.ticketPdf }).catch(
        (emailErr) => {
            console.warn("Confirmation email warning:", emailErr?.message || emailErr);
        }
    );

    await sendNotification({
        recipient: claimedIntent.user,
        sender: claimedIntent.organizer,
        type: "booking_confirmed",
        title: "Booking Confirmed!",
        message: `Your booking for "${event?.title || "the event"}" has been confirmed. ${qty} ticket(s) booked.`,
        data: { bookingId: booking._id, eventId: claimedIntent.event },
    });

    await sendNotification({
        recipient: claimedIntent.organizer,
        sender: claimedIntent.user,
        type: "booking_created",
        title: "New Booking Received",
        message: `${claimedIntent.attendee?.first_name || "A user"} booked ${qty} ticket(s) for "${event?.title || "your event"}".`,
        data: { bookingId: booking._id, eventId: claimedIntent.event },
    });

    if (!isStripePayment) {
        triggerOrganizerPayout(payment, booking, event, gateway).catch(() => {});
    }

    return { booking, alreadyCreated: false };
}

/* =========================================
   VERIFY PAYMENT + CREATE BOOKING
========================================= */
export const verifyPayment = async (req, res, next) => {
    try {
        const {
            gateway: requestedGateway,
            stripe_session_id,
            sessionId,
            razorpay_order_id,
            razorpay_payment_id = `pay_${crypto.randomBytes(8).toString("hex")}`,
            razorpay_signature,
        } = req.body;

        const stripeSessionId =
            stripe_session_id ||
            sessionId ||
            (String(razorpay_order_id || "").startsWith("cs_") ? razorpay_order_id : "");
        const isStripeRequest = requestedGateway === "stripe" || Boolean(stripeSessionId);
        const lookupOrderId = isStripeRequest ? stripeSessionId : razorpay_order_id;

        const existingPayment = await Payment.findOne({ razorpayOrderId: lookupOrderId });
        if (!existingPayment) {
            throw new ApiError(404, "Payment record not found");
        }

        if (existingPayment.organizer && req.user?._id && String(existingPayment.organizer) === String(req.user._id)) {
            throw new ApiError(403, "Organizers cannot book tickets for their own events");
        }

        if (!req.user?._id || String(existingPayment.user) !== String(req.user._id)) {
            throw new ApiError(403, "Not authorized to verify this payment");
        }

        const isStripePayment =
            isStripeRequest ||
            existingPayment.paymentGateway === "stripe" ||
            String(lookupOrderId || "").startsWith("cs_");

        let gateway = null;
        let finalPaymentId = razorpay_payment_id;
        let finalSignature = razorpay_signature;
        let capturedMethod = existingPayment.paymentMethod;
        let gatewayDetails = existingPayment.gatewayDetails || {};

        if (isStripePayment) {
            const isMockStripe = String(lookupOrderId || "").startsWith("cs_mock_");
            const stripeMode = existingPayment.gatewayMode || "test";
            const stripeCreds = resolveStripeCredentials(stripeMode);

            if (!isMockStripe) {
                if (!stripeCreds.isConfigured) {
                    throw new ApiError(400, `Stripe ${stripeMode} credentials are not configured`);
                }
                const session = await retrieveStripeCheckoutSession(lookupOrderId, stripeMode);
                if (session?.payment_status !== "paid") {
                    throw new ApiError(400, "Stripe payment verification failed: payment is not completed");
                }
                finalPaymentId = session.payment_intent ? String(session.payment_intent) : String(lookupOrderId);
                finalSignature = finalSignature || "stripe_checkout";
                capturedMethod = capturedMethod || "card";
                gatewayDetails = {
                    method: capturedMethod,
                    email: session.customer_details?.email || session.customer_email || "",
                    status: session.payment_status || "paid",
                    capturedAt: new Date(),
                };
            } else {
                if (process.env.NODE_ENV === "production") {
                    throw new ApiError(400, "Mock Stripe payments are not allowed in production");
                }
                finalPaymentId = razorpay_payment_id || `pay_mock_${lookupOrderId}`;
                finalSignature = finalSignature || "stripe_mock_checkout";
                capturedMethod = capturedMethod || "card";
                gatewayDetails = {
                    method: capturedMethod,
                    status: "paid",
                    capturedAt: new Date(),
                };
            }
        } else {
            const isMockOrder = String(lookupOrderId || "").startsWith("order_mock_");
            if (isMockOrder && process.env.NODE_ENV === "production") {
                throw new ApiError(400, "Mock Razorpay payments are not allowed in production");
            }
            gateway = getRazorpayGateway(existingPayment.gatewayMode || "test");

            if (!isMockOrder) {
                if (!gateway.keySecret) {
                    if (process.env.NODE_ENV === "production") {
                        throw new ApiError(500, "Razorpay credentials are not configured on server");
                    }
                } else {
                    const sign = lookupOrderId + "|" + razorpay_payment_id;
                    const expected = crypto
                        .createHmac("sha256", gateway.keySecret)
                        .update(sign)
                        .digest("hex");

                    if (!razorpay_signature || !timingSafeEqualStrings(expected, String(razorpay_signature))) {
                        throw new ApiError(400, "Payment verification failed");
                    }
                }
            }

            if (!isMockOrder && gateway.isConfigured && razorpay_payment_id && !razorpay_payment_id.startsWith("pay_test_") && !razorpay_payment_id.startsWith("pay_mock_")) {
                try {
                    const rzpPayment = await gateway.instance.payments.fetch(razorpay_payment_id);
                    if (rzpPayment?.method && ["card", "upi", "netbanking", "wallet", "emi", "paylater"].includes(rzpPayment.method)) {
                        capturedMethod = rzpPayment.method;
                    }
                    if (rzpPayment) {
                        gatewayDetails = {
                            method: rzpPayment.method || capturedMethod || "",
                            bank: rzpPayment.bank || "",
                            wallet: rzpPayment.wallet || "",
                            vpa: rzpPayment.vpa || "",
                            card: rzpPayment.card
                                ? {
                                      last4: rzpPayment.card.last4 || "",
                                      network: rzpPayment.card.network || "",
                                      type: rzpPayment.card.type || "",
                                      issuer: rzpPayment.card.issuer || "",
                                  }
                                : undefined,
                            email: rzpPayment.email || "",
                            contact: rzpPayment.contact || "",
                            fee: rzpPayment.fee || 0,
                            tax: rzpPayment.tax || 0,
                            status: rzpPayment.status || "captured",
                            acquirerData: rzpPayment.acquirer_data || null,
                            capturedAt: new Date(),
                        };
                    }
                } catch {
                    // Non-blocking lookup; signature check above is authoritative
                }
            }
        }

        const payment = await Payment.findOneAndUpdate(
            { razorpayOrderId: lookupOrderId },
            {
                status: "paid",
                razorpayPaymentId: finalPaymentId,
                razorpaySignature: finalSignature,
                gatewayDetails,
                ...(capturedMethod ? { paymentMethod: capturedMethod } : {}),
            },
            { new: true }
        );

        const { booking, alreadyCreated } = await fulfillBookingFromIntent({
            payment,
            gateway,
            isStripePayment,
        });

        return res.status(200).json(
            new ApiResponse(
                200,
                { booking },
                alreadyCreated
                    ? "Booking retrieved successfully"
                    : "Payment verified and booking created successfully"
            )
        );
    } catch (error) {
        next(error);
    }
};

export const razorpayWebhook = async (req, res, next) => {
    try {
        const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
        if (!secret) {
            throw new ApiError(500, "Razorpay webhook secret is not configured");
        }

        const signature = req.headers["x-razorpay-signature"];
        if (!signature || typeof signature !== "string") {
            throw new ApiError(400, "Missing Razorpay webhook signature");
        }

        const rawBody = Buffer.isBuffer(req.body)
            ? req.body
            : typeof req.body === "string"
            ? req.body
            : JSON.stringify(req.body || {});

        const expected = crypto
            .createHmac("sha256", secret)
            .update(rawBody)
            .digest("hex");

        const sigBuf = Buffer.from(signature, "utf8");
        const expBuf = Buffer.from(expected, "utf8");
        if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
            throw new ApiError(400, "Webhook signature verification failed");
        }

        let payload;
        try {
            payload =
                Buffer.isBuffer(req.body) || typeof req.body === "string"
                    ? JSON.parse(rawBody.toString("utf8"))
                    : req.body;
        } catch {
            throw new ApiError(400, "Invalid webhook JSON payload");
        }

        if (payload?.event === "payment.captured" || payload?.event === "order.paid") {
            const paymentEntity = payload?.payload?.payment?.entity || null;
            const orderEntity = payload?.payload?.order?.entity || null;
            const orderId = paymentEntity?.order_id || orderEntity?.id;
            if (!orderId) {
                return res.sendStatus(200);
            }

            let payment = await Payment.findOne({ razorpayOrderId: orderId });
            if (!payment) {
                return res.sendStatus(200);
            }

            if (payment.status !== "paid") {
                const capturedMethod =
                    paymentEntity?.method &&
                    ["card", "upi", "netbanking", "wallet", "emi", "paylater"].includes(paymentEntity.method)
                        ? paymentEntity.method
                        : payment.paymentMethod;

                payment = await Payment.findOneAndUpdate(
                    { _id: payment._id },
                    {
                        $set: {
                            status: "paid",
                            ...(paymentEntity?.id ? { razorpayPaymentId: paymentEntity.id } : {}),
                            ...(capturedMethod ? { paymentMethod: capturedMethod } : {}),
                            ...(paymentEntity
                                ? {
                                      gatewayDetails: {
                                          method: paymentEntity.method || capturedMethod || "",
                                          bank: paymentEntity.bank || "",
                                          wallet: paymentEntity.wallet || "",
                                          vpa: paymentEntity.vpa || "",
                                          email: paymentEntity.email || "",
                                          contact: paymentEntity.contact || "",
                                          fee: paymentEntity.fee || 0,
                                          tax: paymentEntity.tax || 0,
                                          status: paymentEntity.status || "captured",
                                          capturedAt: new Date(),
                                      },
                                  }
                                : {}),
                        },
                    },
                    { new: true }
                );
            }

            if (payment && payment.purpose !== "organizer_registration") {
                const gateway = getRazorpayGateway(payment.gatewayMode || "test");
                await fulfillBookingFromIntent({
                    payment,
                    gateway,
                    isStripePayment: false,
                }).catch((err) => {
                    console.warn("[RazorpayWebhook] Booking fulfillment notice:", err?.message || err);
                });
            }
        }

        return res.sendStatus(200);
    } catch (error) {
        next(error);
    }
};

/* =========================================
   ORGANIZER PAYOUT
========================================= */
const triggerOrganizerPayout = async (payment, booking, event = null, gateway = null) => {
    const payout = await OrganizerPayout.findOne({
        organizer: booking.organizer,
        status: "verified",
    });

    if (!payout?.razorpayAccountId) return;

    const schedule = event?.payoutConfig?.payoutSchedule || payout.payoutSchedule || "after_event";
    const feePct = Number(event?.payoutConfig?.platformFeePercent ?? payout.platformFeePercent ?? 10);
    const netRatio = Math.max(0, 1 - feePct / 100);
    const advanceRatio =
        schedule === "during_event"
            ? Math.min(0.9, Math.max(0.1, Number(event?.payoutConfig?.duringEventAdvancePercent ?? payout.duringEventAdvancePercent ?? 50) / 100))
            : 1;

    // Only auto-transfer immediately if configured per_booking or as during_event advance
    if (schedule === "after_event") return;

    const activeGateway = gateway || getRazorpayGateway(payment.gatewayMode || "test");
    await activeGateway.instance.transfers.create({
        account: payout.razorpayAccountId,
        amount: Math.floor(payment.amount * netRatio * advanceRatio),
        currency: payment.currency || "INR",
        notes: {
            bookingId: booking._id.toString(),
            payoutSchedule: schedule,
        },
    });
};
