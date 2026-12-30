import axios from "axios";
import { ProviderCircuitBreaker } from "../utils/circuitBreaker.js";

const GOOGLE_API_KEY = process.env.GOOGLE_GEOCODING_API_KEY;
const geocodingCircuitBreaker = new ProviderCircuitBreaker({
    failureThreshold: 3,
    cooldownMs: 5 * 60 * 1000,
    rateLimitCooldownMs: 15 * 60 * 1000,
});
let lastNominatimCallMs = 0;
const NOMINATIM_MIN_INTERVAL_MS = 1100;

/**
 * Build a human-readable address string
 */
const buildAddressString = ({ name, address, city, state, country } = {}) => {
    return [name, address, city, state, country].filter(Boolean).join(", ").trim();
};

/**
 * Try Google Geocoding
 * Returns { coordinates: { lat, lng }, accuracy } or null
 */
const geocodeWithGoogle = async (query) => {
    const apiKey = process.env.GOOGLE_GEOCODING_API_KEY || GOOGLE_API_KEY;
    if (!apiKey || geocodingCircuitBreaker.isOpen("google")) return null;

    try {
        const { data } = await axios.get(
            "https://maps.googleapis.com/maps/api/geocode/json",
            {
                params: {
                    address: query,
                    key: apiKey,
                },
                timeout: 5000,
            }
        );

        if (data?.status === "OVER_QUERY_LIMIT" || data?.status === "REQUEST_DENIED") {
            geocodingCircuitBreaker.recordFailure("google", 429);
            return null;
        }

        if (data?.status !== "OK" || !Array.isArray(data?.results) || !data.results.length) {
            geocodingCircuitBreaker.recordSuccess("google");
            return null;
        }

        const first = data.results[0];
        const loc = first?.geometry?.location;
        if (!loc || !Number.isFinite(Number(loc.lat)) || !Number.isFinite(Number(loc.lng))) {
            return null;
        }

        geocodingCircuitBreaker.recordSuccess("google");
        return {
            coordinates: {
                lat: Number(loc.lat),
                lng: Number(loc.lng),
            },
            accuracy: first.partial_match ? "approximate" : "exact",
        };
    } catch (err) {
        geocodingCircuitBreaker.recordFailure("google", err?.response?.status);
        return null;
    }
};

/**
 * Try OpenStreetMap Nominatim Geocoding
 * Returns { coordinates: { lat, lng }, accuracy } or null
 */
const geocodeWithNominatim = async (query) => {
    if (process.env.NODE_ENV === "test") return null;
    if (geocodingCircuitBreaker.isOpen("nominatim")) return null;

    const now = Date.now();
    if (now - lastNominatimCallMs < NOMINATIM_MIN_INTERVAL_MS) {
        return null;
    }
    lastNominatimCallMs = now;

    try {
        const { data } = await axios.get("https://nominatim.openstreetmap.org/search", {
            params: {
                q: query,
                format: "json",
                limit: 1,
            },
            headers: {
                "User-Agent": "Frontrow-EventBooking/1.0",
            },
            timeout: 4000,
        });

        geocodingCircuitBreaker.recordSuccess("nominatim");
        if (!Array.isArray(data) || !data.length) return null;

        const first = data[0];
        const lat = Number(first?.lat);
        const lng = Number(first?.lon);
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;

        return {
            coordinates: { lat, lng },
            accuracy: "approximate",
        };
    } catch (err) {
        geocodingCircuitBreaker.recordFailure("nominatim", err?.response?.status);
        return null;
    }
};

/**
 * MAIN EXPORT
 * Always returns { coordinates: { lat, lng }, accuracy } OR null
 */
export const geocodeLocation = async (locationData) => {
    try {
        if (!locationData || typeof locationData !== "object") return null;
        const query = buildAddressString(locationData);
        if (!query) return null;

        // 1. Google Geocoding first
        const googleResult = await geocodeWithGoogle(query);
        if (googleResult?.coordinates) return googleResult;

        // 2. Nominatim fallback
        const nominatimResult = await geocodeWithNominatim(query);
        if (nominatimResult?.coordinates) return nominatimResult;

        return null;
    } catch (err) {
        console.error("Geocoding failed:", err.message);
        return null;
    }
};
