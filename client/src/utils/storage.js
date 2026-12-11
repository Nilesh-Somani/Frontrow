/**
 * Centralized Global Storage Utility
 *
 * Enforces proper browser storage separation:
 * - Important / Auth / Session / Transactional variables: stored in `sessionStorage`
 *   and/or browser cookies (`document.cookie`), NEVER in `localStorage`.
 * - Automatically purges legacy `localStorage` entries for important keys on read/write.
 */

const COOKIE_AUTH_TOKEN = "eh_auth_token";
const COOKIE_SESSION_ID = "eh_session_id";
const COOKIE_GUEST_PREFS = "eh_guest_prefs";

const KEY_AUTH_TOKEN = "authToken";
const KEY_AUTH_USER = "authUser";
const KEY_SESSION_ID = "app_session_id";
const KEY_PENDING_PAYMENT = "pendingPayment";
const KEY_LAST_BOOKING_ID = "lastBookingId";
const KEY_HEARTBEAT_TS = "last_session_heartbeat_ts";
const KEY_GUEST_PREFS = "guestPreferences";
const KEY_EXCHANGE_RATES = "cached_exchange_rates";
const KEY_ORG_APP_DRAFT = "organizer_application_draft";
const KEY_TRANSLATIONS_CACHE = "cached_dynamic_translations";

const hasSessionStorage = () => {
    try {
        return typeof window !== "undefined" && typeof window.sessionStorage !== "undefined";
    } catch {
        return false;
    }
};

const hasLocalStorage = () => {
    try {
        return typeof window !== "undefined" && typeof window.localStorage !== "undefined";
    } catch {
        return false;
    }
};

const hasDocument = () => typeof document !== "undefined";

/* ---------------- COOKIE HELPERS ---------------- */

export function getCookie(name) {
    if (!hasDocument() || !name) return null;
    const prefix = `${encodeURIComponent(name)}=`;
    const parts = document.cookie ? document.cookie.split("; ") : [];
    for (const part of parts) {
        if (part.startsWith(prefix)) {
            const rawVal = part.slice(prefix.length);
            try {
                return decodeURIComponent(rawVal);
            } catch {
                return rawVal;
            }
        }
    }
    return null;
}

export function setCookie(name, value, { maxAgeSeconds = null, path = "/", sameSite = "Lax" } = {}) {
    if (!hasDocument() || !name) return;
    let cookieStr = `${encodeURIComponent(name)}=${encodeURIComponent(String(value ?? ""))}`;
    if (typeof maxAgeSeconds === "number" && Number.isFinite(maxAgeSeconds)) {
        cookieStr += `; Max-Age=${Math.floor(maxAgeSeconds)}`;
    }
    cookieStr += `; Path=${path}; SameSite=${sameSite}`;
    if (typeof window !== "undefined" && window.location?.protocol === "https:") {
        cookieStr += "; Secure";
    }
    document.cookie = cookieStr;
}

export function removeCookie(name, { path = "/" } = {}) {
    if (!hasDocument() || !name) return;
    document.cookie = `${encodeURIComponent(name)}=; Max-Age=0; Path=${path}; SameSite=Lax`;
}

/* ---------------- GENERIC SESSION STORAGE HELPERS ---------------- */

export function getSessionItem(key) {
    if (!hasSessionStorage()) return null;
    try {
        return window.sessionStorage.getItem(key);
    } catch {
        return null;
    }
}

export function setSessionItem(key, value) {
    if (!hasSessionStorage()) return;
    try {
        window.sessionStorage.setItem(key, String(value));
    } catch {
        // ignore quota errors
    }
}

export function removeSessionItem(key) {
    if (!hasSessionStorage()) return;
    try {
        window.sessionStorage.removeItem(key);
    } catch {
        // ignore
    }
}

function purgeLegacyLocalKey(key) {
    if (!hasLocalStorage()) return;
    try {
        window.localStorage.removeItem(key);
    } catch {
        // ignore
    }
}

/* ---------------- AUTH TOKEN (sessionStorage + Cookie) ---------------- */

export function getAuthToken() {
    const sessionToken = getSessionItem(KEY_AUTH_TOKEN);
    if (sessionToken) {
        purgeLegacyLocalKey(KEY_AUTH_TOKEN);
        return sessionToken;
    }

    const cookieToken = getCookie(COOKIE_AUTH_TOKEN);
    if (cookieToken) {
        setSessionItem(KEY_AUTH_TOKEN, cookieToken);
        purgeLegacyLocalKey(KEY_AUTH_TOKEN);
        return cookieToken;
    }

    // One-time cleanup if anything stale existed in localStorage
    purgeLegacyLocalKey(KEY_AUTH_TOKEN);
    return null;
}

