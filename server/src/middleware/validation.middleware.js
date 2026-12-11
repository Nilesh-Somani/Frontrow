/**
 * Input Validation Middleware
 * Validates request body fields for common operations
 */
import { ApiError } from "../utils/ApiError.js";
import { validateUsername } from "../utils/usernameValidation.js";

export const validateLogin = (req, res, next) => {
    const { identifier, password } = req.body;

    if (!identifier || typeof identifier !== "string") {
        throw new ApiError(400, "Email or user ID is required");
    }

    if (!password || typeof password !== "string" || password.length === 0) {
        throw new ApiError(400, "Password is required");
    }

    next();
};

export const validateRegister = (req, res, next) => {
    const { firstName, lastName, email, userId, password, role } = req.body;

    if (!firstName || typeof firstName !== "string" || firstName.trim().length === 0) {
        throw new ApiError(400, "First name is required");
    }

    if (!lastName || typeof lastName !== "string" || lastName.trim().length === 0) {
        throw new ApiError(400, "Last name is required");
    }

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        throw new ApiError(400, "Valid email is required");
    }

    const usernameCheck = validateUsername(userId);
    if (!usernameCheck.isValid) {
        throw new ApiError(400, usernameCheck.error);
    }
    req.body.userId = usernameCheck.normalized;

    if (!password || typeof password !== "string" || password.length < 8) {
        throw new ApiError(400, "Password must be at least 8 characters");
    }

    if (role && !["user", "organizer", "admin"].includes(role)) {
        throw new ApiError(400, "Invalid role");
    }

    next();
};

export const validateEventCreate = (req, res, next) => {
    const { title, description, date, startTime, tickets, location } = req.body;

    if (!title || typeof title !== "string" || title.trim().length === 0) {
        throw new ApiError(400, "Event title is required");
    }

    if (title.length > 150) {
        throw new ApiError(400, "Event title cannot exceed 150 characters");
    }

    if (!description || typeof description !== "string" || description.trim().length === 0) {
        throw new ApiError(400, "Event description is required");
    }

    if (description.length > 5000) {
        throw new ApiError(400, "Event description cannot exceed 5000 characters");
    }

    if (!date || isNaN(new Date(date).getTime())) {
        throw new ApiError(400, "Valid event date is required");
    }

    if (!startTime || typeof startTime !== "string") {
        throw new ApiError(400, "Event start time is required");
    }

    if (!tickets || !Array.isArray(tickets) || tickets.length === 0) {
        throw new ApiError(400, "At least one ticket type is required");
    }

    if (!location || !location.mode || !["physical", "online", "hybrid"].includes(location.mode)) {
        throw new ApiError(400, "Valid event location mode is required");
    }

    next();
};

export const validateBooking = (req, res, next) => {
    const { eventId, ticketId, quantity } = req.body;

    if (!eventId || typeof eventId !== "string") {
        throw new ApiError(400, "Event ID is required");
    }

    if (!ticketId || typeof ticketId !== "string") {
        throw new ApiError(400, "Ticket ID is required");
    }

    if (!quantity || !Number.isInteger(quantity) || quantity <= 0) {
        throw new ApiError(400, "Quantity must be a positive integer");
    }

    next();
};

export const validatePaymentOrder = (req, res, next) => {
    const { eventId, ticketName, quantity, attendee } = req.body;

    if (!eventId || typeof eventId !== "string") {
        throw new ApiError(400, "Event ID is required");
    }

    if (!ticketName || typeof ticketName !== "string") {
        throw new ApiError(400, "Ticket name is required");
    }

    if (!quantity || !Number.isInteger(quantity) || quantity <= 0) {
        throw new ApiError(400, "Quantity must be a positive integer");
    }

    if (!attendee || typeof attendee !== "object") {
        throw new ApiError(400, "Attendee information is required");
    }

    next();
};

export const validatePaymentVerification = (req, res, next) => {
    const {
        razorpay_order_id,
        razorpay_payment_id,
        razorpay_signature,
        gateway,
        stripe_session_id,
        sessionId,
    } = req.body || {};

    const isStripe =
        gateway === "stripe" ||
        Boolean(stripe_session_id) ||
        (typeof sessionId === "string" && sessionId.startsWith("cs_")) ||
        (typeof razorpay_order_id === "string" && razorpay_order_id.startsWith("cs_"));

    if (isStripe) {
        const targetSessionId = stripe_session_id || sessionId || razorpay_order_id;
        if (!targetSessionId || typeof targetSessionId !== "string") {
            throw new ApiError(400, "Stripe session ID is required");
        }
        return next();
    }

    if (!razorpay_order_id || typeof razorpay_order_id !== "string") {
        throw new ApiError(400, "Razorpay order ID is required");
    }

    if (!razorpay_payment_id || typeof razorpay_payment_id !== "string") {
        throw new ApiError(400, "Razorpay payment ID is required");
    }

    if (!razorpay_signature || typeof razorpay_signature !== "string") {
        throw new ApiError(400, "Razorpay signature is required");
    }

    next();
};

export const validateUserProfile = (req, res, next) => {
    const { firstName, lastName, email, phone } = req.body;

    if (firstName !== undefined && (typeof firstName !== "string" || firstName.trim().length === 0)) {
        throw new ApiError(400, "Invalid first name");
    }

    if (lastName !== undefined && (typeof lastName !== "string" || lastName.trim().length === 0)) {
        throw new ApiError(400, "Invalid last name");
    }

    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        throw new ApiError(400, "Invalid email format");
    }

    if (phone !== undefined && phone !== null && phone !== "") {
        if (typeof phone !== "string" || phone.trim().length < 10) {
            throw new ApiError(400, "Invalid phone number");
        }
    }

    next();
};

export const validatePassword = (req, res, next) => {
    const { currentPassword, newPassword } = req.body;

    if (!currentPassword || typeof currentPassword !== "string") {
        throw new ApiError(400, "Current password is required");
    }

    if (!newPassword || typeof newPassword !== "string" || newPassword.length < 8) {
        throw new ApiError(400, "New password must be at least 8 characters");
    }

    if (currentPassword === newPassword) {
        throw new ApiError(400, "New password must be different from current password");
    }

    next();
};
