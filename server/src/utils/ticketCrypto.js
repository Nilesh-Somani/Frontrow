import crypto from "crypto";

const TOKEN_PREFIX = "EH1";
const TOKEN_AAD = Buffer.from("eventhub-ticket-v1", "utf8");

function getEncryptionKey() {
    const rawSecret = process.env.TICKET_QR_SECRET || process.env.JWT_SECRET;
    if (!rawSecret) {
        if (process.env.NODE_ENV === "production") {
            throw new Error("TICKET_QR_SECRET or JWT_SECRET must be configured in production");
        }
        return crypto.createHash("sha256").update("eventhub-ticket-qr-dev-secret-v1").digest();
    }
    return crypto.createHash("sha256").update(String(rawSecret)).digest();
}

/**
 * Generates a short human-readable ticket serial code from a booking ID.
 */
export function generateTicketCode(bookingId) {
    const raw = String(bookingId || "").replace(/[^a-fA-F0-9]/g, "");
    const tail = raw.slice(-6).toUpperCase() || crypto.randomBytes(3).toString("hex").toUpperCase();
    return `EH-${tail}`;
}

/**
 * Builds canonical compact ticket claims to encrypt inside QR code.
 */
export function buildTicketQrPayload(booking, event = null) {
    const first = booking?.attendee?.first_name || "";
    const last = booking?.attendee?.last_name || "";
    const attName = `${first} ${last}`.trim() || "Attendee";

    return {
        v: 1,
        bid: String(booking._id),
        eid: String(booking.event?._id || booking.event || event?._id || ""),
        oid: String(booking.organizer?._id || booking.organizer || event?.organizer || ""),
        uid: String(booking.user?._id || booking.user || ""),
        tkt: booking.ticket?.name || "Standard",
        qty: Number(booking.ticket?.quantity || 1),
        mode: booking.attendanceMode || event?.location?.mode || "physical",
        att: attName,
        code: booking.ticketCode || generateTicketCode(booking._id),
        iat: Date.now(),
    };
}

/**
 * Encrypts a ticket payload using AES-256-GCM into a compact URL-safe token:
 * `EH1.<iv_b64url>.<authTag_b64url>.<ciphertext_b64url>`
 */
export function encryptTicketPayload(payload) {
    const key = getEncryptionKey();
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
 * Decrypts and authenticates an `EH1.<iv>.<tag>.<ct>` QR ticket token.
 * Rejects tampered, malformed, or wrong-key tokens.
 */
export function decryptTicketToken(token) {
    if (!token || typeof token !== "string") {
        return { valid: false, error: "Empty or invalid QR token" };
    }

    const trimmed = token.trim();
    const parts = trimmed.split(".");
    if (parts.length !== 4 || parts[0] !== TOKEN_PREFIX) {
        return { valid: false, error: "Unrecognized ticket token format" };
    }

    try {
        const key = getEncryptionKey();
        const iv = Buffer.from(parts[1], "base64url");
        const authTag = Buffer.from(parts[2], "base64url");
        const ciphertext = Buffer.from(parts[3], "base64url");

        if (iv.length !== 12 || authTag.length !== 16 || ciphertext.length === 0) {
            return { valid: false, error: "Corrupted ticket encryption envelope" };
        }

        const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
        decipher.setAAD(TOKEN_AAD);
        decipher.setAuthTag(authTag);

        const decryptedBuf = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
        const payload = JSON.parse(decryptedBuf.toString("utf8"));

        if (!payload || !payload.bid || !payload.eid) {
            return { valid: false, error: "Ticket payload missing required claims" };
        }

        return { valid: true, payload };
    } catch {
        return { valid: false, error: "Failed to decrypt or authenticate ticket QR" };
    }
}

function toLocalDateKey(dateInput, timeZone = "Asia/Kolkata") {
    if (!dateInput) return null;
    const d = new Date(dateInput);
    if (isNaN(d.getTime())) return null;

    try {
        return new Intl.DateTimeFormat("en-CA", {
            timeZone: timeZone || "UTC",
            year: "numeric",
            month: "2-digit",
            day: "2-digit",
        }).format(d);
    } catch {
        return new Intl.DateTimeFormat("en-CA", {
            timeZone: "UTC",
            year: "numeric",
            month: "2-digit",
            day: "2-digit",
        }).format(d);
    }
}

/**
 * Determines if `referenceDate` falls on the event's active day(s) in the event's timezone.
 */
export function isEventDayActive(event, referenceDate = new Date()) {
    if (!event) {
        return { isEventDay: false, todayLocal: null, startLocal: null, endLocal: null, timeZone: "UTC" };
    }

    const timeZone = event.timezone || "Asia/Kolkata";
    const startInput = event.startsAt || event.date;
    const startLocal = toLocalDateKey(startInput, timeZone);

    let endInput = event.endsAt;
    if (!endInput && startInput) {
        const startMs = new Date(startInput).getTime();
        const durHrs = Number(event.durationHours) > 0 ? Number(event.durationHours) : 2;
        if (!isNaN(startMs)) {
            endInput = new Date(startMs + durHrs * 3600 * 1000);
        }
    }
    const endLocal = toLocalDateKey(endInput || startInput, timeZone) || startLocal;
    const todayLocal = toLocalDateKey(referenceDate, timeZone);

    const isEventDay = Boolean(
        todayLocal &&
        startLocal &&
        todayLocal >= startLocal &&
        todayLocal <= endLocal
    );

    return {
        isEventDay,
        todayLocal,
        startLocal,
        endLocal,
        timeZone,
    };
}
