import Razorpay from "razorpay";

const isUsableKey = (key) =>
    Boolean(key && typeof key === "string" && key.trim() && !key.includes("placeholder") && !key.includes("your_razorpay"));

/**
 * Resolves credentials for either Razorpay Test Mode (`test`) or Live Mode (`live`).
 * Supports dedicated env pairs (`RAZORPAY_TEST_KEY_ID`/`RAZORPAY_TEST_KEY_SECRET` and
 * `RAZORPAY_LIVE_KEY_ID`/`RAZORPAY_LIVE_KEY_SECRET`) as well as generic
 * `RAZORPAY_KEY_ID`/`RAZORPAY_KEY_SECRET` inferred by key prefix (`rzp_test_` vs `rzp_live_`).
 */
export function resolveRazorpayCredentials(requestedMode) {
    const genericKeyId = (process.env.RAZORPAY_KEY_ID || "").trim();
    const genericSecret = (process.env.RAZORPAY_KEY_SECRET || "").trim();

    const envDefaultMode =
        (process.env.RAZORPAY_MODE || (genericKeyId.startsWith("rzp_live_") ? "live" : "test"))
            .toLowerCase() === "live"
            ? "live"
            : "test";

    const testKeyId = (
        process.env.RAZORPAY_TEST_KEY_ID ||
        (genericKeyId && !genericKeyId.startsWith("rzp_live_") ? genericKeyId : "")
    ).trim();
    const testKeySecret = (
        process.env.RAZORPAY_TEST_KEY_SECRET ||
        (genericKeyId && !genericKeyId.startsWith("rzp_live_") ? genericSecret : "")
    ).trim();

    const liveKeyId = (
        process.env.RAZORPAY_LIVE_KEY_ID ||
        (genericKeyId.startsWith("rzp_live_") ? genericKeyId : "")
    ).trim();
    const liveKeySecret = (
        process.env.RAZORPAY_LIVE_KEY_SECRET ||
        (genericKeyId.startsWith("rzp_live_") ? genericSecret : "")
    ).trim();

    const mode = requestedMode === "live" || requestedMode === "test" ? requestedMode : envDefaultMode;

    const keyId = mode === "live" ? liveKeyId : testKeyId;
    const keySecret = mode === "live" ? liveKeySecret : testKeySecret;

    return {
        mode,
        defaultMode: envDefaultMode,
        keyId,
        keySecret,
        isConfigured: isUsableKey(keyId) && isUsableKey(keySecret),
        availableModes: {
            test: {
                enabled: isUsableKey(testKeyId) && isUsableKey(testKeySecret),
                keyId: isUsableKey(testKeyId) ? testKeyId : "",
            },
            live: {
                enabled: isUsableKey(liveKeyId) && isUsableKey(liveKeySecret),
                keyId: isUsableKey(liveKeyId) ? liveKeyId : "",
            },
        },
    };
}

export function getAvailableRazorpayModes() {
    const resolved = resolveRazorpayCredentials();
    return {
        defaultMode: resolved.defaultMode,
        modes: resolved.availableModes,
    };
}

export function getRazorpayGateway(requestedMode) {
    const resolved = resolveRazorpayCredentials(requestedMode);

    if (resolved.isConfigured) {
        return {
            ...resolved,
            instance: new Razorpay({
                key_id: resolved.keyId,
                key_secret: resolved.keySecret,
            }),
        };
    }

    return {
        ...resolved,
        instance: {
            payments: {
                refund: async () => {
                    throw new Error(`Razorpay ${resolved.mode} credentials not configured`);
                },
                fetch: async () => null,
            },
            orders: {
                create: async () => {
                    throw new Error(`Razorpay ${resolved.mode} credentials not configured`);
                },
            },
            transfers: {
                create: async () => ({ id: "transfer_mock" }),
            },
        },
    };
}

// Backwards-compatible dynamic proxy defaulting to active Razorpay mode
export const razorpay = {
    get orders() {
        return getRazorpayGateway().instance.orders;
    },
    get payments() {
        return getRazorpayGateway().instance.payments;
    },
    get transfers() {
        return getRazorpayGateway().instance.transfers;
    },
};
