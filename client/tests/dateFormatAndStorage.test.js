import test from "node:test";
import assert from "node:assert/strict";
import {
    formatDatePartsByPattern,
    formatDisplayDate,
    setActiveDateFormat,
    getActiveDateFormat,
    SUPPORTED_DATE_FORMATS,
} from "../src/utils/dateUtils.js";
import {
    formatDate,
    formatDateTimeInTimezone,
    formatEventSchedule,
} from "../src/utils/timezone.js";
import {
    COMPREHENSIVE_DATE_FORMATS,
    detectGuestPreferences,
} from "../src/utils/preferenceDatasets.js";
import {
    getAuthToken,
    setAuthToken,
    clearAuthSession,
    getAuthUser,
    setAuthUser,
    getPendingPayment,
    setPendingPayment,
    clearPendingPayment,
    getLastBookingId,
    setLastBookingId,
    getClientSessionId,
} from "../src/utils/storage.js";

test("Date Formatting: All 7 user date formats format consistently across dateUtils and timezone helpers", () => {
    const sampleDate = "2026-12-07T10:30:00.000Z"; // Dec 7, 2026 in UTC & IST
    assert.equal(SUPPORTED_DATE_FORMATS.length, 7);
    assert.equal(COMPREHENSIVE_DATE_FORMATS.length, 7);

    assert.equal(formatDatePartsByPattern({ year: 2026, month: 11, day: 7 }, "DD/MM/YYYY"), "07/12/2026");
    assert.equal(formatDatePartsByPattern({ year: 2026, month: 11, day: 7 }, "MM/DD/YYYY"), "12/07/2026");
    assert.equal(formatDatePartsByPattern({ year: 2026, month: 11, day: 7 }, "YYYY-MM-DD"), "2026-12-07");
    assert.equal(formatDatePartsByPattern({ year: 2026, month: 11, day: 7 }, "DD-MM-YYYY"), "07-12-2026");
    assert.equal(formatDatePartsByPattern({ year: 2026, month: 11, day: 7 }, "MMM D, YYYY"), "Dec 7, 2026");
    assert.equal(formatDatePartsByPattern({ year: 2026, month: 11, day: 7 }, "D MMM YYYY"), "7 Dec 2026");
    assert.equal(formatDatePartsByPattern({ year: 2026, month: 11, day: 7 }, "MMMM D, YYYY"), "December 7, 2026");

    setActiveDateFormat("DD/MM/YYYY");
    assert.equal(getActiveDateFormat(), "DD/MM/YYYY");
    assert.equal(formatDisplayDate("2026-12-07"), "07/12/2026");
    assert.equal(formatDate(sampleDate, "Asia/Kolkata", "en-US"), "07/12/2026");

    const dt = formatDateTimeInTimezone(sampleDate, "Asia/Kolkata", { dateFormat: "YYYY-MM-DD" }, "en-US");
    assert.ok(dt.startsWith("2026-12-07,"), `Expected YYYY-MM-DD prefix, got ${dt}`);

    const sched = formatEventSchedule(
        { startsAt: sampleDate, timezone: "Asia/Kolkata" },
        "Asia/Kolkata",
        "en-US",
        false,
        "MM/DD/YYYY"
    );
    assert.equal(sched.dateStr, "12/07/2026");

    // Restore default
    setActiveDateFormat("MMM D, YYYY");
    assert.ok(detectGuestPreferences().dateFormat);
});

test("Storage Utility: Stores important variables in sessionStorage/cookies and never localStorage", () => {
    const createMemoryStorage = () => {
        const store = new Map();
        return {
            getItem: (k) => (store.has(k) ? store.get(k) : null),
            setItem: (k, v) => store.set(k, String(v)),
            removeItem: (k) => store.delete(k),
            _raw: store,
        };
    };

    const mockSession = createMemoryStorage();
    const mockLocal = createMemoryStorage();
    mockLocal.setItem("authToken", "stale_local_token");
    mockLocal.setItem("authUser", JSON.stringify({ _id: "stale" }));

    let cookieJar = "";
    const prevWindow = globalThis.window;
    const prevDocument = globalThis.document;

    globalThis.window = {
        sessionStorage: mockSession,
        localStorage: mockLocal,
        location: { protocol: "http:" },
    };
    globalThis.document = {
        get cookie() {
            return cookieJar;
        },
        set cookie(str) {
            const [nv] = str.split(";");
            const eqIdx = nv.indexOf("=");
            const key = nv.slice(0, eqIdx).trim();
            const val = nv.slice(eqIdx + 1);
            const parts = cookieJar ? cookieJar.split("; ").filter(Boolean) : [];
            const filtered = parts.filter((p) => !p.startsWith(`${key}=`));
            if (!str.includes("Max-Age=0")) {
                filtered.push(`${key}=${val}`);
            }
            cookieJar = filtered.join("; ");
        },
    };

    try {
        setAuthToken("jwt_secure_123");
        setAuthUser({ _id: "u1", role: "user" });
        setPendingPayment({ orderId: "ord_1" });
        setLastBookingId("bk_1");
        const sid = getClientSessionId();

        assert.equal(getAuthToken(), "jwt_secure_123");
        assert.deepEqual(getAuthUser(), { _id: "u1", role: "user" });
        assert.deepEqual(getPendingPayment(), { orderId: "ord_1" });
        assert.equal(getLastBookingId(), "bk_1");
        assert.ok(sid);

        // Verify localStorage has ZERO important variables and stale ones were purged
        assert.equal(mockLocal._raw.size, 0, "localStorage must remain empty for important variables");
        assert.ok(cookieJar.includes("eh_auth_token=jwt_secure_123"), "authToken must be mirrored in cookie");

        clearPendingPayment();
        assert.equal(getPendingPayment(), null);

        clearAuthSession();
        assert.equal(getAuthToken(), null);
        assert.equal(getAuthUser(), null);
    } finally {
        globalThis.window = prevWindow;
        globalThis.document = prevDocument;
    }
});
