import express from "express";
import { getExchangeRates, refreshExchangeRates } from "../services/currency.service.js";
import { ApiResponse } from "../utils/ApiResponse.js";

const router = express.Router();

/**
 * GET /api/currency/rates
 * Returns current exchange rates relative to USD with 24h caching and fallback.
 */
router.get("/rates", async (req, res, next) => {
    try {
        const force = req.query.force === "true";
        const ratesData = await refreshExchangeRates(force);
        return res.status(200).json(
            new ApiResponse(200, ratesData, "Exchange rates retrieved successfully")
        );
    } catch (error) {
        // Even on error, return safe cached rates
        return res.status(200).json(
            new ApiResponse(200, getExchangeRates(), "Exchange rates retrieved with fallback")
        );
    }
});

export default router;
