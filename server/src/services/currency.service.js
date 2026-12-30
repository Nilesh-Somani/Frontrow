/**
 * Exchange Rate Provider Service
 * Clean abstraction for retrieving, caching, and serving real live exchange rates
 * with multi-provider fallback (open.er-api.com -> frankfurter.app -> baseline)
 * and per-provider cooldown circuit breakers.
 */

import { ProviderCircuitBreaker } from "../utils/circuitBreaker.js";

// Baseline fallback rates relative to USD if network is offline or all remote APIs fail
const FALLBACK_RATES_USD = {
    USD: 1.0,
    EUR: 0.92,
    GBP: 0.79,
    INR: 86.8,
    CAD: 1.36,
    AUD: 1.54,
    JPY: 154.5,
    CHF: 0.91,
    CNY: 7.24,
    AED: 3.67,
    SGD: 1.35,
    NZD: 1.68,
    BRL: 5.65,
    MXN: 19.8,
    KRW: 1380.0,
    SEK: 10.7,
    NOK: 10.9,
    DKK: 6.87,
    ZAR: 18.2,
    RUB: 96.5,
    THB: 36.5,
    IDR: 16100.0,
    MYR: 4.75,
    PHP: 58.2,
    VND: 25400.0,
    PLN: 3.98,
    TRY: 34.2,
    SAR: 3.75,
};

let cachedRates = {
    base: "USD",
    rates: { ...FALLBACK_RATES_USD },
    updatedAt: new Date().toISOString(),
    provider: "fallback",
    isFallback: true,
};

let lastFetchTimestamp = 0;
let lastForceTimestamp = 0;
const CACHE_TTL_MS = 60 * 60 * 1000; // 1 hour live cache
const FORCE_COOLDOWN_MS = 60 * 1000; // 60s minimum interval between forced refreshes
const currencyCircuitBreaker = new ProviderCircuitBreaker({
    failureThreshold: 2,
    cooldownMs: 5 * 60 * 1000,
    rateLimitCooldownMs: 10 * 60 * 1000,
});

async function fetchJsonWithTimeout(url, timeoutMs = 6000) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
    try {
        const response = await fetch(url, { signal: controller.signal });
        if (!response.ok) {
            const err = new Error(`Provider responded with status ${response.status}`);
            err.status = response.status;
            throw err;
        }
        return await response.json();
    } finally {
        clearTimeout(timeoutId);
    }
}

export async function refreshExchangeRates(force = false) {
    const now = Date.now();
    if (!force && now - lastFetchTimestamp < CACHE_TTL_MS && !cachedRates.isFallback) {
        return cachedRates;
    }
    if (force && now - lastForceTimestamp < FORCE_COOLDOWN_MS && !cachedRates.isFallback) {
        return cachedRates;
    }
    if (force) {
        lastForceTimestamp = now;
    }

    // 1. Primary live provider: ExchangeRate-API (160+ currencies, no key required)
    if (!currencyCircuitBreaker.isOpen("open.er-api.com")) {
        try {
            const data = await fetchJsonWithTimeout("https://open.er-api.com/v6/latest/USD");
            if (data && data.result === "success" && data.rates) {
                currencyCircuitBreaker.recordSuccess("open.er-api.com");
                cachedRates = {
                    base: data.base_code || "USD",
                    rates: { ...FALLBACK_RATES_USD, ...data.rates, USD: 1.0 },
                    updatedAt: data.time_last_update_utc || new Date().toISOString(),
                    provider: "open.er-api.com",
                    isFallback: false,
                };
                lastFetchTimestamp = now;
                return cachedRates;
            }
            currencyCircuitBreaker.recordFailure("open.er-api.com");
        } catch (err) {
            currencyCircuitBreaker.recordFailure("open.er-api.com", err?.status);
            console.warn("Primary exchange rate API failed, trying secondary:", err.message);
        }
    }

    // 2. Secondary live provider: Frankfurter (European Central Bank rates)
    if (!currencyCircuitBreaker.isOpen("frankfurter.app")) {
        try {
            const data = await fetchJsonWithTimeout("https://api.frankfurter.app/latest?from=USD");
            if (data && data.rates) {
                currencyCircuitBreaker.recordSuccess("frankfurter.app");
                cachedRates = {
                    base: data.base || "USD",
                    rates: { ...FALLBACK_RATES_USD, ...data.rates, USD: 1.0 },
                    updatedAt: data.date ? new Date(data.date).toISOString() : new Date().toISOString(),
                    provider: "frankfurter.app",
                    isFallback: false,
                };
                lastFetchTimestamp = now;
                return cachedRates;
            }
            currencyCircuitBreaker.recordFailure("frankfurter.app");
        } catch (err) {
            currencyCircuitBreaker.recordFailure("frankfurter.app", err?.status);
            console.warn("Secondary exchange rate API failed, using cached baseline:", err.message);
        }
    }

    return cachedRates;
}

export function getExchangeRates() {
    return cachedRates;
}

export function convertAmount(amount, fromCurrency = "USD", toCurrency = "USD", customRates = null) {
    if (amount === 0 || fromCurrency === toCurrency) return amount;
    const from = String(fromCurrency || "USD").toUpperCase();
    const to = String(toCurrency || "USD").toUpperCase();
    const rates = (customRates && typeof customRates === "object" ? customRates : cachedRates.rates) || {};

    const rateFrom = rates[from];
    const rateTo = rates[to];

    if (!rateFrom || !rateTo) {
        return null; // Cannot reliably convert
    }

    // Convert from -> USD -> to
    const amountInUSD = amount / rateFrom;
    return amountInUSD * rateTo;
}
