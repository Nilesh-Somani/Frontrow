import crypto from "crypto";

const TOKEN_PREFIX = "EB1";
const TOKEN_AAD = Buffer.from("eventhub-billing-v1", "utf8");

function getBillingKey() {
    const rawSecret = process.env.BILLING_SECRET || process.env.JWT_SECRET;
    if (!rawSecret) {
        if (process.env.NODE_ENV === "production") {
            throw new Error("BILLING_SECRET or JWT_SECRET must be configured in production");
        }
        return crypto.createHash("sha256").update("eventhub-billing-dev-secret-v1").digest();
    }
    return crypto.createHash("sha256").update(String(rawSecret)).digest();
}

/**
 * Encrypts sensitive payment/account reveal details using AES-256-GCM.
 */
export function encryptBillingDetails(payload) {
    const key = getBillingKey();
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
    cipher.setAAD(TOKEN_AAD);

    const plaintext = Buffer.from(JSON.stringify(payload), "utf8");
    const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()]);
    const authTag = cipher.getAuthTag();

    return [
        TOKEN_PREFIX,
        iv.toString("base64url"),
        authTag.toString("base64url"),
        encrypted.toString("base64url"),
    ].join(".");
}

/**
 * Decrypts AES-256-GCM sensitive payment/account reveal details.
 */
export function decryptBillingDetails(token) {
    if (!token || typeof token !== "string") return null;
    const parts = token.trim().split(".");
    if (parts.length !== 4 || parts[0] !== TOKEN_PREFIX) return null;

    try {
        const key = getBillingKey();
        const iv = Buffer.from(parts[1], "base64url");
        const authTag = Buffer.from(parts[2], "base64url");
        const ciphertext = Buffer.from(parts[3], "base64url");

        if (iv.length !== 12 || authTag.length !== 16 || ciphertext.length === 0) {
            return null;
        }

        const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
        decipher.setAAD(TOKEN_AAD);
        decipher.setAuthTag(authTag);

        const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
        return JSON.parse(decrypted.toString("utf8"));
    } catch {
        return null;
    }
}

/**
 * Validates a payment card number using the Luhn checksum algorithm.
 */
export function isValidLuhn(cardNumber) {
    const digits = String(cardNumber || "").replace(/\D/g, "");
    if (digits.length < 13 || digits.length > 19) return false;

    let sum = 0;
    let shouldDouble = false;
    for (let i = digits.length - 1; i >= 0; i--) {
        let digit = parseInt(digits[i], 10);
        if (shouldDouble) {
            digit *= 2;
            if (digit > 9) digit -= 9;
        }
        sum += digit;
        shouldDouble = !shouldDouble;
    }
    return sum % 10 === 0;
}

/**
 * Detects standard card brand from leading digits.
 */
export function detectCardBrand(cardNumber) {
    const digits = String(cardNumber || "").replace(/\D/g, "");
    if (/^4/.test(digits)) return "Visa";
    if (/^(5[1-5]|2[2-7])/.test(digits)) return "Mastercard";
    if (/^3[47]/.test(digits)) return "American Express";
    if (/^(60|6521|6522|508)/.test(digits)) return "RuPay";
    if (/^6(?:011|5)/.test(digits)) return "Discover";
    return "Card";
}

/**
 * Formats grouped card digits (4-digit blocks) for authenticated reveal.
 */
export function formatCardDisplay(digits) {
    const clean = String(digits || "").replace(/\D/g, "");
    return clean.replace(/(.{4})/g, "$1 ").trim();
}

/**
 * Validates postal / ZIP code format optionally scoped to country.
 */
export function validatePostalCode(zip, country = "") {
    const code = String(zip || "").trim();
    if (!code) {
        return { isValid: false, error: "Postal / ZIP code is required" };
    }

    const c = String(country || "").trim().toLowerCase();
    if (c === "in" || c === "ind" || c === "india") {
        if (!/^\d{6}$/.test(code)) {
            return { isValid: false, error: "Indian PIN code must be exactly 6 digits (e.g. 400001)" };
        }
        return { isValid: true };
    }
    if (c === "us" || c === "usa" || c === "united states" || c === "united states of america") {
        if (!/^\d{5}(-\d{4})?$/.test(code)) {
            return { isValid: false, error: "US ZIP code must be 5 digits or ZIP+4 (e.g. 10001 or 10001-1234)" };
        }
        return { isValid: true };
    }
    if (c === "uk" || c === "gb" || c === "united kingdom" || c === "great britain") {
        if (!/^[A-Za-z]{1,2}\d[A-Za-z\d]?\s?\d[A-Za-z]{2}$/.test(code)) {
            return { isValid: false, error: "UK postcode format is invalid (e.g. SW1A 1AA)" };
        }
        return { isValid: true };
    }
    if (c === "ca" || c === "can" || c === "canada") {
        if (!/^[A-Za-z]\d[A-Za-z][ -]?\d[A-Za-z]\d$/.test(code)) {
            return { isValid: false, error: "Canadian postal code format is invalid (e.g. K1A 0B1)" };
        }
        return { isValid: true };
    }

    if (!/^[A-Za-z0-9][A-Za-z0-9\s-]{2,10}[A-Za-z0-9]$/.test(code)) {
        return { isValid: false, error: "Postal / ZIP code must be 4-12 alphanumeric characters" };
    }
    return { isValid: true };
}
