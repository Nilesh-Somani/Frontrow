import express from "express";
import { translateBatch, translateText } from "../services/translation.service.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { ApiError } from "../utils/ApiError.js";
import { optionalAuth } from "../middleware/optionalAuth.middleware.js";
import { createRateLimiter, getClientIp } from "../middleware/securityGateway.middleware.js";

const router = express.Router();

const translationProxyLimiter = createRateLimiter({
    keyPrefix: "translation_proxy",
    windowSeconds: 60,
    maxLimit: 20,
    blockSeconds: 120,
    getKey: (req) => `translation:${req.user?._id ? `user:${req.user._id}` : `ip:${getClientIp(req)}`}`,
    customMessage: "Translation request rate limit exceeded. Please wait before translating more content.",
});

/**
 * POST /api/translations/translate
 * Translates a single text string or array of strings into targetLang.
 */
router.post("/translate", optionalAuth, translationProxyLimiter, async (req, res, next) => {
    try {
        const { text, texts, targetLang = "en", sourceLang = "en" } = req.body || {};
        if (!targetLang || typeof targetLang !== "string") {
            throw new ApiError(400, "targetLang is required");
        }

        if (Array.isArray(texts)) {
            const limited = texts.slice(0, 30);
            const translated = await Promise.all(
                limited.map((item) => translateText(String(item ?? "").slice(0, 500), targetLang, sourceLang))
            );
            return res.status(200).json(
                new ApiResponse(200, { translations: translated, targetLang }, "Translated successfully")
            );
        }

        const single = await translateText(String(text ?? "").slice(0, 1000), targetLang, sourceLang);
        return res.status(200).json(
            new ApiResponse(200, { translation: single, targetLang }, "Translated successfully")
        );
    } catch (error) {
        next(error);
    }
});

/**
 * GET /api/translations/bundle/:lang
 * Convenience route returning dynamic translations for optional query or baseline English keys.
 */
router.get("/bundle/:lang", async (req, res, next) => {
    try {
        const targetLang = req.params.lang || "en";
        return res.status(200).json(
            new ApiResponse(
                200,
                {
                    targetLang,
                    mode: "dynamic-api",
                    providers: [
                        ...(process.env.LIBRETRANSLATE_URL ? ["libretranslate"] : []),
                        "mymemory",
                        "lingva",
                    ],
                },
                "Translation provider metadata retrieved"
            )
        );
    } catch (error) {
        next(error);
    }
});

/**
 * POST /api/translations/bundle
 * Translates a dictionary of { [i18nKey]: englishText } into targetLang.
 */
router.post("/bundle", optionalAuth, translationProxyLimiter, async (req, res, next) => {
    try {
        const { keys = {}, targetLang = "en", sourceLang = "en" } = req.body || {};
        if (!keys || typeof keys !== "object" || Array.isArray(keys)) {
            throw new ApiError(400, "keys dictionary is required");
        }
        const boundedEntries = Object.entries(keys).slice(0, 150);
        const boundedKeys = Object.fromEntries(
            boundedEntries.map(([k, v]) => [String(k), String(v ?? "").slice(0, 500)])
        );
        const translations = await translateBatch(boundedKeys, targetLang, sourceLang);
        return res.status(200).json(
            new ApiResponse(200, { translations, targetLang }, "Translation bundle generated")
        );
    } catch (error) {
        next(error);
    }
});

export default router;
