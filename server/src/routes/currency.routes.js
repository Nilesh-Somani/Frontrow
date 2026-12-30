import express from "express";
import { getExchangeRates, refreshExchangeRates } from "../services/currency.service.js";
import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { optionalAuth } from "../middleware/optionalAuth.middleware.js";
import { createRateLimiter, getClientIp } from "../middleware/securityGateway.middleware.js";

const router = express.Router();

const currencyRatesLimiter = createRateLimiter({
    keyPrefix: "currency_rates",
    windowSeconds: 60,
    maxLimit: 30,
    blockSeconds: 60,
    getKey: (req) => `currency:${req.user?._id ? `user:${req.user._id}` : `ip:${getClientIp(req)}`}`,
});

/**
 * GET /api/currency/rates
 * Returns current exchange rates relative to USD with caching, circuit breakers, and fallback.
 * Forced live refreshes (`?force=true`) require authenticated admin access.
 */
router.get("/rates", optionalAuth, currencyRatesLimiter, async (req, res, next) => {
    try {
        const force = req.query.force === "true";
        if (force) {
            const isAdmin = req.user && ["admin", "headAdmin"].includes(req.user.role);
            if (!isAdmin) {
                return next(new ApiError(403, "Administrator authentication required for forced exchange rate refresh"));
            }
        }

        const ratesData = await refreshExchangeRates(force);
        return res.status(200).json(
            new ApiResponse(200, ratesData, "Exchange rates retrieved successfully")
        );
    } catch {
        // Even on error, return safe cached rates
        return res.status(200).json(
            new ApiResponse(200, getExchangeRates(), "Exchange rates retrieved with fallback")
        );
    }
});

export default router;
