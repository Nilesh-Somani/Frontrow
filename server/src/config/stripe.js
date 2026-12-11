const STRIPE_API_BASE = "https://api.stripe.com/v1";

const isUsableStripeKey = (key) =>
    Boolean(
        key &&
            typeof key === "string" &&
            key.trim() &&
            !key.includes("placeholder") &&
            !key.includes("your_stripe")
    );

/**
 * Resolves credentials for either Stripe Test Mode (`test`) or Live Mode (`live`).
 * Supports dedicated env keys (`STRIPE_TEST_SECRET_KEY`/`STRIPE_LIVE_SECRET_KEY` and
 * `STRIPE_TEST_PUBLISHABLE_KEY`/`STRIPE_LIVE_PUBLISHABLE_KEY`) as well as generic
 * `STRIPE_SECRET_KEY`/`STRIPE_PUBLISHABLE_KEY` inferred by key prefix (`sk_test_`/`sk_live_`, `pk_test_`/`pk_live_`).
 */
export function resolveStripeCredentials(requestedMode) {
    const genericSecret = (process.env.STRIPE_SECRET_KEY || "").trim();
    const genericPublishable = (process.env.STRIPE_PUBLISHABLE_KEY || "").trim();

    const envDefaultMode =
        (
            process.env.STRIPE_MODE ||
            (genericSecret.startsWith("sk_live_") || genericPublishable.startsWith("pk_live_")
                ? "live"
                : "test")
        ).toLowerCase() === "live"
            ? "live"
            : "test";

    const testSecretKey = (
        process.env.STRIPE_TEST_SECRET_KEY ||
        (genericSecret && !genericSecret.startsWith("sk_live_") ? genericSecret : "")
    ).trim();
    const testPublishableKey = (
        process.env.STRIPE_TEST_PUBLISHABLE_KEY ||
        (genericPublishable && !genericPublishable.startsWith("pk_live_") ? genericPublishable : "")
    ).trim();

    const liveSecretKey = (
        process.env.STRIPE_LIVE_SECRET_KEY ||
        (genericSecret.startsWith("sk_live_") ? genericSecret : "")
    ).trim();
    const livePublishableKey = (
        process.env.STRIPE_LIVE_PUBLISHABLE_KEY ||
        (genericPublishable.startsWith("pk_live_") ? genericPublishable : "")
    ).trim();

    const mode = requestedMode === "live" || requestedMode === "test" ? requestedMode : envDefaultMode;

    const secretKey = mode === "live" ? liveSecretKey : testSecretKey;
    const publishableKey = mode === "live" ? livePublishableKey : testPublishableKey;

    return {
        mode,
        defaultMode: envDefaultMode,
        secretKey,
        publishableKey,
        isConfigured: isUsableStripeKey(secretKey),
        availableModes: {
            test: {
                enabled: isUsableStripeKey(testSecretKey),
                publishableKey: isUsableStripeKey(testPublishableKey) ? testPublishableKey : "",
            },
            live: {
                enabled: isUsableStripeKey(liveSecretKey),
                publishableKey: isUsableStripeKey(livePublishableKey) ? livePublishableKey : "",
            },
        },
    };
}

export function getAvailableStripeModes() {
    const resolved = resolveStripeCredentials();
    return {
        defaultMode: resolved.defaultMode,
        modes: resolved.availableModes,
    };
}

/**
 * Creates a Stripe Checkout Session via Stripe REST API using native fetch.
 */
export async function createStripeCheckoutSession({
    mode,
    amountSubunits,
    currency = "INR",
    lineItemName = "Event Ticket",
    description = "",
    customerEmail = "",
    metadata = {},
    successUrl,
    cancelUrl,
}) {
    const resolved = resolveStripeCredentials(mode);
    if (!resolved.isConfigured) {
        throw new Error(`Stripe ${resolved.mode} credentials not configured`);
    }

    const params = new URLSearchParams();
    params.set("mode", "payment");
    params.set("payment_method_types[0]", "card");
    params.set("line_items[0][price_data][currency]", String(currency || "INR").toLowerCase());
    params.set("line_items[0][price_data][unit_amount]", String(Math.round(Number(amountSubunits || 0))));
    params.set("line_items[0][price_data][product_data][name]", String(lineItemName || "Event Ticket").slice(0, 200));
    if (description) {
        params.set(
            "line_items[0][price_data][product_data][description]",
            String(description).slice(0, 500)
        );
    }
    params.set("line_items[0][quantity]", "1");
    if (customerEmail) {
        params.set("customer_email", String(customerEmail).trim());
    }
    if (successUrl) {
        params.set("success_url", String(successUrl));
    }
    if (cancelUrl) {
        params.set("cancel_url", String(cancelUrl));
    }
    if (metadata && typeof metadata === "object") {
        for (const [k, v] of Object.entries(metadata)) {
            if (v !== undefined && v !== null) {
                params.set(`metadata[${k}]`, String(v).slice(0, 500));
            }
        }
    }

    const response = await fetch(`${STRIPE_API_BASE}/checkout/sessions`, {
        method: "POST",
        headers: {
            Authorization: `Bearer ${resolved.secretKey}`,
            "Content-Type": "application/x-www-form-urlencoded",
        },
        body: params.toString(),
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
        throw new Error(data?.error?.message || `Stripe Checkout session failed (${response.status})`);
    }
    return data;
}

/**
 * Retrieves an existing Stripe Checkout Session by ID via Stripe REST API.
 */
export async function retrieveStripeCheckoutSession(sessionId, mode) {
    const resolved = resolveStripeCredentials(mode);
    if (!resolved.isConfigured) {
        throw new Error(`Stripe ${resolved.mode} credentials not configured`);
    }

    const response = await fetch(
        `${STRIPE_API_BASE}/checkout/sessions/${encodeURIComponent(String(sessionId || ""))}`,
        {
            method: "GET",
            headers: {
                Authorization: `Bearer ${resolved.secretKey}`,
            },
        }
    );

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
        throw new Error(data?.error?.message || `Stripe Checkout retrieval failed (${response.status})`);
    }
    return data;
}

/**
 * Creates a Stripe Refund for a PaymentIntent via Stripe REST API.
 */
export async function createStripeRefund({
    paymentIntentId,
    amountSubunits,
    reason = "requested_by_customer",
    metadata = {},
    mode,
}) {
    const resolved = resolveStripeCredentials(mode);
    if (!resolved.isConfigured) {
        throw new Error(`Stripe ${resolved.mode} credentials not configured`);
    }
    if (!paymentIntentId) {
        throw new Error("Missing Stripe payment_intent ID for refund");
    }

    const params = new URLSearchParams();
    params.set("payment_intent", String(paymentIntentId));
    if (amountSubunits && Number(amountSubunits) > 0) {
        params.set("amount", String(Math.round(Number(amountSubunits))));
    }
    if (reason) {
        params.set("reason", String(reason));
    }
    if (metadata && typeof metadata === "object") {
        for (const [k, v] of Object.entries(metadata)) {
            if (v !== undefined && v !== null) {
                params.set(`metadata[${k}]`, String(v).slice(0, 500));
            }
        }
    }

    const response = await fetch(`${STRIPE_API_BASE}/refunds`, {
        method: "POST",
        headers: {
            Authorization: `Bearer ${resolved.secretKey}`,
            "Content-Type": "application/x-www-form-urlencoded",
        },
        body: params.toString(),
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
        throw new Error(data?.error?.message || `Stripe refund failed (${response.status})`);
    }
    return data;
}
