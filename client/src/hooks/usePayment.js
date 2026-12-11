import { useDispatch, useSelector } from "react-redux";
import { createOrder, verifyPayment } from "../store/payment/paymentSlice";
import { clearPendingPayment } from "../utils/storage";
import { loadRazorpay } from "../utils/loadRazorpay";

const RAZORPAY_METHODS = ["card", "upi", "netbanking", "wallet", "emi", "paylater"];
const METHOD_ALIASES = {
    card: ["card", "cards"],
    upi: ["upi"],
    netbanking: ["netbanking"],
    wallet: ["wallet", "wallets"],
    emi: ["emi"],
    paylater: ["paylater", "payLater", "pay_later"],
};

function getDisabledRazorpayMethods(enabledPaymentMethods) {
    if (!enabledPaymentMethods) return [];

    if (Array.isArray(enabledPaymentMethods)) {
        const normalized = new Set(
            enabledPaymentMethods.map((m) =>
                String(m || "")
                    .trim()
                    .toLowerCase()
                    .replace(/[\s_-]/g, "")
                    .replace(/^cards$/, "card")
                    .replace(/^wallets$/, "wallet")
            )
        );
        return RAZORPAY_METHODS.filter((m) => !normalized.has(m));
    }

    if (typeof enabledPaymentMethods === "object") {
        return RAZORPAY_METHODS.filter((m) => {
            const matchedKey = METHOD_ALIASES[m].find((key) =>
                Object.prototype.hasOwnProperty.call(enabledPaymentMethods, key)
            );
            return matchedKey !== undefined ? !enabledPaymentMethods[matchedKey] : false;
        });
    }

    return [];
}

