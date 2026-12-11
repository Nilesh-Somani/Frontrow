import axios from "axios";
import {
    getAuthToken,
    getClientSessionId as getStoredSessionId,
    clearAuthSession,
} from "../utils/storage.js";

const rawEnvApiUrl =
    typeof import.meta !== "undefined" && import.meta.env?.VITE_API_URL
        ? String(import.meta.env.VITE_API_URL)
        : "";
const isProd = typeof import.meta !== "undefined" && Boolean(import.meta.env?.PROD);
const fallbackOrigin =
    isProd && typeof window !== "undefined" && window.location?.origin
        ? window.location.origin
        : "http://localhost:5000";

const API_BASE_URL = (rawEnvApiUrl || fallbackOrigin)
    .trim()
    .replace(/\/+$/, "")
    .replace(/\/api$/i, "")
    .replace(/\/+$/, "");

export { API_BASE_URL };

let unauthorizedHandler = null;

export const registerUnauthorizedHandler = (handler) => {
    unauthorizedHandler = typeof handler === "function" ? handler : null;
};

const instance = axios.create({
    baseURL: `${API_BASE_URL}/api`,
    withCredentials: true,
});

export const getClientSessionId = () => getStoredSessionId();

instance.interceptors.request.use(
    (config) => {
        const token = getAuthToken();
        if (token) {
            config.headers.Authorization = `Bearer ${token}`;
        }
        const sid = getClientSessionId();
        if (sid) {
            config.headers["x-session-id"] = sid;
        }
        return config;
    },
    (error) => Promise.reject(error)
);

instance.interceptors.response.use(
    (response) => response,
    (error) => {
        if (error.response?.status === 429) {
            const retryHeader = error.response.headers?.["retry-after"];
            const retryBody = error.response.data?.retryAfter;
            const retrySeconds = retryHeader || retryBody;
            if (retrySeconds) {
                const friendlyMsg = `Too many requests. Please try again in approximately ${retrySeconds} seconds.`;
                error.message = friendlyMsg;
                if (error.response.data && typeof error.response.data === "object") {
                    error.response.data.message = friendlyMsg;
                }
            }
        }

        if (error.response?.status === 401) {
            clearAuthSession();
            if (unauthorizedHandler) {
                try {
                    unauthorizedHandler();
                } catch {
                    // Ignore store cleanup errors during redirect
                }
            }
            const protectedPaths = [
                "/booking",
                "/my-bookings",
                "/organizer-application",
                "/attendees",
                "/verify-ticket",
                "/dashboard",
                "/analytics",
                "/profile",
                "/settings",
                "/mybookings",
                "/admin",
                "/create-event",
            ];
            if (
                typeof window !== "undefined" &&
                protectedPaths.some((p) => window.location.pathname.startsWith(p))
            ) {
                window.location.href = "/auth";
            }
        }
        return Promise.reject(error);
    }
);

export default instance;