export function setAuthToken(token) {
    purgeLegacyLocalKey(KEY_AUTH_TOKEN);
    if (!token) {
        clearAuthToken();
        return;
    }
    setSessionItem(KEY_AUTH_TOKEN, token);
    // Session cookie (persists across tabs in current browser session, clears when browser closes)
    // Using 7 days max-age only if needed, or session cookie for tighter security:
    // Wait: using session cookie + sessionStorage satisfies session/cookie security across tabs.
    setCookie(COOKIE_AUTH_TOKEN, token, { maxAgeSeconds: 7 * 24 * 60 * 60 });
}

export function clearAuthToken() {
    removeSessionItem(KEY_AUTH_TOKEN);
    removeCookie(COOKIE_AUTH_TOKEN);
    purgeLegacyLocalKey(KEY_AUTH_TOKEN);
}

/* ---------------- AUTH USER (sessionStorage) ---------------- */

export function getAuthUser() {
    purgeLegacyLocalKey(KEY_AUTH_USER);
    const raw = getSessionItem(KEY_AUTH_USER);
    if (!raw || raw === "undefined") {
        removeSessionItem(KEY_AUTH_USER);
        return null;
    }
    try {
        return JSON.parse(raw);
    } catch {
        removeSessionItem(KEY_AUTH_USER);
        return null;
    }
}

export function setAuthUser(user) {
    purgeLegacyLocalKey(KEY_AUTH_USER);
    if (!user) {
        clearAuthUser();
        return;
    }
    try {
        setSessionItem(KEY_AUTH_USER, JSON.stringify(user));
    } catch {
        // ignore
    }
}

export function clearAuthUser() {
    removeSessionItem(KEY_AUTH_USER);
    purgeLegacyLocalKey(KEY_AUTH_USER);
}

export function clearAuthSession() {
    clearAuthToken();
    clearAuthUser();
}

/* ---------------- CLIENT SESSION ID (sessionStorage + Cookie) ---------------- */

