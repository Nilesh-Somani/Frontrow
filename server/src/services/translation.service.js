/**
 * Live Translation Service
 * Translates UI strings and dynamic event content using dynamic Translation APIs
 * (LibreTranslate / MyMemory primary + Lingva fallback) with in-memory TTL caching.
 */

import { ProviderCircuitBreaker } from "../utils/circuitBreaker.js";

const translationCache = new Map();
const CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
const MAX_CACHE_ENTRIES = 10000;
const translationCircuitBreaker = new ProviderCircuitBreaker({
    failureThreshold: 3,
    cooldownMs: 3 * 60 * 1000,
    rateLimitCooldownMs: 10 * 60 * 1000,
});

function normalizeLang(lang = "en") {
    const clean = String(lang || "en").trim().toLowerCase();
    if (clean === "zh") return "zh-CN";
    if (clean === "fil") return "tl";
    return clean.split("-")[0] || "en";
}

function getCached(cacheKey) {
    const hit = translationCache.get(cacheKey);
    if (!hit) return null;
    if (Date.now() - hit.ts > CACHE_TTL_MS) {
        translationCache.delete(cacheKey);
        return null;
    }
    return hit.value;
}

function setCached(cacheKey, value) {
    if (translationCache.size >= MAX_CACHE_ENTRIES) {
        const oldestKey = translationCache.keys().next().value;
        if (oldestKey) translationCache.delete(oldestKey);
    }
    translationCache.set(cacheKey, { value, ts: Date.now() });
}

async function fetchWithTimeout(url, timeoutMs = 4500, fetchOptions = {}) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
        const res = await fetch(url, { ...fetchOptions, signal: controller.signal });
        if (!res.ok) {
            const err = new Error(`HTTP ${res.status}`);
            err.status = res.status;
            throw err;
        }
        return await res.json();
    } finally {
        clearTimeout(timer);
    }
}

export async function translateText(text, targetLang = "en", sourceLang = "en") {
    const raw = String(text ?? "");
    const trimmed = raw.trim();
    const src = normalizeLang(sourceLang);
    const tgt = normalizeLang(targetLang);

    if (!trimmed || src === tgt) return raw;

    const cacheKey = `${src}|${tgt}|${trimmed}`;
    const cached = getCached(cacheKey);
    if (cached !== null) return cached;

    // 1. Configurable LibreTranslate endpoint (if configured via LIBRETRANSLATE_URL)
    if (process.env.LIBRETRANSLATE_URL && !translationCircuitBreaker.isOpen("libretranslate")) {
        try {
            const endpoint = `${String(process.env.LIBRETRANSLATE_URL).replace(/\/+$/, "")}/translate`;
            const data = await fetchWithTimeout(endpoint, 5000, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    q: trimmed.slice(0, 1000),
                    source: src,
                    target: tgt.split("-")[0],
                    format: "text",
                    ...(process.env.LIBRETRANSLATE_API_KEY
                        ? { api_key: process.env.LIBRETRANSLATE_API_KEY }
                        : {}),
                }),
            });
            if (data?.translatedText && typeof data.translatedText === "string") {
                translationCircuitBreaker.recordSuccess("libretranslate");
                setCached(cacheKey, data.translatedText);
                return data.translatedText;
            }
            translationCircuitBreaker.recordFailure("libretranslate");
        } catch (err) {
            translationCircuitBreaker.recordFailure("libretranslate", err?.status);
        }
    }

    // 2. Primary Public API: MyMemory Translation API
    if (!translationCircuitBreaker.isOpen("mymemory")) {
        try {
            const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(
                trimmed.slice(0, 500)
            )}&langpair=${encodeURIComponent(`${src}|${tgt}`)}`;
            const data = await fetchWithTimeout(url);
            const translated = data?.responseData?.translatedText;
            if (
                data?.responseStatus === 200 &&
                translated &&
                typeof translated === "string" &&
                !translated.toUpperCase().includes("MYMEMORY WARNING")
            ) {
                translationCircuitBreaker.recordSuccess("mymemory");
                setCached(cacheKey, translated);
                return translated;
            }
            const status = data?.responseStatus === 429 ? 429 : null;
            translationCircuitBreaker.recordFailure("mymemory", status);
        } catch (err) {
            translationCircuitBreaker.recordFailure("mymemory", err?.status);
        }
    }

    // 3. Secondary Public API: Lingva Translate
    if (!translationCircuitBreaker.isOpen("lingva")) {
        try {
            const url = `https://lingva.ml/api/v1/${encodeURIComponent(src)}/${encodeURIComponent(
                tgt
            )}/${encodeURIComponent(trimmed.slice(0, 500))}`;
            const data = await fetchWithTimeout(url);
            if (data?.translation && typeof data.translation === "string") {
                translationCircuitBreaker.recordSuccess("lingva");
                setCached(cacheKey, data.translation);
                return data.translation;
            }
            translationCircuitBreaker.recordFailure("lingva");
        } catch (err) {
            translationCircuitBreaker.recordFailure("lingva", err?.status);
        }
    }

    return raw;
}

export async function translateBatch(entries = {}, targetLang = "en", sourceLang = "en") {
    const tgt = normalizeLang(targetLang);
    const src = normalizeLang(sourceLang);
    if (src === tgt) return entries;

    const result = {};
    const pairs = Object.entries(entries || {}).slice(0, 300);

    // Concurrency-limited batching (8 at a time) across all bundle entries
    const chunkSize = 8;
    for (let i = 0; i < pairs.length; i += chunkSize) {
        const chunk = pairs.slice(i, i + chunkSize);
        const translatedChunk = await Promise.all(
            chunk.map(async ([k, val]) => [k, await translateText(val, tgt, src)])
        );
        for (const [k, translated] of translatedChunk) {
            result[k] = translated;
        }
    }
    return result;
}
