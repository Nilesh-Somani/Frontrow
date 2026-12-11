import { useLocation, useParams, Link } from "react-router-dom";
import { useEffect, useMemo, useRef, useState } from "react";
import { AddIcon, MinusIcon, SuccessIcon, DownloadIcon, SecureIcon, RefundIcon, VerifiedIcon, BookingsIcon, InfoIcon, MoneyIcon, ArrowLeftIcon, HomeOutlineIcon, EditIcon } from "../components/Icon";
import { useDispatch, useSelector } from "react-redux";
import { usePayment } from "../hooks/usePayment";
import { fetchEventById } from "../store/events/eventsSlice";
import { downloadTicket } from "../store/booking/bookingSlice";
import { fetchPaymentConfig, verifyPayment } from "../store/payment/paymentSlice";
import {
    fetchSavedAddresses,
    addSavedAddress,
} from "../store/user/userSlice";
import TicketPassCard from "../components/TicketPassCard";
import { Form, Input, Select, Checkbox, Toast, Button } from "../ui";
import axios from "../api/axios";
import { formatMoney } from "../utils/currency";
import { formatEventSchedule } from "../utils/timezone";
import { usePreferences } from "../hooks/usePreferences";
import { usePageTitle } from "../hooks/usePageTitle";
import { buildEventDetailUrl } from "../utils/routeUtils";
import {
    getLastBookingId,
    setLastBookingId,
    clearLastBookingId,
    getPendingPayment,
    clearPendingPayment,
} from "../utils/storage";

const STEP = { TICKETS: 1, DETAILS: 2, PAYMENT: 3, CONFIRMED: 4 };

const PAYMENT_METHOD_CATALOG = [
    { key: "card", aliases: ["card", "cards"], label: "Cards" },
    { key: "upi", aliases: ["upi"], label: "UPI" },
    { key: "netbanking", aliases: ["netbanking"], label: "Netbanking" },
    { key: "wallet", aliases: ["wallet", "wallets"], label: "Wallets" },
    { key: "emi", aliases: ["emi"], label: "EMI" },
    { key: "paylater", aliases: ["paylater", "payLater", "pay_later"], label: "Pay Later" },
];

const ADDRESS_LABEL_OPTIONS = [
    { label: "Main", value: "Main" },
    { label: "Home", value: "Home" },
    { label: "Office", value: "Office" },
    { label: "Work", value: "Work" },
    { label: "Billing", value: "Billing" },
    { label: "Other (Custom)", value: "Other" },
];