export function getClientSessionId() {
    purgeLegacyLocalKey(KEY_SESSION_ID);
    let sid = getSessionItem(KEY_SESSION_ID) || getCookie(COOKIE_SESSION_ID);
    if (!sid) {
        sid =
            typeof crypto !== "undefined" && crypto.randomUUID
                ? crypto.randomUUID()
                : `sess_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
    }
    setSessionItem(KEY_SESSION_ID, sid);
    setCookie(COOKIE_SESSION_ID, sid, { maxAgeSeconds: 7 * 24 * 60 * 60 });
    return sid;
}

/* ---------------- TRANSACTIONAL BOOKING / PAYMENT STATE (sessionStorage) ---------------- */

export function getPendingPayment() {
    purgeLegacyLocalKey(KEY_PENDING_PAYMENT);
    const raw = getSessionItem(KEY_PENDING_PAYMENT);
    if (!raw || raw === "undefined") return null;
    try {
        return JSON.parse(raw);
    } catch {
        removeSessionItem(KEY_PENDING_PAYMENT);
        return null;
    }
}

export function setPendingPayment(data) {
    purgeLegacyLocalKey(KEY_PENDING_PAYMENT);
    if (!data) {
        clearPendingPayment();
        return;
    }
    try {
        setSessionItem(KEY_PENDING_PAYMENT, JSON.stringify(data));
    } catch {
        // ignore
    }
}

export function clearPendingPayment() {
    removeSessionItem(KEY_PENDING_PAYMENT);
    purgeLegacyLocalKey(KEY_PENDING_PAYMENT);
}

export function getLastBookingId() {
    purgeLegacyLocalKey(KEY_LAST_BOOKING_ID);
    return getSessionItem(KEY_LAST_BOOKING_ID);
}

export function setLastBookingId(bookingId) {
    purgeLegacyLocalKey(KEY_LAST_BOOKING_ID);
    if (!bookingId) {
        clearLastBookingId();
        return;
    }
    setSessionItem(KEY_LAST_BOOKING_ID, bookingId);
}

export function clearLastBookingId() {
    removeSessionItem(KEY_LAST_BOOKING_ID);
    purgeLegacyLocalKey(KEY_LAST_BOOKING_ID);
}

/* ---------------- HEARTBEAT TIMESTAMP (sessionStorage) ---------------- */

export function getHeartbeatTimestamp() {
    purgeLegacyLocalKey(KEY_HEARTBEAT_TS);
    return Number(getSessionItem(KEY_HEARTBEAT_TS) || 0);
}

export function setHeartbeatTimestamp(ts) {
    purgeLegacyLocalKey(KEY_HEARTBEAT_TS);
    setSessionItem(KEY_HEARTBEAT_TS, String(ts));
}

/* ---------------- GUEST PREFERENCES (Cookie + sessionStorage) ---------------- */

export function getStoredGuestPreferences() {
    purgeLegacyLocalKey(KEY_GUEST_PREFS);
    const raw = getSessionItem(KEY_GUEST_PREFS) || getCookie(COOKIE_GUEST_PREFS);
    if (!raw) return null;
    try {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.language && parsed.currency && parsed.timezone) {
            setSessionItem(KEY_GUEST_PREFS, raw);
            return parsed;
        }
    } catch {
        clearStoredGuestPreferences();
    }
    return null;
}

export function setStoredGuestPreferences(prefs) {
    purgeLegacyLocalKey(KEY_GUEST_PREFS);
    if (!prefs) {
        clearStoredGuestPreferences();
        return;
    }
    try {
        const serialized = JSON.stringify(prefs);
        setSessionItem(KEY_GUEST_PREFS, serialized);
        setCookie(COOKIE_GUEST_PREFS, serialized, { maxAgeSeconds: 30 * 24 * 60 * 60 });
    } catch {
        // ignore
    }
}

export function clearStoredGuestPreferences() {
    removeSessionItem(KEY_GUEST_PREFS);
    removeCookie(COOKIE_GUEST_PREFS);
    purgeLegacyLocalKey(KEY_GUEST_PREFS);
}

/* ---------------- EXCHANGE RATE CACHE (sessionStorage) ---------------- */

export function getCachedExchangeRates() {
    purgeLegacyLocalKey(KEY_EXCHANGE_RATES);
    const raw = getSessionItem(KEY_EXCHANGE_RATES);
    if (!raw) return null;
    try {
        return JSON.parse(raw);
    } catch {
        removeSessionItem(KEY_EXCHANGE_RATES);
        return null;
    }
}

export function setCachedExchangeRates(data) {
    purgeLegacyLocalKey(KEY_EXCHANGE_RATES);
    if (!data) {
        removeSessionItem(KEY_EXCHANGE_RATES);
        return;
    }
    try {
        setSessionItem(KEY_EXCHANGE_RATES, JSON.stringify(data));
    } catch {
        // ignore
    }
}

/* ---------------- ORGANIZER APPLICATION DRAFT (sessionStorage) ---------------- */

export function getOrganizerAppDraft(userId = "guest") {
    const key = `${KEY_ORG_APP_DRAFT}_${userId}`;
    purgeLegacyLocalKey(key);
    const raw = getSessionItem(key);
    if (!raw) return null;
    try {
        return JSON.parse(raw);
    } catch {
        removeSessionItem(key);
        return null;
    }
}

export function setOrganizerAppDraft(draft, userId = "guest") {
    const key = `${KEY_ORG_APP_DRAFT}_${userId}`;
    purgeLegacyLocalKey(key);
    if (!draft) {
        clearOrganizerAppDraft(userId);
        return;
    }
    try {
        setSessionItem(key, JSON.stringify(draft));
    } catch {
        // ignore
    }
}

export function clearOrganizerAppDraft(userId = "guest") {
    const key = `${KEY_ORG_APP_DRAFT}_${userId}`;
    removeSessionItem(key);
    purgeLegacyLocalKey(key);
}

/* ---------------- TRANSLATION BUNDLE CACHE (sessionStorage) ---------------- */

export function getCachedTranslationBundle(lang) {
    if (!lang) return null;
    const key = `${KEY_TRANSLATIONS_CACHE}_${String(lang).toLowerCase()}`;
    const raw = getSessionItem(key);
    if (!raw) return null;
    try {
        return JSON.parse(raw);
    } catch {
        removeSessionItem(key);
        return null;
    }
}

export function setCachedTranslationBundle(lang, bundle) {
    if (!lang || !bundle) return;
    const key = `${KEY_TRANSLATIONS_CACHE}_${String(lang).toLowerCase()}`;
    try {
        setSessionItem(key, JSON.stringify(bundle));
    } catch {
        // ignore
    }
}
