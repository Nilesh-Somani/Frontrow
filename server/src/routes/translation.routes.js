import express from "express";
import { translateBatch, translateText } from "../services/translation.service.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { ApiError } from "../utils/ApiError.js";

const router = express.Router();

/**
 * POST /api/translations/translate
 * Translates a single text string or array of strings into targetLang.
 */
router.post("/translate", async (req, res, next) => {
    try {
        const { text, texts, targetLang = "en", sourceLang = "en" } = req.body || {};
        if (!targetLang || typeof targetLang !== "string") {
            throw new ApiError(400, "targetLang is required");
        }

        if (Array.isArray(texts)) {
            const limited = texts.slice(0, 30);
            const translated = await Promise.all(
                limited.map((item) => translateText(String(item ?? ""), targetLang, sourceLang))
            );
            return res.status(200).json(
                new ApiResponse(200, { translations: translated, targetLang }, "Translated successfully")
            );
        }

        const single = await translateText(String(text ?? ""), targetLang, sourceLang);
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
router.post("/bundle", async (req, res, next) => {
    try {
        const { keys = {}, targetLang = "en", sourceLang = "en" } = req.body || {};
        if (!keys || typeof keys !== "object") {
            throw new ApiError(400, "keys dictionary is required");
        }
        const translations = await translateBatch(keys, targetLang, sourceLang);
        return res.status(200).json(
            new ApiResponse(200, { translations, targetLang }, "Translation bundle generated")
        );
    } catch (error) {
        next(error);
    }
});

export default router;