export default function Booking() {
    const dispatch = useDispatch();
    const { id: eventId } = useParams();
    const location = useLocation();
    const { currency: viewerCurrency, timezone, language, dateFormat } = usePreferences();
    const authUser = useSelector(state => state.auth.user);
    const bookingId = useSelector(state => state.payment.lastBookingId) || getLastBookingId();
    const pendingPayment = getPendingPayment();
    const initialQty = location.state?.quantity || 1;
    const event = useSelector(state => state.events.selectedEvent);
    const eventLoading = useSelector(state => state.events.loading);

    const pageTitle = event?.title ? `Book Tickets - ${event.title}` : "Book Tickets";
    usePageTitle(pageTitle, { isDynamic: !!event?.title, fallback: "Book Tickets" });
    const [ticketName, setTicketName] = useState(
        location.state?.ticket?.name
    );
    const ticketType =
        event?.tickets?.find((t) => t.name === ticketName) ||
        event?.tickets?.find((t) => Number(t.quantity || 0) - Number(t.sold || 0) > 0) ||
        event?.tickets?.[0];
    const selectedTicketRemaining = ticketType
        ? Math.max(0, Number(ticketType.quantity || 0) - Number(ticketType.sold || 0))
        : 0;
    const [quantity, setQuantity] = useState(initialQty || 1);

    const eventCurrency = event?.originalCurrency || event?.currency || ticketType?.originalCurrency || ticketType?.currency || "INR";
    const lockedRates = event?.currencyRateMode === "fixed" ? event?.lockedExchangeRates : null;
    const schedule = formatEventSchedule(event, timezone, language, false, dateFormat);

    const fmt = (amount) => formatMoney({
        amount,
        fromCurrency: eventCurrency,
        toCurrency: viewerCurrency,
        locale: language,
        lockedRates,
        showOriginal: eventCurrency !== viewerCurrency,
    });
    const [toast, setToast] = useState(() => {
        const params = new URLSearchParams(location.search || "");
        return params.get("payment_cancelled") === "1" && params.get("gateway") === "stripe"
            ? "Stripe payment was cancelled."
            : null;
    });
    const [confirmedBooking, setConfirmedBooking] = useState(null);
    const [autoDownloaded, setAutoDownloaded] = useState(false);
    const autoDownloadedBookingIdRef = useRef(null);
    const stripeHandledRef = useRef(null);

    const [savedAddresses, setSavedAddresses] = useState(authUser?.settings?.addresses || []);
    const [selectedAddressId, setSelectedAddressId] = useState("__new__");
    const [saveNewAddress, setSaveNewAddress] = useState(false);
    const [newAddressLabel, setNewAddressLabel] = useState("Main");
    const [newAddressCustomLabel, setNewAddressCustomLabel] = useState("");
    const [newAddressIsDefault, setNewAddressIsDefault] = useState(false);

    const gatewayConfig = useSelector((state) => state.payment.gatewayConfig);
    const [userSelectedGateway, setUserSelectedGateway] = useState(null);

    const paymentPlatform = gatewayConfig?.paymentPlatform || "razorpay";
    const defaultGateway = useMemo(() => {
        if (paymentPlatform === "stripe") return "stripe";
        if (paymentPlatform === "both") {
            return String(eventCurrency || "INR").toUpperCase() === "INR" ? "razorpay" : "stripe";
        }
        return "razorpay";
    }, [paymentPlatform, eventCurrency]);
    const activeGateway = paymentPlatform === "both"
        ? userSelectedGateway || defaultGateway
        : defaultGateway;

    const enabledMethodPills = useMemo(() => {
        const raw = gatewayConfig?.enabledPaymentMethods;
        if (!raw) {
            return ["Cards", "UPI", "Netbanking", "Wallets"];
        }
        if (Array.isArray(raw)) {
            const normalized = new Set(
                raw.map((item) => String(item || "").trim().toLowerCase().replace(/[\s_-]/g, ""))
            );
            return PAYMENT_METHOD_CATALOG.filter((item) =>
                item.aliases.some((alias) => normalized.has(alias.toLowerCase().replace(/[\s_-]/g, "")))
            ).map((item) => item.label);
        }
        if (typeof raw === "object") {
            return PAYMENT_METHOD_CATALOG.filter((item) => {
                const matchedKey = item.aliases.find((alias) =>
                    Object.prototype.hasOwnProperty.call(raw, alias)
                );
                return matchedKey !== undefined ? Boolean(raw[matchedKey]) : false;
            }).map((item) => item.label);
        }
        return ["Cards", "UPI", "Netbanking", "Wallets"];
    }, [gatewayConfig?.enabledPaymentMethods]);

    const [attendee, setAttendee] = useState(() => ({
        first_name: authUser?.profile?.firstName || "",
        last_name: authUser?.profile?.lastName || "",
        email: authUser?.email || "",
        phone: authUser?.profile?.phone || "",
        billing_address: authUser?.settings?.billing?.address || "",
        city: authUser?.settings?.billing?.city || "",
        state: authUser?.settings?.billing?.state || "",
        zip_code: authUser?.settings?.billing?.zip || "",
        country: authUser?.settings?.billing?.country || "",
        tax_id: authUser?.settings?.billing?.taxId || "",
        business_name: authUser?.settings?.billing?.businessName || "",
    }));
    const [step, setStep] = useState(() => {
        const params = new URLSearchParams(location.search || "");
        return params.get("payment_cancelled") === "1" && params.get("gateway") === "stripe"
            ? STEP.PAYMENT
            : STEP.TICKETS;
    });
    const [editingAttendee, setEditingAttendee] = useState(false);
    const { startPayment, loading } = usePayment();

    useEffect(() => {
        if (eventId) dispatch(fetchEventById(eventId));
    }, [dispatch, eventId]);

    // Load user's saved addresses and payment methods from Billing settings
    useEffect(() => {
        if (!authUser?._id) return;
        let active = true;

        const billingFallback = authUser?.settings?.billing;
        const profileAddressFallback = authUser?.profile?.address;
        const profileFirstName = authUser?.profile?.firstName || "";
        const profileLastName = authUser?.profile?.lastName || "";
        const profileEmail = authUser?.email || "";
        const profilePhone = authUser?.profile?.phone || "";

        dispatch(fetchSavedAddresses())
            .unwrap()
            .then((list) => {
                if (!active) return;
                setSavedAddresses(list);
                const preferred = list.find((a) => a.isDefault) || list[0];
                if (preferred) {
                    setSelectedAddressId(preferred._id);
                    setAttendee((prev) => ({
                        ...prev,
                        first_name: prev.first_name || profileFirstName,
                        last_name: prev.last_name || profileLastName,
                        email: prev.email || profileEmail,
                        phone: prev.phone || profilePhone,
                        billing_address: prev.billing_address || preferred.street || "",
                        city: prev.city || preferred.city || "",
                        state: prev.state || preferred.state || "",
                        zip_code: prev.zip_code || preferred.zipCode || "",
                    }));
                } else if (billingFallback?.address) {
                    setSelectedAddressId("__billing_profile__");
                    setAttendee((prev) => ({
                        ...prev,
                        first_name: prev.first_name || profileFirstName,
                        last_name: prev.last_name || profileLastName,
                        email: prev.email || profileEmail,
                        phone: prev.phone || profilePhone,
                        billing_address: prev.billing_address || billingFallback.address || "",
                        city: prev.city || billingFallback.city || "",
                        state: prev.state || billingFallback.state || "",
                        zip_code: prev.zip_code || billingFallback.zip || "",
                    }));
                } else if (profileAddressFallback?.street) {
                    setSelectedAddressId("__profile_address__");
                    setAttendee((prev) => ({
                        ...prev,
                        first_name: prev.first_name || profileFirstName,
                        last_name: prev.last_name || profileLastName,
                        email: prev.email || profileEmail,
                        phone: prev.phone || profilePhone,
                        billing_address: prev.billing_address || profileAddressFallback.street || "",
                        city: prev.city || profileAddressFallback.city || "",
                        state: prev.state || profileAddressFallback.state || "",
                        zip_code: prev.zip_code || profileAddressFallback.zipCode || "",
                    }));
                } else {
                    setAttendee((prev) => ({
                        ...prev,
                        first_name: prev.first_name || profileFirstName,
                        last_name: prev.last_name || profileLastName,
                        email: prev.email || profileEmail,
                        phone: prev.phone || profilePhone,
                    }));
                }
            })
            .catch(() => {});

        return () => {
            active = false;
        };
    }, [
        dispatch,
        authUser?._id,
        authUser?.email,
        authUser?.profile?.firstName,
        authUser?.profile?.lastName,
        authUser?.profile?.phone,
        authUser?.settings?.billing,
        authUser?.profile?.address,
    ]);

    const addressSelectOptions = useMemo(() => {
        const opts = savedAddresses.map((addr) => {
            const tag = addr.label === "Other" && addr.customLabel ? addr.customLabel : addr.label;
            const defaultTag = addr.isDefault ? " [Default]" : "";
            return {
                label: `${tag}${defaultTag} — ${addr.street}, ${addr.city}`,
                value: addr._id,
            };
        });
        if (authUser?.settings?.billing?.address) {
            opts.push({
                label: `Billing Profile — ${authUser.settings.billing.address}, ${authUser.settings.billing.city || ""}`.trim(),
                value: "__billing_profile__",
            });
        }
        if (authUser?.profile?.address?.street) {
            opts.push({
                label: `Profile Address — ${authUser.profile.address.street}, ${authUser.profile.address.city || ""}`.trim(),
                value: "__profile_address__",
            });
        }
        opts.push({ label: "+ Enter a New Address", value: "__new__" });
        return opts;
    }, [savedAddresses, authUser]);

    const handleSelectSavedAddress = (value) => {
        setSelectedAddressId(value);
        if (value === "__new__") {
            setAttendee((prev) => ({
                ...prev,
                billing_address: "",
                city: "",
                state: "",
                zip_code: "",
            }));
            return;
        }
        if (value === "__billing_profile__" && authUser?.settings?.billing) {
            const b = authUser.settings.billing;
            setAttendee((prev) => ({
                ...prev,
                billing_address: b.address || "",
                city: b.city || "",
                state: b.state || "",
                zip_code: b.zip || "",
            }));
            setSaveNewAddress(false);
            return;
        }
        if (value === "__profile_address__" && authUser?.profile?.address) {
            const p = authUser.profile.address;
            setAttendee((prev) => ({
                ...prev,
                billing_address: p.street || "",
                city: p.city || "",
                state: p.state || "",
                zip_code: p.zipCode || "",
            }));
            setSaveNewAddress(false);
            return;
        }
        const found = savedAddresses.find((a) => a._id === value);
        if (found) {
            setAttendee((prev) => ({
                ...prev,
                billing_address: found.street || "",
                city: found.city || "",
                state: found.state || "",
                zip_code: found.zipCode || "",
            }));
            setSaveNewAddress(false);
        }
    };

    useEffect(() => {
        if (!authUser?._id) return;
        dispatch(fetchPaymentConfig());
    }, [dispatch, authUser?._id]);

    useEffect(() => {
        if (!authUser?._id) return;
        const searchParams = new URLSearchParams(location.search || "");
        const hashStr = String(location.hash || "").replace(/^#/, "");
        const hashParams = new URLSearchParams(
            hashStr.includes("?") ? hashStr.split("?")[1] : hashStr
        );

        const stripeSessionId =
            searchParams.get("stripe_session_id") ||
            hashParams.get("stripe_session_id") ||
            location.state?.stripe_session_id ||
            "";
        const gatewayParam =
            searchParams.get("gateway") ||
            hashParams.get("gateway") ||
            location.state?.gateway ||
            "";

        if (!stripeSessionId || (gatewayParam && gatewayParam !== "stripe")) return;
        if (stripeHandledRef.current === stripeSessionId) return;
        stripeHandledRef.current = stripeSessionId;

        dispatch(
            verifyPayment({
                gateway: "stripe",
                stripe_session_id: stripeSessionId,
                razorpay_order_id: stripeSessionId,
            })
        )
            .unwrap()
            .then((verified) => {
                const bId = verified?.booking?._id || verified?.bookingId || null;
                if (bId) {
                    setLastBookingId(bId);
                } else {
                    clearLastBookingId();
                }
                clearPendingPayment();
                if (verified?.booking) {
                    setConfirmedBooking(verified.booking);
                }
                setStep(STEP.CONFIRMED);
            })
            .catch((err) => {
                setToast(typeof err === "string" ? err : "Stripe payment verification failed.");
                setStep(STEP.PAYMENT);
            });
    }, [authUser?._id, location.search, location.hash, location.state, dispatch]);

    useEffect(() => {
        if (pendingPayment?.eventId && pendingPayment.eventId !== eventId) {
            clearPendingPayment();
        }
    }, [pendingPayment?.eventId, eventId]);

    useEffect(() => {
        if (step !== STEP.CONFIRMED || !bookingId) return;
        let cancelled = false;
        axios
            .get(`/bookings/${bookingId}/pass`)
            .then((res) => {
                if (!cancelled && res.data?.data?.booking) {
                    setConfirmedBooking(res.data.data.booking);
                }
            })
            .catch(() => {});
        return () => {
            cancelled = true;
        };
    }, [step, bookingId]);

    // Auto-download ticket PDF once when Confirmation tab loads
    useEffect(() => {
        if (step !== STEP.CONFIRMED || !bookingId || !confirmedBooking) return;
        if (autoDownloadedBookingIdRef.current === bookingId) return;
        autoDownloadedBookingIdRef.current = bookingId;

        dispatch(downloadTicket(bookingId))
            .unwrap()
            .then(() => {
                setAutoDownloaded(true);
            })
            .catch(() => {
                // Keep manual download button accessible on failure
            });
    }, [step, bookingId, confirmedBooking, dispatch]);

    if (!eventId) {
        return (
            <div className="flex-1 flex flex-col items-center justify-center py-24 px-4 text-center">
                <p className="text-gray-600 dark:text-gray-300 mb-4">
                    Booking session expired.
                </p>
                <Link
                    to="/events"
                    className="text-purple-600 dark:text-purple-400 font-medium hover:underline"
                >
                    Go back to events
                </Link>
            </div>
        );
    }

    if (eventLoading && !event) {
        return (
            <div className="flex-1 flex items-center justify-center py-24 px-4 text-center text-gray-600 dark:text-gray-300">
                Loading event details…
            </div>
        );
    }

    if (!event) {
        return (
            <div className="flex-1 flex flex-col items-center justify-center py-24 px-4 text-center">
                <p className="text-gray-600 dark:text-gray-300 mb-4">Event not found</p>
                <Link
                    to="/events"
                    className="text-purple-600 dark:text-purple-400 font-medium hover:underline"
                >
                    Browse events
                </Link>
            </div>
        );
    }

    const isOwnEvent = Boolean(
        authUser?._id &&
            (event.organizer?._id || event.organizer) &&
            String(authUser._id) === String(event.organizer?._id || event.organizer)
    );

    if (isOwnEvent && step !== STEP.CONFIRMED) {
        return (
            <div className="flex-1 flex flex-col items-center justify-center py-20 px-4">
                <div className="max-w-md w-full bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-6 sm:p-8 text-center shadow-xs space-y-4">
                    <div className="w-12 h-12 rounded-full bg-purple-100 dark:bg-purple-900/50 text-purple-700 dark:text-purple-300 flex items-center justify-center mx-auto">
                        <InfoIcon size={24} />
                    </div>
                    <h1 className="text-xl font-bold text-gray-900 dark:text-gray-100">
                        Booking Unavailable for Your Own Event
                    </h1>
                    <p className="text-sm text-gray-600 dark:text-gray-300 leading-relaxed">
                        Organizers cannot book tickets for their own events. You can review ticket tiers and attendees from your dashboard.
                    </p>
                    <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
                        <Link
                            to={buildEventDetailUrl(event)}
                            className="w-full sm:w-auto px-5 py-2.5 rounded-lg bg-linear-to-r from-purple-600 to-pink-600 hover:from-purple-700 hover:to-pink-700 text-white text-sm font-semibold transition-all"
                        >
                            Back to Event Details
                        </Link>
                        <Link
                            to="/dashboard"
                            className="w-full sm:w-auto px-5 py-2.5 rounded-lg border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700 text-sm font-medium transition-colors"
                        >
                            Go to Dashboard
                        </Link>
                    </div>
                </div>
            </div>
        );
    }

    const isFreeTicket = Boolean(ticketType && Number(ticketType.price || 0) === 0);
    const unitPrice = Number(ticketType?.price || 0);
    const totalPrice = isFreeTicket ? 0 : (unitPrice * quantity).toFixed(2);
    const serviceFee = isFreeTicket ? 0 : (unitPrice * quantity * 0.1).toFixed(2);
    const tax = isFreeTicket ? 0 : (unitPrice * quantity * 0.08).toFixed(2);
    const grandTotal = isFreeTicket ? 0 : (unitPrice * quantity * 1.18).toFixed(2);

    const hasPrefilledAttendee = Boolean(
        authUser?._id &&
        attendee.first_name?.trim() &&
        attendee.last_name?.trim() &&
        attendee.email?.trim() &&
        attendee.phone?.trim() &&
        attendee.billing_address?.trim() &&
        attendee.city?.trim() &&
        attendee.state?.trim() &&
        attendee.zip_code?.trim()
    );
    const showCompactAttendeeSummary = hasPrefilledAttendee && !editingAttendee;

    const stepperItems = isFreeTicket
        ? [
              { id: STEP.TICKETS, label: "Tickets", icon: <BookingsIcon /> },
              { id: STEP.DETAILS, label: "Details", icon: <InfoIcon /> },
              { id: STEP.CONFIRMED, label: "Confirmation", icon: <SuccessIcon size={18} /> },
          ]
        : [
              { id: STEP.TICKETS, label: "Tickets", icon: <BookingsIcon /> },
              { id: STEP.DETAILS, label: "Details", icon: <InfoIcon /> },
              { id: STEP.PAYMENT, label: "Payment", icon: <MoneyIcon /> },
              { id: STEP.CONFIRMED, label: "Confirmation", icon: <SuccessIcon size={18} /> },
          ];
    const currentStepperIndex = Math.max(
        0,
        stepperItems.findIndex((item) => item.id === step)
    );
    const activeStepperItem = stepperItems[currentStepperIndex] || stepperItems[0];

    const displayLocation =
        event.location?.physical?.venueSnapshot?.name ||
        (event.location?.mode === "online" ? "Online Event" : "Venue");

    const handleNext = () => setStep(prev => Math.min(prev + 1, STEP.CONFIRMED));
    const handleBack = () => setStep(prev => Math.max(prev - 1, STEP.TICKETS));

    const handleCompleteBooking = () => {
        const origin = typeof window !== "undefined" ? window.location.origin : "";
        const pathname = typeof window !== "undefined" ? window.location.pathname : `/booking/${eventId}`;
        const successUrl = origin
            ? `${origin}${pathname}?stripe_session_id={CHECKOUT_SESSION_ID}&gateway=stripe`
            : undefined;
        const cancelUrl = origin
            ? `${origin}${pathname}?payment_cancelled=1&gateway=stripe`
            : undefined;

        startPayment({
            event,
            ticketType,
            quantity,
            attendee,
            gateway: activeGateway,
            enabledPaymentMethods: gatewayConfig?.enabledPaymentMethods,
            successUrl,
            cancelUrl,
            onSuccess: (newBookingId) => {
                if (newBookingId) {
                    setLastBookingId(newBookingId);
                } else {
                    clearLastBookingId();
                }
                clearPendingPayment();
                setStep(STEP.CONFIRMED);
            },
            onFailure: (msg) => setToast(msg || "Payment could not be completed."),
        });
    };

    const handleDetailsContinue = async (e) => {
        e.preventDefault();
        if (saveNewAddress && attendee.billing_address && attendee.city && attendee.state && attendee.zip_code) {
            try {
                const updatedList = await dispatch(
                    addSavedAddress({
                        label: newAddressLabel,
                        customLabel: newAddressLabel === "Other" ? newAddressCustomLabel : "",
                        street: attendee.billing_address,
                        city: attendee.city,
                        state: attendee.state,
                        zipCode: attendee.zip_code,
                        isDefault: newAddressIsDefault,
                    })
                ).unwrap();
                setSavedAddresses(updatedList);
                const latest = updatedList[updatedList.length - 1];
                if (latest?._id) setSelectedAddressId(latest._id);
                setSaveNewAddress(false);
            } catch {
                // Non-blocking save; allow booking to proceed
            }
        }
        if (isFreeTicket) {
            handleCompleteBooking();
            return;
        }
        setStep(STEP.PAYMENT);
    };

    const handleDownloadTicket = async () => {
        try {
            await dispatch(downloadTicket(bookingId)).unwrap();
            setAutoDownloaded(true);
            setToast("Ticket PDF downloaded.");
        } catch {
            setToast("Failed to download ticket");
        }
    };

    return (
        <>
            <div className="py-6 sm:py-10 pb-16">
                <div className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                    {/* Responsive Stepper */}
                    <div className="mb-8 sm:mb-10">
                        {/* Mobile Stepper (fits 390px with zero clipping) */}
                        <div className="sm:hidden bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl p-4 shadow-xs">
                            <div className="flex items-center justify-between gap-2 mb-2.5">
                                <span className="text-xs font-semibold uppercase tracking-wider text-purple-600 dark:text-purple-400">
                                    Step {currentStepperIndex + 1} of {stepperItems.length}
                                </span>
                                <span className="text-sm font-semibold text-gray-900 dark:text-gray-100 truncate">
                                    {activeStepperItem.label}
                                </span>
                            </div>
                            <div className="w-full h-2 rounded-full bg-gray-200 dark:bg-gray-700 overflow-hidden mb-3">
                                <div
                                    className="h-full rounded-full bg-linear-to-r from-purple-600 to-pink-600 transition-all duration-300"
                                    style={{ width: `${((currentStepperIndex + 1) / stepperItems.length) * 100}%` }}
                                />
                            </div>
                            <div className={`grid gap-1 text-center ${stepperItems.length === 3 ? "grid-cols-3" : "grid-cols-4"}`}>
                                {stepperItems.map((item, idx) => {
                                    const active = idx === currentStepperIndex;
                                    const completed = idx < currentStepperIndex;
                                    return (
                                        <div
                                            key={item.id}
                                            className={`text-[11px] font-medium truncate px-1 py-0.5 rounded ${
                                                active
                                                    ? "text-purple-700 dark:text-purple-300 bg-purple-50 dark:bg-purple-950/50 font-semibold"
                                                    : completed
                                                    ? "text-emerald-600 dark:text-emerald-400"
                                                    : "text-gray-400 dark:text-gray-500"
                                            }`}
                                        >
                                            {idx + 1}. {item.label === "Confirmation" ? "Done" : item.label}
                                        </div>
                                    );
                                })}
                            </div>
                        </div>

                        {/* Desktop / Tablet Stepper */}
                        <div className="hidden sm:flex items-center justify-between max-w-3xl mx-auto">
                            {stepperItems.map((item, index) => {
                                const active = index === currentStepperIndex;
                                const completed = index < currentStepperIndex;
                                return (
                                    <div
                                        key={item.id}
                                        className={`flex items-center ${index < stepperItems.length - 1 ? "flex-1" : "shrink-0"}`}
                                    >
                                        <div className="flex items-center shrink-0">
                                            <div
                                                className={`flex items-center justify-center w-11 h-11 rounded-full border-2 transition-colors shrink-0 ${
                                                    active || completed
                                                        ? "bg-purple-600 border-purple-600 text-white"
                                                        : "bg-white dark:bg-gray-800 border-gray-300 dark:border-gray-600 text-gray-400 dark:text-gray-500"
                                                }`}
                                            >
                                                {item.icon}
                                            </div>
                                            <div className="ml-2.5">
                                                <div
                                                    className={`text-sm font-medium whitespace-nowrap ${
                                                        active || completed
                                                            ? "text-purple-600 dark:text-purple-400"
                                                            : "text-gray-400 dark:text-gray-500"
                                                    }`}
                                                >
                                                    {item.label}
                                                </div>
                                            </div>
                                        </div>
                                        {index < stepperItems.length - 1 && (
                                            <div
                                                className={`flex-1 h-0.5 mx-3 md:mx-5 transition-colors ${
                                                    completed ? "bg-purple-600" : "bg-gray-300 dark:bg-gray-700"
                                                }`}
                                            />
                                        )}
                                    </div>
                                );
                            })}
                        </div>
                    </div>

                    {/* Main Grid */}
                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                        {/* Left Side */}
                        <div className="lg:col-span-2 min-w-0">
                            {/* Step 1: Tickets */}
                            {step === 1 && (
                                <div className="bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 p-5 sm:p-8 shadow-xs">
                                    <h2 className="text-2xl font-bold text-gray-900 dark:text-gray-100 mb-6">Select Tickets</h2>
                                    <div role="radiogroup" aria-label="Ticket Tiers" className="space-y-4 mb-6">
                                        {event.tickets.map((t) => {
                                            const remaining = Math.max(0, Number(t.quantity || 0) - Number(t.sold || 0));
                                            const isSoldOut = remaining <= 0;
                                            const isSelected = ticketType?.name === t.name;
                                            return (
                                                <button
                                                    key={t.name}
                                                    type="button"
                                                    role="radio"
                                                    aria-checked={isSelected}
                                                    disabled={isSoldOut}
                                                    onClick={() => {
                                                        if (isSoldOut) return;
                                                        setTicketName(t.name);
                                                        setQuantity((prev) => Math.min(Math.max(1, prev), remaining));
                                                    }}
                                                    className={`w-full text-left border-2 rounded-lg p-4 transition-all flex items-center justify-between ${
                                                        isSoldOut
                                                            ? "border-gray-200 dark:border-gray-700 bg-gray-100 dark:bg-gray-800/60 opacity-60 cursor-not-allowed"
                                                            : isSelected
                                                            ? "border-purple-600 bg-purple-50 dark:bg-purple-900/30 cursor-pointer"
                                                            : "border-gray-200 dark:border-gray-700 hover:border-gray-300 dark:hover:border-gray-600 cursor-pointer"
                                                    }`}
                                                >
                                                    <div>
                                                        <h3 className="font-semibold text-gray-900 dark:text-gray-100">{t.name}</h3>
                                                        <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                                                            {isSoldOut ? "Sold Out" : `${remaining} remaining`}
                                                        </p>
                                                    </div>

                                                    <div className="text-right">
                                                        <div className="text-xl font-bold text-purple-600 dark:text-purple-400">
                                                            {fmt(t.price)}
                                                        </div>
                                                        <div
                                                            aria-hidden="true"
                                                            className={`mt-2 ml-auto w-4 h-4 rounded-full border flex items-center justify-center transition-colors ${
                                                                isSelected
                                                                    ? "border-purple-600 dark:border-purple-400"
                                                                    : "border-gray-300 dark:border-gray-600"
                                                            }`}
                                                        >
                                                            {isSelected && (
                                                                <div className="w-2 h-2 rounded-full bg-purple-600 dark:bg-purple-400" />
                                                            )}
                                                        </div>
                                                    </div>
                                                </button>
                                            );
                                        })}
                                    </div>

                                    <div className="mb-6">
                                        <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                                            Quantity
                                        </label>
                                        <div className="flex items-center space-x-3">
                                            <button
                                                type="button"
                                                aria-label="Decrease ticket quantity"
                                                disabled={quantity <= 1}
                                                onClick={() => setQuantity((prev) => Math.max(1, prev - 1))}
                                                className="w-10 h-10 rounded-full border border-gray-300 dark:border-gray-600 flex items-center justify-center text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                                            >
                                                <MinusIcon />
                                            </button>
                                            <span className="text-xl font-semibold w-8 text-center text-gray-900 dark:text-gray-100">{quantity}</span>
                                            <button
                                                type="button"
                                                aria-label="Increase ticket quantity"
                                                disabled={selectedTicketRemaining <= 0 || quantity >= selectedTicketRemaining}
                                                onClick={() => setQuantity((prev) => Math.min(Math.max(1, selectedTicketRemaining), prev + 1))}
                                                className="w-10 h-10 rounded-full border border-gray-300 dark:border-gray-600 flex items-center justify-center text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                                            >
                                                <AddIcon />
                                            </button>
                                        </div>
                                    </div>

                                    <div className="flex justify-end">
                                        <button
                                            type="button"
                                            disabled={!ticketType || selectedTicketRemaining <= 0}
                                            onClick={handleNext}
                                            className="font-medium rounded-lg transition-all duration-200 whitespace-nowrap cursor-pointer bg-linear-to-r from-purple-600 to-pink-600 text-white hover:from-purple-700 hover:to-pink-700 shadow-lg hover:shadow-xl px-6 py-3 text-base disabled:opacity-50 disabled:cursor-not-allowed"
                                        >
                                            Continue to Details
                                        </button>
                                    </div>
                                </div>
                            )}

                            {/* Step 2: Details */}
                            {step === 2 && (
                                <Form
                                    onSubmit={handleDetailsContinue}
                                    className="bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 p-5 sm:p-8 shadow-xs"
                                >
                                    <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
                                        <div>
                                            <h2 className="text-2xl font-bold text-gray-900 dark:text-gray-100">Attendee Information</h2>
                                            {showCompactAttendeeSummary && (
                                                <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                                                    Pre-filled from your account profile and saved billing address.
                                                </p>
                                            )}
                                        </div>
                                        {hasPrefilledAttendee && (
                                            <button
                                                type="button"
                                                onClick={() => setEditingAttendee((prev) => !prev)}
                                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-gray-300 dark:border-gray-600 text-xs font-semibold text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700 cursor-pointer transition-colors"
                                            >
                                                <EditIcon size={14} />
                                                <span>{editingAttendee ? "Done Editing" : "Edit Details"}</span>
                                            </button>
                                        )}
                                    </div>

                                    {showCompactAttendeeSummary ? (
                                        <div className="mb-6 rounded-xl border border-purple-200 dark:border-purple-800/60 bg-purple-50/50 dark:bg-purple-950/20 p-4 sm:p-5 space-y-4">
                                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                                <div>
                                                    <div className="text-[11px] font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                                                        Attendee
                                                    </div>
                                                    <div className="text-sm font-semibold text-gray-900 dark:text-gray-100 mt-0.5">
                                                        {attendee.first_name} {attendee.last_name}
                                                    </div>
                                                    <div className="text-xs text-gray-600 dark:text-gray-300 mt-0.5 break-all">
                                                        {attendee.email}
                                                    </div>
                                                    <div className="text-xs text-gray-600 dark:text-gray-300">
                                                        {attendee.phone}
                                                    </div>
                                                </div>
                                                <div>
                                                    <div className="text-[11px] font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                                                        Billing Address
                                                    </div>
                                                    <div className="text-sm font-medium text-gray-900 dark:text-gray-100 mt-0.5 wrap-break-word">
                                                        {attendee.billing_address}
                                                    </div>
                                                    <div className="text-xs text-gray-600 dark:text-gray-300 mt-0.5">
                                                        {attendee.city}, {attendee.state} {attendee.zip_code}
                                                    </div>
                                                </div>
                                            </div>

                                            {addressSelectOptions.length > 1 && (
                                                <div className="pt-3 border-t border-purple-200/70 dark:border-purple-800/50">
                                                    <Select
                                                        label="Saved Address"
                                                        value={selectedAddressId}
                                                        onChange={(val) => {
                                                            handleSelectSavedAddress(val);
                                                            if (val === "__new__") setEditingAttendee(true);
                                                        }}
                                                        options={addressSelectOptions}
                                                        variant="form"
                                                    />
                                                </div>
                                            )}
                                        </div>
                                    ) : (
                                        <>
                                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
                                                <Input
                                                    label="First Name"
                                                    name="first_name"
                                                    size="lg"
                                                    required
                                                    value={attendee.first_name}
                                                    onChange={(val) => setAttendee({ ...attendee, first_name: val })}
                                                    placeholder="Enter first name"
                                                />
                                                <Input
                                                    label="Last Name"
                                                    name="last_name"
                                                    size="lg"
                                                    required
                                                    value={attendee.last_name}
                                                    onChange={(val) => setAttendee({ ...attendee, last_name: val })}
                                                    placeholder="Enter last name"
                                                />
                                            </div>
                                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
                                                <Input
                                                    label="Email Address"
                                                    name="email"
                                                    type="email"
                                                    size="lg"
                                                    required
                                                    value={attendee.email}
                                                    onChange={(val) => setAttendee({ ...attendee, email: val })}
                                                    placeholder="name@example.com"
                                                />
                                                <Input
                                                    label="Phone Number"
                                                    name="phone"
                                                    type="tel"
                                                    size="lg"
                                                    required
                                                    value={attendee.phone}
                                                    onChange={(val) => setAttendee({ ...attendee, phone: val })}
                                                    placeholder="+91 98765 43210"
                                                />
                                            </div>
                                            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-3">
                                                <div className="font-semibold text-xl text-gray-900 dark:text-gray-100">Billing Address</div>
                                                <Link
                                                    to="/settings/section/billing"
                                                    className="text-xs font-medium text-purple-600 dark:text-purple-400 hover:underline"
                                                >
                                                    Manage in Settings
                                                </Link>
                                            </div>

                                            {addressSelectOptions.length > 1 && (
                                                <div className="mb-4">
                                                    <Select
                                                        label="Choose Saved Address"
                                                        value={selectedAddressId}
                                                        onChange={handleSelectSavedAddress}
                                                        options={addressSelectOptions}
                                                        variant="form"
                                                    />
                                                </div>
                                            )}

                                            <div className="mb-4">
                                                <Input
                                                    label="Street Address"
                                                    name="billing_address"
                                                    size="lg"
                                                    required
                                                    value={attendee.billing_address}
                                                    onChange={(val) => setAttendee({ ...attendee, billing_address: val })}
                                                    placeholder="123 Main Street"
                                                />
                                            </div>
                                            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-4">
                                                <Input
                                                    label="City"
                                                    name="city"
                                                    size="lg"
                                                    required
                                                    value={attendee.city}
                                                    onChange={(val) => setAttendee({ ...attendee, city: val })}
                                                    placeholder="City"
                                                />
                                                <Input
                                                    label="State"
                                                    name="state"
                                                    size="lg"
                                                    required
                                                    value={attendee.state}
                                                    onChange={(val) => setAttendee({ ...attendee, state: val })}
                                                    placeholder="State"
                                                />
                                                <Input
                                                    label="Zip Code"
                                                    name="zip_code"
                                                    size="lg"
                                                    required
                                                    value={attendee.zip_code}
                                                    onChange={(val) => setAttendee({ ...attendee, zip_code: val })}
                                                    placeholder="Postal / Zip code"
                                                />
                                            </div>

                                            {selectedAddressId === "__new__" && (
                                                <div className="mb-6 p-4 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50/70 dark:bg-gray-900/40 space-y-3">
                                                    <Checkbox
                                                        label="Save this address to my account for future bookings"
                                                        checked={saveNewAddress}
                                                        onChange={(checked) => setSaveNewAddress(checked)}
                                                    />
                                                    {saveNewAddress && (
                                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                                                            <Select
                                                                label="Address Qualifier"
                                                                value={newAddressLabel}
                                                                onChange={setNewAddressLabel}
                                                                options={ADDRESS_LABEL_OPTIONS}
                                                                variant="form"
                                                            />
                                                            {newAddressLabel === "Other" && (
                                                                <Input
                                                                    label="Custom Label"
                                                                    value={newAddressCustomLabel}
                                                                    onChange={setNewAddressCustomLabel}
                                                                    placeholder="e.g. Campus, Warehouse"
                                                                />
                                                            )}
                                                            <div className="sm:col-span-2">
                                                                <Checkbox
                                                                    label="Make this my default billing address"
                                                                    checked={newAddressIsDefault}
                                                                    onChange={(checked) => setNewAddressIsDefault(checked)}
                                                                />
                                                            </div>
                                                        </div>
                                                    )}
                                                </div>
                                            )}
                                        </>
                                    )}

                                    <div className="flex flex-col-reverse sm:flex-row sm:justify-between gap-3 pt-2">
                                        <Button
                                            type="button"
                                            variant="outline"
                                            size="lg"
                                            disabled={isFreeTicket && loading}
                                            onClick={handleBack}
                                            leftIcon={<ArrowLeftIcon />}
                                        >
                                            Back
                                        </Button>
                                        <Button
                                            type="submit"
                                            size="lg"
                                            loading={isFreeTicket && loading}
                                            loadingText="Confirming..."
                                            className="shadow-md hover:shadow-lg"
                                        >
                                            {isFreeTicket ? "Confirm Free Ticket" : "Continue to Payment"}
                                        </Button>
                                    </div>
                                </Form>
                            )}

                            {step === 3 && (
                                <div className="bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 p-5 sm:p-8 shadow-xs">
                                    <div className="mb-4">
                                        <h2 className="text-2xl font-bold text-gray-900 dark:text-gray-100">
                                            {isFreeTicket ? "Confirm Free Reservation" : "Confirm & Pay"}
                                        </h2>
                                    </div>

                                    <div className="mb-5 p-4 bg-gray-50 dark:bg-gray-900/40 border border-gray-200 dark:border-gray-700 rounded-xl flex flex-wrap items-center justify-between gap-3">
                                        <div className="text-xs space-y-0.5 min-w-0">
                                            <div className="font-semibold text-gray-900 dark:text-gray-100 truncate">
                                                {attendee.first_name} {attendee.last_name} • {attendee.email}
                                            </div>
                                            <div className="text-gray-500 dark:text-gray-400 truncate">
                                                {quantity} × {ticketType?.name} • {isFreeTicket ? "Free" : fmt(grandTotal)}
                                            </div>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setEditingAttendee(true);
                                                setStep(STEP.DETAILS);
                                            }}
                                            className="text-xs font-semibold text-purple-600 dark:text-purple-400 hover:underline cursor-pointer shrink-0"
                                        >
                                            Edit Attendee
                                        </button>
                                    </div>

                                    <div className="mb-6 p-4 bg-purple-50 dark:bg-purple-900/30 border border-purple-100 dark:border-purple-800 rounded-lg">
                                        <p className="text-sm text-gray-700 dark:text-gray-300">
                                            {isFreeTicket
                                                ? "This is a free admission ticket. Click below to instantly confirm your reservation."
                                                : activeGateway === "stripe"
                                                ? "Proceed to complete your payment securely via Stripe Checkout."
                                                : "Proceed to complete your payment securely with Razorpay."}
                                        </p>
                                    </div>

                                    {!isFreeTicket && ticketType?.price > 0 && (
                                        <div className="mb-6 space-y-5">
                                            {paymentPlatform === "both" && (
                                                <div className="space-y-3">
                                                    <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100">
                                                        Choose Payment Platform
                                                    </h3>
                                                    <div
                                                        role="radiogroup"
                                                        aria-label="Payment Platform"
                                                        className="grid grid-cols-1 sm:grid-cols-2 gap-3"
                                                    >
                                                        <button
                                                            type="button"
                                                            role="radio"
                                                            aria-checked={activeGateway === "razorpay"}
                                                            onClick={() => setUserSelectedGateway("razorpay")}
                                                            className={`w-full text-left p-4 rounded-xl border flex items-start justify-between gap-3 transition cursor-pointer ${
                                                                activeGateway === "razorpay"
                                                                    ? "border-purple-600 bg-purple-50/70 dark:bg-purple-900/25 ring-1 ring-purple-500"
                                                                    : "border-gray-200 dark:border-gray-700 hover:border-purple-300 dark:hover:border-purple-700"
                                                            }`}
                                                        >
                                                            <div className="space-y-1">
                                                                <p className="text-sm font-semibold text-gray-900 dark:text-gray-100">
                                                                    Razorpay (UPI / Indian Cards / Netbanking)
                                                                </p>
                                                                <p className="text-xs text-gray-500 dark:text-gray-400">
                                                                    Recommended for INR payments, UPI apps, and Indian banks
                                                                </p>
                                                            </div>
                                                            <span
                                                                className={`mt-0.5 w-4 h-4 rounded-full border-2 shrink-0 flex items-center justify-center ${
                                                                    activeGateway === "razorpay"
                                                                        ? "border-purple-600"
                                                                        : "border-gray-300 dark:border-gray-600"
                                                                }`}
                                                            >
                                                                {activeGateway === "razorpay" && (
                                                                    <span className="w-2 h-2 rounded-full bg-purple-600" />
                                                                )}
                                                            </span>
                                                        </button>

                                                        <button
                                                            type="button"
                                                            role="radio"
                                                            aria-checked={activeGateway === "stripe"}
                                                            onClick={() => setUserSelectedGateway("stripe")}
                                                            className={`w-full text-left p-4 rounded-xl border flex items-start justify-between gap-3 transition cursor-pointer ${
                                                                activeGateway === "stripe"
                                                                    ? "border-purple-600 bg-purple-50/70 dark:bg-purple-900/25 ring-1 ring-purple-500"
                                                                    : "border-gray-200 dark:border-gray-700 hover:border-purple-300 dark:hover:border-purple-700"
                                                            }`}
                                                        >
                                                            <div className="space-y-1">
                                                                <p className="text-sm font-semibold text-gray-900 dark:text-gray-100">
                                                                    Stripe (Global Cards &amp; Wallets)
                                                                </p>
                                                                <p className="text-xs text-gray-500 dark:text-gray-400">
                                                                    Recommended for international cards, Apple Pay, and Google Pay
                                                                </p>
                                                            </div>
                                                            <span
                                                                className={`mt-0.5 w-4 h-4 rounded-full border-2 shrink-0 flex items-center justify-center ${
                                                                    activeGateway === "stripe"
                                                                        ? "border-purple-600"
                                                                        : "border-gray-300 dark:border-gray-600"
                                                                }`}
                                                            >
                                                                {activeGateway === "stripe" && (
                                                                    <span className="w-2 h-2 rounded-full bg-purple-600" />
                                                                )}
                                                            </span>
                                                        </button>
                                                    </div>
                                                </div>
                                            )}

                                            {enabledMethodPills.length > 0 && (
                                                <div className="p-4 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50/60 dark:bg-gray-900/30 space-y-2.5">
                                                    <div className="flex items-center justify-between gap-2 flex-wrap">
                                                        <span className="text-xs font-semibold uppercase tracking-wider text-gray-600 dark:text-gray-400">
                                                            Enabled Payment Methods
                                                        </span>
                                                        <span className="text-[11px] text-gray-500 dark:text-gray-400">
                                                            Handled securely via {activeGateway === "stripe" ? "Stripe" : "Razorpay"}
                                                        </span>
                                                    </div>
                                                    <div className="flex flex-wrap gap-2">
                                                        {enabledMethodPills.map((label) => (
                                                            <span
                                                                key={label}
                                                                className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200 border border-gray-200 dark:border-gray-700 shadow-2xs"
                                                            >
                                                                {label}
                                                            </span>
                                                        ))}
                                                    </div>
                                                </div>
                                            )}
                                        </div>
                                    )}
                                    <div className="flex flex-col-reverse sm:flex-row sm:justify-between sm:items-center gap-3 mt-6">
                                        <Button
                                            type="button"
                                            variant="outline"
                                            size="lg"
                                            disabled={loading}
                                            onClick={handleBack}
                                            leftIcon={<ArrowLeftIcon />}
                                        >
                                            Back
                                        </Button>
                                        <Button
                                            type="button"
                                            size="lg"
                                            loading={loading}
                                            loadingText="Processing..."
                                            onClick={handleCompleteBooking}
                                            className="px-8 shadow-md hover:shadow-lg"
                                        >
                                            {isFreeTicket ? "Confirm Free Ticket" : `Confirm & Pay ${fmt(grandTotal)}`}
                                        </Button>
                                    </div>
                                </div>
                            )}

                            {/* Step 4: Confirmation */}
                            {step === 4 && (
                                <div className="bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 p-5 sm:p-8 text-center shadow-xs">
                                    <div className="w-20 h-20 bg-green-100 dark:bg-green-900/50 rounded-full flex items-center justify-center mx-auto mb-6">
                                        <SuccessIcon size={32} className="text-green-600 dark:text-green-400" />
                                    </div>
                                    <h2 className="text-2xl sm:text-3xl font-bold text-gray-900 dark:text-gray-100 mb-4">Booking Confirmed!</h2>
                                    <p className="text-gray-600 dark:text-gray-300 mb-4 wrap-break-word">
                                        Your tickets have been booked successfully. A confirmation email has been sent to {attendee.email}.
                                    </p>
                                    {autoDownloaded && (
                                        <p className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 px-3 py-1 rounded-full mb-6">
                                            <DownloadIcon size={14} />
                                            Ticket PDF automatically downloaded to your device.
                                        </p>
                                    )}

                                    <div className="bg-gray-50 dark:bg-gray-900/50 border border-gray-200 dark:border-gray-700 rounded-lg p-4 sm:p-6 mb-6 text-left">
                                        <h3 className="text-center font-bold text-gray-900 dark:text-gray-100 mb-4">Booking Details</h3>
                                        <div className="space-y-3 text-sm">
                                            <div className="flex justify-between gap-4">
                                                <span className="text-gray-500 dark:text-gray-400 shrink-0">Event:</span>
                                                <span className="font-medium text-gray-900 dark:text-gray-100 text-right wrap-break-word">{event.title}</span>
                                            </div>
                                            <div className="flex justify-between gap-4">
                                                <span className="text-gray-500 dark:text-gray-400 shrink-0">Date & Time:</span>
                                                <span className="font-medium text-gray-900 dark:text-gray-100 text-right">{schedule.dateStr} at {schedule.timeStr} ({timezone})</span>
                                            </div>
                                            <div className="flex justify-between gap-4">
                                                <span className="text-gray-500 dark:text-gray-400 shrink-0">Venue:</span>
                                                <span className="font-medium text-gray-900 dark:text-gray-100 text-right wrap-break-word">{displayLocation}</span>
                                            </div>
                                            <div className="flex justify-between gap-4">
                                                <span className="text-gray-500 dark:text-gray-400 shrink-0">Tickets:</span>
                                                <span className="font-medium text-gray-900 dark:text-gray-100 text-right">{quantity} × {ticketType?.name || "Standard"}</span>
                                            </div>
                                            <div className="flex justify-between gap-4 border-t border-gray-200 dark:border-gray-700 pt-3">
                                                <span className="font-semibold text-gray-900 dark:text-gray-100">Total:</span>
                                                <span className="font-bold text-purple-600 dark:text-purple-400">{isFreeTicket ? "Free" : fmt(grandTotal)}</span>
                                            </div>
                                        </div>
                                    </div>

                                    {confirmedBooking && (
                                        <div className="mb-6">
                                            <TicketPassCard
                                                booking={confirmedBooking}
                                                event={event}
                                                onDownloadPdf={handleDownloadTicket}
                                            />
                                        </div>
                                    )}

                                    <div className="space-y-4">
                                        {bookingId && (
                                            <>
                                                <button
                                                    type="button"
                                                    onClick={handleDownloadTicket}
                                                    className="flex items-center justify-center gap-2 font-medium rounded-lg transition-all duration-200 whitespace-nowrap cursor-pointer border-2 border-purple-600 text-purple-600 dark:text-purple-400 hover:bg-purple-600 hover:text-white px-6 py-3 text-base w-full"
                                                >
                                                    <DownloadIcon size={18} />
                                                    Download Ticket (PDF)
                                                </button>

                                                <Link
                                                    to="/mybookings"
                                                    onClick={() => {
                                                        clearPendingPayment();
                                                        clearLastBookingId();
                                                    }}
                                                    className="flex items-center justify-center gap-2 font-medium rounded-lg transition-all duration-200 whitespace-nowrap cursor-pointer bg-linear-to-r from-purple-600 to-pink-600 text-white hover:opacity-95 px-6 py-3 text-base w-full"
                                                >
                                                    <BookingsIcon size={18} />
                                                    Go to My Bookings
                                                </Link>

                                                {(event.location?.mode === "online" || event.location?.mode === "hybrid") &&
                                                    event.location?.online?.joinUrl && (
                                                    <div className="bg-blue-50 dark:bg-blue-900/30 border border-blue-200 dark:border-blue-800 p-4 rounded-lg">
                                                        <p className="font-medium text-blue-900 dark:text-blue-200">Join Link</p>
                                                        <a
                                                            href={event.location.online.joinUrl}
                                                            target="_blank"
                                                            rel="noreferrer"
                                                            className="text-purple-600 dark:text-purple-400 underline"
                                                        >
                                                            Join Online Event
                                                        </a>
                                                    </div>
                                                )}
                                            </>
                                        )}
                                        <Link
                                            to="/"
                                            className="flex items-center justify-center gap-2 font-medium rounded-lg transition-all duration-200 whitespace-nowrap cursor-pointer border-2 border-purple-600 text-purple-600 dark:text-purple-400 hover:bg-purple-600 hover:text-white px-6 py-3 text-base w-full"
                                        >
                                            <HomeOutlineIcon className="mr-2" />
                                            Back to Home
                                        </Link>
                                    </div>
                                </div>
                            )}
                        </div>

                        {/* Right Side: Order Summary */}
                        <div className="lg:col-span-1">
                            <div className="sticky top-24">
                                <div className="bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 p-5 sm:p-6 shadow-xs">
                                    <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100 mb-4">Order Summary</h3>
                                    <div className="flex items-start space-x-4 mb-6">
                                        <img
                                            alt={event.title}
                                            className="w-16 h-16 object-cover rounded-lg shrink-0"
                                            src={event.images?.card?.url}
                                        />
                                        <div className="flex-1 min-w-0">
                                            <h4 className="font-medium text-gray-900 dark:text-gray-100 mb-1 wrap-break-word">{event.title}</h4>
                                            <p className="text-sm text-gray-600 dark:text-gray-400">{schedule.dateStr} • {schedule.timeStr} ({timezone})</p>
                                            <p className="text-sm text-gray-600 dark:text-gray-400 wrap-break-word">{displayLocation}</p>
                                        </div>
                                    </div>

                                    <div className="border-t border-gray-200 dark:border-gray-700 pt-4 mb-4">
                                        {ticketType && (
                                            <div className="flex justify-between items-center mb-2 gap-3">
                                                <span className="text-gray-600 dark:text-gray-300">
                                                    {ticketType.name} × {quantity}
                                                </span>
                                                <span className="font-medium text-gray-900 dark:text-gray-100 shrink-0">
                                                    {isFreeTicket ? "Free" : fmt(totalPrice)}
                                                </span>
                                            </div>
                                        )}
                                        {!isFreeTicket && (
                                            <>
                                                <div className="flex justify-between items-center mb-2 gap-3">
                                                    <span className="text-gray-600 dark:text-gray-400">Service Fee</span>
                                                    <span className="font-medium text-gray-900 dark:text-gray-100 shrink-0">{fmt(serviceFee)}</span>
                                                </div>
                                                <div className="flex justify-between items-center mb-4 gap-3">
                                                    <span className="text-gray-600 dark:text-gray-400">Tax</span>
                                                    <span className="font-medium text-gray-900 dark:text-gray-100 shrink-0">{fmt(tax)}</span>
                                                </div>
                                            </>
                                        )}
                                        <div className="border-t border-gray-200 dark:border-gray-700 pt-4 mt-2">
                                            <div className="flex justify-between items-center">
                                                <span className="text-lg font-bold text-gray-900 dark:text-gray-100">Total</span>
                                                <span className="text-lg font-bold text-purple-600 dark:text-purple-400">
                                                    {isFreeTicket ? "Free" : fmt(grandTotal)}
                                                </span>
                                            </div>
                                        </div>
                                    </div>

                                    <div className="flex flex-wrap justify-center gap-4 text-green-600 dark:text-green-400 text-sm">
                                        <div className="flex items-center">
                                            <SecureIcon className="mr-1" />
                                            <span>Secure</span>
                                        </div>
                                        {!isFreeTicket && (
                                            <div className="flex items-center">
                                                <RefundIcon className="mr-1" />
                                                <span>Refundable</span>
                                            </div>
                                        )}
                                        <div className="flex items-center">
                                            <VerifiedIcon className="mr-1" />
                                            <span>Verified</span>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
            <Toast message={toast} type={toast?.toLowerCase().includes("failed") || toast?.toLowerCase().includes("could not") ? "error" : "success"} onClose={() => setToast(null)} />
        </>
    );
}