export const usePayment = () => {
    const dispatch = useDispatch();
    const { loading, lastBookingId } = useSelector((state) => state.payment);

    const startPayment = async ({
        event,
        ticketType,
        quantity,
        attendee,
        gateway,
        enabledPaymentMethods,
        successUrl,
        cancelUrl,
        onSuccess,
        onFailure,
    }) => {
        try {
            const order = await dispatch(
                createOrder({
                    eventId: event._id,
                    ticketName: ticketType.name,
                    quantity,
                    attendee,
                    attendanceMode: event.location?.mode || "physical",
                    ...(gateway ? { gateway } : {}),
                    ...(successUrl ? { successUrl } : {}),
                    ...(cancelUrl ? { cancelUrl } : {}),
                })
            ).unwrap();

            // Zero-cost / Free ticket confirmed directly by backend
            if (order.isFree || order.free) {
                const bId = order.bookingId || order.booking?._id;
                if (onSuccess) onSuccess(bId);
                return;
            }

            // Stripe Checkout flow (redirect or unconfigured dev mock verification)
            if (order.gateway === "stripe") {
                const sessionId = order.sessionId || order.stripe_session_id || order.orderId;
                if (order.isMockOrder || String(sessionId || "").startsWith("cs_mock_") || String(sessionId || "").startsWith("order_mock_")) {
                    const verified = await dispatch(
                        verifyPayment({
                            gateway: "stripe",
                            stripe_session_id: sessionId,
                            razorpay_order_id: sessionId,
                        })
                    ).unwrap();
                    const bId = verified?.booking?._id || verified?.bookingId || null;
                    if (onSuccess) onSuccess(bId);
                    return;
                }

                if (order.checkoutUrl) {
                    window.location.href = order.checkoutUrl;
                    return;
                }

                clearPendingPayment();
                if (onFailure) onFailure("Stripe checkout session URL was not returned.");
                return;
            }

            // Offline/unconfigured development fallback order (do not send mock ID to live Checkout script)
            if (order.isMockOrder || String(order.orderId || "").startsWith("order_mock_")) {
                const verified = await dispatch(
                    verifyPayment({
                        gateway: order.gateway || "razorpay",
                        razorpay_order_id: order.orderId,
                        razorpay_payment_id: `pay_mock_${Date.now()}`,
                        razorpay_signature: "mock_dev_signature",
                    })
                ).unwrap();
                const bId = verified?.booking?._id || verified?.bookingId || null;
                if (onSuccess) onSuccess(bId);
                return;
            }

            const ok = await loadRazorpay();
            if (!ok) {
                clearPendingPayment();
                return onFailure("Razorpay checkout script failed to load. Please check your internet connection.");
            }

            const checkoutKey = order.razorpayKeyId || import.meta.env.VITE_RAZORPAY_KEY_ID || "";
            if (!checkoutKey || checkoutKey.includes("placeholder")) {
                clearPendingPayment();
                return onFailure("Razorpay public key is not configured for this mode.");
            }

            const rawPhone = String(attendee?.phone || "").trim();
            const hasPlus = rawPhone.startsWith("+");
            const digitsOnly = rawPhone.replace(/\D/g, "");
            const normalizedPhone = digitsOnly
                ? hasPlus
                    ? `+${digitsOnly}`
                    : digitsOnly.length === 10
                    ? `+91${digitsOnly}`
                    : digitsOnly
                : "";

            const prefill = {
                name: order.prefill?.name || `${attendee?.first_name || ""} ${attendee?.last_name || ""}`.trim(),
                email: order.prefill?.email || attendee?.email || "",
                ...((order.prefill?.contact || normalizedPhone) ? { contact: order.prefill?.contact || normalizedPhone } : {}),
            };

            const checkoutNotes = {
                ...(order.notes || {}),
                eventId: String(event._id),
                ticketName: String(ticketType.name),
                quantity: String(quantity),
                ...(order.mode ? { gatewayMode: order.mode } : {}),
                ...(attendee?.billing_address ? { billingAddress: String(attendee.billing_address).slice(0, 200) } : {}),
                ...(attendee?.city ? { billingCity: String(attendee.city).slice(0, 60) } : {}),
                ...(attendee?.state ? { billingState: String(attendee.state).slice(0, 60) } : {}),
                ...(attendee?.zip_code ? { billingZip: String(attendee.zip_code).slice(0, 20) } : {}),
            };

            const disabledMethods = getDisabledRazorpayMethods(
                enabledPaymentMethods || order.enabledPaymentMethods
            );

            const rzp = new window.Razorpay({
                key: checkoutKey,
                amount: order.amount,
                currency: order.currency || event.originalCurrency || event.currency || "INR",
                order_id: order.orderId,
                name: "Frontrow",
                description: `${event.title} • ${ticketType.name} x ${quantity}`,
                notes: checkoutNotes,
                config: {
                    display: {
                        hide: [...disabledMethods.map((m) => ({ method: m }))],
                        preferences: {
                            show_default_blocks: true,
                        },
                    },
                },

                handler: async (response) => {
                    try {
                        const verified = await dispatch(
                            verifyPayment({
                                gateway: "razorpay",
                                razorpay_order_id: response.razorpay_order_id || order.orderId,
                                razorpay_payment_id: response.razorpay_payment_id,
                                razorpay_signature: response.razorpay_signature,
                            })
                        ).unwrap();

                        const bId = verified?.booking?._id || verified?.bookingId || null;
                        if (onSuccess) onSuccess(bId);
                    } catch (error) {
                        clearPendingPayment();
                        onFailure(
                            typeof error === "string"
                                ? error
                                : "Payment verification failed"
                        );
                    }
                },

                modal: {
                    ondismiss: () => {
                        clearPendingPayment();
                        onFailure("Payment cancelled");
                    },
                },

                prefill,

                theme: { color: "#7c3aed" },
            });

            if (typeof rzp.on === "function") {
                rzp.on("payment.failed", (resp) => {
                    clearPendingPayment();
                    onFailure(
                        resp?.error?.description ||
                            resp?.error?.reason ||
                            "Payment failed inside Razorpay checkout"
                    );
                });
            }

            rzp.open();
        } catch (err) {
            clearPendingPayment();
            onFailure(
                typeof err === "string" ? err : err.message || "Failed to initiate payment"
            );
        }
    };

    return { startPayment, loading, lastBookingId };
};
