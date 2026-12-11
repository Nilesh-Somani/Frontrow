import express from "express";
import { protect } from "../middleware/auth.middleware.js";
import { requirePermission } from "../middleware/permission.middleware.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { validatePaymentOrder, validatePaymentVerification } from "../middleware/validation.middleware.js";
import { getPaymentConfig, createOrder, verifyPayment, razorpayWebhook, createOrganizerRegistrationOrder, verifyOrganizerRegistrationPayment } from "../controllers/payment.controller.js";
import { applicationUpload } from "../middleware/multer.middleware.js";
import { paymentRateLimiter } from "../middleware/securityGateway.middleware.js";

const router = express.Router();

router.get("/config", protect, getPaymentConfig);

router.post(
    "/create-order",
    protect,
    paymentRateLimiter,
    requirePermission("bookings_create"),
    asyncHandler(validatePaymentOrder),
    createOrder
);

router.post(
    "/verify",
    protect,
    paymentRateLimiter,
    requirePermission("bookings_create"),
    asyncHandler(validatePaymentVerification),
    verifyPayment
);

router.post(
    "/organizer-registration/order",
    protect,
    requirePermission("organizers_apply"),
    applicationUpload.fields([
        { name: "businessLicense", maxCount: 1 },
        { name: "insuranceDocument", maxCount: 1 },
        { name: "identityDocument", maxCount: 1 },
        { name: "venuePhotos", maxCount: 6 },
    ]),
    createOrganizerRegistrationOrder
);

router.post(
    "/organizer-registration/verify",
    protect,
    requirePermission("organizers_apply"),
    verifyOrganizerRegistrationPayment
);

router.post(
    "/webhook",
    express.raw({ type: "application/json" }),
    razorpayWebhook
);

export default router;
