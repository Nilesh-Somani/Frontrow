import { useCallback, useEffect, useMemo, useState } from "react";
import { useSelector } from "react-redux";
import axios from "../api/axios";
import AdminShell from "../layouts/AdminShell";
import { Button, Input, Modal, SaveButton, Toast, Toggle } from "../ui";
import { hasPermission } from "../utils/permissions";
import { usePreferences } from "../hooks/usePreferences";
import { usePageTitle } from "../hooks/usePageTitle";
import { formatDateTimeInTimezone } from "../utils/timezone";
import {
    GlobeIcon,
    SecurityIcon,
    InfoIcon,
    DeleteIcon,
    CardIcon,
    GoogleIcon,
    ArrowDownIcon,
    ArrowUpIcon,
    CheckIcon,
} from "../components/Icon";

const PAYMENT_PLATFORMS = [
    {
        id: "razorpay",
        title: "Razorpay (India & International)",
        description:
            "Recommended for INR domestic UPI, Netbanking, Wallets, EMI, Pay Later, and international cards via Razorpay.",
    },
    {
        id: "stripe",
        title: "Stripe (Global Cards & Wallets)",
        description:
            "Global card and wallet checkout powered by Stripe for multi-currency international attendees.",
    },
    {
        id: "both",
        title: "Dual Gateway (Razorpay India + Stripe Global)",
        description:
            "Routes domestic Indian payments through Razorpay while offering Stripe for global card & wallet checkouts.",
    },
];

const PAYMENT_METHOD_DEFINITIONS = [
    {
        key: "card",
        label: "Credit / Debit Cards (card)",
        description: "Visa, Mastercard, RuPay, Amex, and global debit/credit cards.",
    },
    {
        key: "upi",
        label: "UPI QR / Intent (upi)",
        description: "Google Pay, PhonePe, Paytm, BHIM, and UPI ID / QR instant checkout.",
    },
    {
        key: "netbanking",
        label: "Netbanking (netbanking)",
        description: "Direct online bank transfers across major Indian banks.",
    },
    {
        key: "wallet",
        label: "Mobile Wallets (wallet)",
        description: "Supported digital wallets and one-tap wallet balances.",
    },
    {
        key: "emi",
        label: "EMI (emi)",
        description: "Credit/debit card installment plans for eligible ticket totals.",
    },
    {
        key: "paylater",
        label: "Pay Later (paylater)",
        description: "Buy-now-pay-later providers supported during checkout.",
    },
];

const DEFAULT_ENABLED_PAYMENT_METHODS = {
    card: true,
    upi: true,
    netbanking: true,
    wallet: true,
    emi: true,
    paylater: true,
};

function normalizeEnabledPaymentMethods(raw) {
    if (Array.isArray(raw)) {
        const set = new Set(raw.map((item) => String(item).trim().toLowerCase()));
        return PAYMENT_METHOD_DEFINITIONS.reduce((acc, def) => {
            acc[def.key] = set.has(def.key);
            return acc;
        }, {});
    }
    if (raw && typeof raw === "object") {
        return PAYMENT_METHOD_DEFINITIONS.reduce((acc, def) => {
            acc[def.key] = raw[def.key] !== undefined ? Boolean(raw[def.key]) : true;
            return acc;
        }, {});
    }
    return { ...DEFAULT_ENABLED_PAYMENT_METHODS };
}

function clampRetentionDays(value, fallback = 30) {
    const parsed = Number(value);
    if (!Number.isFinite(parsed)) return fallback;
    return Math.min(365, Math.max(7, Math.round(parsed)));
}

function normalizeCleanupPreview(rawData, fallbackErrorDays = 30, fallbackAuditDays = 30) {
    const payload = rawData?.preview || rawData || {};
    const errObj = payload.errorLogs || payload.error || {};
    const auditObj = payload.auditLogs || payload.audit || {};

    const errorToDelete = Number(
        errObj.toDelete ??
            errObj.deletable ??
            errObj.unmarked ??
            errObj.unmarkedCount ??
            errObj.deleteCount ??
            payload.errorLogsToDelete ??
            payload.unmarkedErrorLogs ??
            0
    );
    const errorPreserved = Number(
        errObj.preserved ??
            errObj.preservedCount ??
            errObj.marked ??
            errObj.markedCount ??
            payload.preservedErrorLogs ??
            payload.markedErrorLogs ??
            0
    );
    const errorRetentionDays = Number(
        errObj.retentionDays ?? payload.errorLogRetentionDays ?? fallbackErrorDays
    );

    const auditToDelete = Number(
        auditObj.toDelete ??
            auditObj.deletable ??
            auditObj.unmarked ??
            auditObj.unmarkedCount ??
            auditObj.deleteCount ??
            payload.auditLogsToDelete ??
            payload.unmarkedAuditLogs ??
            0
    );
    const auditPreserved = Number(
        auditObj.preserved ??
            auditObj.preservedCount ??
            auditObj.marked ??
            auditObj.markedCount ??
            payload.preservedAuditLogs ??
            payload.markedAuditLogs ??
            0
    );
    const auditRetentionDays = Number(
        auditObj.retentionDays ?? payload.auditLogRetentionDays ?? fallbackAuditDays
    );

    return {
        errorLogs: {
            toDelete: Number.isFinite(errorToDelete) ? errorToDelete : 0,
            preserved: Number.isFinite(errorPreserved) ? errorPreserved : 0,
            retentionDays: Number.isFinite(errorRetentionDays) ? errorRetentionDays : fallbackErrorDays,
        },
        auditLogs: {
            toDelete: Number.isFinite(auditToDelete) ? auditToDelete : 0,
            preserved: Number.isFinite(auditPreserved) ? auditPreserved : 0,
            retentionDays: Number.isFinite(auditRetentionDays) ? auditRetentionDays : fallbackAuditDays,
        },
    };
}

export default function AdminWebsiteSettings() {
    usePageTitle("Website Settings");
    const user = useSelector((state) => state.auth?.user);
    const { timezone, language, dateFormat } = usePreferences();

    const isPermitted = Boolean(
        user?.role === "headAdmin" ||
            hasPermission(user, ["settings_manage", "permissions_manage"])
    );

    const [loading, setLoading] = useState(isPermitted);
    const [saving, setSaving] = useState(false);
    const [loadError, setLoadError] = useState("");
    const [toast, setToast] = useState(null);

    // Payment Platform & Gateway Modes
    const [paymentPlatform, setPaymentPlatform] = useState("razorpay");
    const [razorpayMode, setRazorpayMode] = useState("test");
    const [stripeMode, setStripeMode] = useState("test");
    const [razorpayModes, setRazorpayModes] = useState({
        test: { enabled: true, keyId: "" },
        live: { enabled: false, keyId: "" },
    });
    const [stripeModes, setStripeModes] = useState({
        test: { enabled: false, publishableKey: "" },
        live: { enabled: false, publishableKey: "" },
    });
    const [showStripeGuide, setShowStripeGuide] = useState(false);

    // Payment Method Toggles
    const [enabledPaymentMethods, setEnabledPaymentMethods] = useState({
        ...DEFAULT_ENABLED_PAYMENT_METHODS,
    });

    // Authentication Methods
    const [googleAuthEnabled, setGoogleAuthEnabled] = useState(true);
    const [googleOAuthConfigured, setGoogleOAuthConfigured] = useState(null);

    // Log Retention & Cleanup state
    const [autoCleanLogsEnabled, setAutoCleanLogsEnabled] = useState(false);
    const [errorLogRetentionDays, setErrorLogRetentionDays] = useState("30");
    const [auditLogRetentionDays, setAuditLogRetentionDays] = useState("30");
    const [lastCleanupAt, setLastCleanupAt] = useState(null);
    const [lastCleanupSummary, setLastCleanupSummary] = useState(null);

    // Cleanup preview & confirmation modal
    const [cleanupPreview, setCleanupPreview] = useState(null);
    const [previewLoading, setPreviewLoading] = useState(false);
    const [cleanupModalOpen, setCleanupModalOpen] = useState(false);
    const [cleanupRunning, setCleanupRunning] = useState(false);

    const applySettingsResponse = useCallback((raw) => {
        const data = raw?.data ?? raw ?? {};
        const settings = data.settings || data;
        const gw = data.paymentGateway || settings.paymentGateway || {};
        const rzpGw = gw.razorpay || data.razorpayGateway || gw;
        const strGw = gw.stripe || data.stripeGateway || {};

        const resolvedPlatform =
            settings.paymentPlatform || data.paymentPlatform || gw.platform || "razorpay";
        setPaymentPlatform(
            ["razorpay", "stripe", "both"].includes(resolvedPlatform) ? resolvedPlatform : "razorpay"
        );

        const resolvedRzpMode =
            rzpGw.activeMode ||
            rzpGw.defaultMode ||
            gw.activeMode ||
            settings.razorpayMode ||
            settings.paymentMode ||
            (settings.razorpayTestMode === false ? "live" : "test") ||
            "test";
        setRazorpayMode(resolvedRzpMode === "live" ? "live" : "test");

        const resolvedStripeMode =
            strGw.activeMode || strGw.defaultMode || settings.stripeMode || "test";
        setStripeMode(resolvedStripeMode === "live" ? "live" : "test");

        setRazorpayModes({
            test: {
                enabled: rzpGw.modes?.test?.enabled ?? gw.modes?.test?.enabled ?? true,
                keyId: rzpGw.modes?.test?.keyId || gw.modes?.test?.keyId || "",
            },
            live: {
                enabled: Boolean(rzpGw.modes?.live?.enabled ?? gw.modes?.live?.enabled),
                keyId: rzpGw.modes?.live?.keyId || gw.modes?.live?.keyId || "",
            },
        });

        setStripeModes({
            test: {
                enabled: Boolean(strGw.modes?.test?.enabled ?? strGw.test?.enabled),
                publishableKey:
                    strGw.modes?.test?.publishableKey || strGw.modes?.test?.keyId || "",
            },
            live: {
                enabled: Boolean(strGw.modes?.live?.enabled ?? strGw.live?.enabled),
                publishableKey:
                    strGw.modes?.live?.publishableKey || strGw.modes?.live?.keyId || "",
            },
        });

        const rawMethods = settings.enabledPaymentMethods ?? data.enabledPaymentMethods;
        if (rawMethods) {
            const normalized = normalizeEnabledPaymentMethods(rawMethods);
            const activeCount = Object.values(normalized).filter(Boolean).length;
            setEnabledPaymentMethods(
                activeCount > 0 ? normalized : { ...DEFAULT_ENABLED_PAYMENT_METHODS }
            );
        }

        const resolvedGoogleEnabled =
            settings.googleAuthEnabled ?? data.googleAuthEnabled;
        if (resolvedGoogleEnabled !== undefined) {
            setGoogleAuthEnabled(Boolean(resolvedGoogleEnabled));
        }

        const configuredFlag =
            data.oauth?.google?.configured ??
            settings.oauth?.google?.configured ??
            data.googleOAuthConfigured;
        if (configuredFlag !== undefined) {
            setGoogleOAuthConfigured(Boolean(configuredFlag));
        }

        setAutoCleanLogsEnabled(
            Boolean(settings.autoCleanLogsEnabled ?? data.autoCleanLogsEnabled)
        );
        setErrorLogRetentionDays(
            String(
                clampRetentionDays(
                    settings.errorLogRetentionDays ?? data.errorLogRetentionDays ?? 30,
                    30
                )
            )
        );
        setAuditLogRetentionDays(
            String(
                clampRetentionDays(
                    settings.auditLogRetentionDays ?? data.auditLogRetentionDays ?? 30,
                    30
                )
            )
        );
        setLastCleanupAt(
            settings.lastLogCleanupAt ||
                settings.lastCleanupAt ||
                data.lastLogCleanupAt ||
                data.lastCleanupAt ||
                null
        );
        setLastCleanupSummary(
            settings.lastLogCleanupSummary ||
                settings.lastCleanupSummary ||
                data.lastLogCleanupSummary ||
                data.lastCleanupSummary ||
                null
        );
    }, []);

    const loadAllData = useCallback(async () => {
        if (!isPermitted) {
            setLoading(false);
            return;
        }
        setLoading(true);
        setLoadError("");
        try {
            const [settingsRes, previewRes, providersRes] = await Promise.allSettled([
                axios.get("/admin/settings"),
                axios.get("/admin/logs/cleanup-preview", { params: { target: "both" } }),
                axios.get("/auth/oauth/providers"),
            ]);

            if (settingsRes.status === "fulfilled") {
                applySettingsResponse(settingsRes.value.data);
            } else {
                setLoadError(
                    settingsRes.reason?.response?.data?.message ||
                        "Failed to load website settings."
                );
            }

            if (previewRes.status === "fulfilled") {
                const pData = previewRes.value.data?.data ?? previewRes.value.data;
                setCleanupPreview(normalizeCleanupPreview(pData));
            }

            if (providersRes.status === "fulfilled") {
                const gProvider =
                    providersRes.value.data?.data?.providers?.google ||
                    providersRes.value.data?.providers?.google;
                if (gProvider && gProvider.configured !== undefined) {
                    setGoogleOAuthConfigured((prev) =>
                        prev !== null ? prev : Boolean(gProvider.configured)
                    );
                }
            }
        } catch (err) {
            setLoadError(err?.response?.data?.message || "Failed to load website settings.");
        } finally {
            setLoading(false);
        }
    }, [isPermitted, applySettingsResponse]);

    useEffect(() => {
        if (!isPermitted) return;
        let cancelled = false;
        (async () => {
            try {
                const [settingsRes, previewRes, providersRes] = await Promise.allSettled([
                    axios.get("/admin/settings"),
                    axios.get("/admin/logs/cleanup-preview", { params: { target: "both" } }),
                    axios.get("/auth/oauth/providers"),
                ]);
                if (cancelled) return;

                if (settingsRes.status === "fulfilled") {
                    applySettingsResponse(settingsRes.value.data);
                } else {
                    setLoadError(
                        settingsRes.reason?.response?.data?.message ||
                            "Failed to load website settings."
                    );
                }

                if (previewRes.status === "fulfilled") {
                    const pData = previewRes.value.data?.data ?? previewRes.value.data;
                    setCleanupPreview(normalizeCleanupPreview(pData));
                }

                if (providersRes.status === "fulfilled") {
                    const gProvider =
                        providersRes.value.data?.data?.providers?.google ||
                        providersRes.value.data?.providers?.google;
                    if (gProvider && gProvider.configured !== undefined) {
                        setGoogleOAuthConfigured((prev) =>
                            prev !== null ? prev : Boolean(gProvider.configured)
                        );
                    }
                }
            } catch (err) {
                if (!cancelled) {
                    setLoadError(
                        err?.response?.data?.message || "Failed to load website settings."
                    );
                }
            } finally {
                if (!cancelled) {
                    setLoading(false);
                }
            }
        })();
        return () => {
            cancelled = true;
        };
    }, [isPermitted, applySettingsResponse]);

    const showMessage = useCallback((message, type = "success") => {
        setToast({ message, type });
    }, []);

    const activeMethodCount = useMemo(
        () => Object.values(enabledPaymentMethods).filter(Boolean).length,
        [enabledPaymentMethods]
    );

    const handleTogglePaymentMethod = (methodKey, nextChecked) => {
        if (!nextChecked && activeMethodCount <= 1 && enabledPaymentMethods[methodKey]) {
            showMessage("At least one payment method must remain enabled.", "error");
            return;
        }
        setEnabledPaymentMethods((prev) => ({
            ...prev,
            [methodKey]: nextChecked,
        }));
    };

    const razorpayTestEnabled = Boolean(razorpayModes.test?.enabled);
    const razorpayLiveEnabled = Boolean(razorpayModes.live?.enabled);
    const stripeTestEnabled = Boolean(stripeModes.test?.enabled);
    const stripeLiveEnabled = Boolean(stripeModes.live?.enabled);

    const parsedErrorDays = Number(errorLogRetentionDays);
    const parsedAuditDays = Number(auditLogRetentionDays);
    const errorDaysInvalid =
        !Number.isFinite(parsedErrorDays) || parsedErrorDays < 7 || parsedErrorDays > 365;
    const auditDaysInvalid =
        !Number.isFinite(parsedAuditDays) || parsedAuditDays < 7 || parsedAuditDays > 365;

    const handleSaveSettings = async () => {
        if (errorDaysInvalid || auditDaysInvalid) {
            showMessage("Retention days must be between 7 and 365.", "error");
            return;
        }
        if (activeMethodCount === 0) {
            showMessage("At least one payment method must remain enabled.", "error");
            return;
        }
        if (
            (paymentPlatform === "razorpay" || paymentPlatform === "both") &&
            razorpayMode === "live" &&
            !razorpayLiveEnabled
        ) {
            showMessage(
                "Razorpay Live Mode cannot be activated because Razorpay Live keys are not configured on the server.",
                "error"
            );
            return;
        }
        if (
            (paymentPlatform === "stripe" || paymentPlatform === "both") &&
            stripeMode === "live" &&
            !stripeLiveEnabled
        ) {
            showMessage(
                "Stripe Live Mode cannot be activated because Stripe Live keys are not configured on the server.",
                "error"
            );
            return;
        }

        setSaving(true);
        try {
            const safeErrorDays = clampRetentionDays(parsedErrorDays, 30);
            const safeAuditDays = clampRetentionDays(parsedAuditDays, 30);

            const res = await axios.put("/admin/settings", {
                paymentPlatform,
                paymentMode: razorpayMode,
                razorpayMode,
                activeMode: razorpayMode,
                stripeMode,
                enabledPaymentMethods,
                googleAuthEnabled,
                autoCleanLogsEnabled,
                errorLogRetentionDays: safeErrorDays,
                auditLogRetentionDays: safeAuditDays,
            });

            if (res.data) {
                applySettingsResponse(res.data);
            }

            try {
                const previewRes = await axios.get("/admin/logs/cleanup-preview", {
                    params: { target: "both" },
                });
                const pData = previewRes.data?.data ?? previewRes.data;
                setCleanupPreview(normalizeCleanupPreview(pData, safeErrorDays, safeAuditDays));
            } catch {
                // Non-blocking
            }

            showMessage("Website settings updated successfully.", "success");
        } catch (err) {
            showMessage(
                err?.response?.data?.message || "Failed to update website settings.",
                "error"
            );
        } finally {
            setSaving(false);
        }
    };

    const handleOpenCleanupModal = async () => {
        setPreviewLoading(true);
        try {
            const res = await axios.get("/admin/logs/cleanup-preview", {
                params: { target: "both" },
            });
            const pData = res.data?.data ?? res.data;
            setCleanupPreview(
                normalizeCleanupPreview(
                    pData,
                    clampRetentionDays(errorLogRetentionDays, 30),
                    clampRetentionDays(auditLogRetentionDays, 30)
                )
            );
            setCleanupModalOpen(true);
        } catch (err) {
            showMessage(
                err?.response?.data?.message || "Failed to preview logs for cleanup.",
                "error"
            );
        } finally {
            setPreviewLoading(false);
        }
    };

    const handleConfirmCleanup = async () => {
        setCleanupRunning(true);
        try {
            const res = await axios.post("/admin/logs/cleanup", {
                target: "both",
                confirmed: true,
                errorLogRetentionDays: clampRetentionDays(errorLogRetentionDays, 30),
                auditLogRetentionDays: clampRetentionDays(auditLogRetentionDays, 30),
            });

            const resData = res.data?.data ?? res.data ?? {};
            const deletedErr = Number(
                resData.deletedErrorLogs ?? resData.errorLogsDeleted ?? resData.deleted?.errorLogs ?? 0
            );
            const deletedAudit = Number(
                resData.deletedAuditLogs ?? resData.auditLogsDeleted ?? resData.deleted?.auditLogs ?? 0
            );

            setLastCleanupAt(
                resData.cleanedAt || resData.lastLogCleanupAt || new Date().toISOString()
            );
            setLastCleanupSummary(
                resData.summary ||
                    `Deleted ${deletedErr} unmarked error log(s) and ${deletedAudit} unmarked audit log(s).`
            );
            setCleanupModalOpen(false);

            try {
                const previewRes = await axios.get("/admin/logs/cleanup-preview", {
                    params: { target: "both" },
                });
                const pData = previewRes.data?.data ?? previewRes.data;
                setCleanupPreview(
                    normalizeCleanupPreview(
                        pData,
                        clampRetentionDays(errorLogRetentionDays, 30),
                        clampRetentionDays(auditLogRetentionDays, 30)
                    )
                );
            } catch {
                // Non-blocking
            }

            showMessage(
                res.data?.message ||
                    `Log cleanup completed (${deletedErr} error, ${deletedAudit} audit logs removed).`,
                "success"
            );
        } catch (err) {
            showMessage(
                err?.response?.data?.message || "Failed to execute log cleanup.",
                "error"
            );
        } finally {
            setCleanupRunning(false);
        }
    };

    const formattedLastCleanup = lastCleanupAt
        ? formatDateTimeInTimezone(
              lastCleanupAt,
              timezone,
              { dateFormat, includeTimezone: true },
              language
          )
        : "Never run yet";

    const totalToDelete =
        (cleanupPreview?.errorLogs?.toDelete || 0) + (cleanupPreview?.auditLogs?.toDelete || 0);
    const totalPreserved =
        (cleanupPreview?.errorLogs?.preserved || 0) + (cleanupPreview?.auditLogs?.preserved || 0);

    const showRazorpayControls = paymentPlatform === "razorpay" || paymentPlatform === "both";
    const showStripeControls = paymentPlatform === "stripe" || paymentPlatform === "both";

    return (
        <AdminShell>
            <main className="flex-1 min-w-0 bg-gray-50 dark:bg-gray-900 py-6 lg:py-8 pb-16">
                <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
                    {!isPermitted ? (
                        <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 p-8 shadow-xs text-center max-w-xl mx-auto space-y-3">
                            <div className="w-12 h-12 rounded-full bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400 flex items-center justify-center mx-auto">
                                <SecurityIcon size={22} />
                            </div>
                            <h1 className="text-lg font-bold text-gray-900 dark:text-gray-100">
                                Access Restricted
                            </h1>
                            <p className="text-sm text-gray-600 dark:text-gray-400">
                                Website Settings are restricted to Head Admin or administrators with Settings / Permissions management access.
                            </p>
                        </div>
                    ) : (
                        <>
                            {/* Page Header Card */}
                            <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 p-6 shadow-xs">
                                <div className="flex flex-wrap items-start justify-between gap-4">
                                    <div className="flex items-start gap-3.5">
                                        <div className="w-11 h-11 rounded-xl bg-purple-100 dark:bg-purple-900/50 text-purple-700 dark:text-purple-300 flex items-center justify-center shrink-0">
                                            <GlobeIcon size={22} />
                                        </div>
                                        <div>
                                            <div className="flex items-center gap-2.5 flex-wrap">
                                                <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-100">
                                                    Website Settings
                                                </h1>
                                                <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-purple-50 dark:bg-purple-950/50 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800">
                                                    Admin Console
                                                </span>
                                            </div>
                                            <p className="mt-1 text-sm text-gray-600 dark:text-gray-400">
                                                Manage payment gateways, checkout methods, Google OAuth access, and platform log retention policies.
                                            </p>
                                        </div>
                                    </div>

                                    {!loading && (
                                        <SaveButton
                                            onClick={handleSaveSettings}
                                            loading={saving}
                                            disabled={saving || errorDaysInvalid || auditDaysInvalid}
                                        >
                                            Save Website Settings
                                        </SaveButton>
                                    )}
                                </div>

                                {loadError && (
                                    <div className="mt-4 p-3.5 rounded-xl border border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-950/40 flex flex-wrap items-center justify-between gap-3">
                                        <p className="text-xs font-medium text-red-700 dark:text-red-300">
                                            {loadError}
                                        </p>
                                        <Button
                                            type="button"
                                            size="sm"
                                            variant="secondary"
                                            onClick={loadAllData}
                                        >
                                            Retry
                                        </Button>
                                    </div>
                                )}
                            </div>

                            {loading ? (
                                <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 p-10 text-center text-sm text-gray-500 dark:text-gray-400">
                                    Loading platform settings...
                                </div>
                            ) : (
                                <>
                                    {/* 1. Payment Platform Selection */}
                                    <section className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 p-6 space-y-5 shadow-xs">
                                        <div className="flex flex-wrap items-start justify-between gap-3">
                                            <div>
                                                <h2 className="text-base font-semibold text-gray-900 dark:text-gray-100">
                                                    Payment Platform Selection
                                                </h2>
                                                <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                                                    Choose which payment gateway powers attendee ticket checkouts across the platform.
                                                </p>
                                            </div>
                                            <div className="flex flex-wrap items-center gap-2">
                                                <span
                                                    className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border ${
                                                        razorpayTestEnabled || razorpayLiveEnabled
                                                            ? "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800"
                                                            : "bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 border-red-200 dark:border-red-800"
                                                    }`}
                                                >
                                                    Razorpay:{" "}
                                                    {razorpayLiveEnabled
                                                        ? "Test & Live Keys Ready"
                                                        : razorpayTestEnabled
                                                        ? "Test Keys Ready"
                                                        : "Not Configured"}
                                                </span>
                                                <span
                                                    className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border ${
                                                        stripeTestEnabled || stripeLiveEnabled
                                                            ? "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800"
                                                            : "bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800"
                                                    }`}
                                                >
                                                    Stripe:{" "}
                                                    {stripeLiveEnabled
                                                        ? "Test & Live Keys Ready"
                                                        : stripeTestEnabled
                                                        ? "Test Keys Ready"
                                                        : "Keys Not Configured"}
                                                </span>
                                            </div>
                                        </div>

                                        <div
                                            role="radiogroup"
                                            aria-label="Payment Platform"
                                            className="grid grid-cols-1 md:grid-cols-3 gap-4"
                                        >
                                            {PAYMENT_PLATFORMS.map((platform) => {
                                                const selected = paymentPlatform === platform.id;
                                                return (
                                                    <button
                                                        key={platform.id}
                                                        type="button"
                                                        role="radio"
                                                        aria-checked={selected}
                                                        onClick={() => setPaymentPlatform(platform.id)}
                                                        className={`text-left p-4 rounded-xl border-2 transition-all cursor-pointer flex flex-col justify-between gap-3 ${
                                                            selected
                                                                ? "border-purple-600 bg-purple-50/70 dark:bg-purple-950/30 ring-1 ring-purple-500/40"
                                                                : "border-gray-200 dark:border-gray-700 hover:border-purple-300 dark:hover:border-purple-700"
                                                        }`}
                                                    >
                                                        <div className="space-y-2">
                                                            <div className="flex items-start justify-between gap-2">
                                                                <span className="text-sm font-bold text-gray-900 dark:text-gray-100 leading-snug">
                                                                    {platform.title}
                                                                </span>
                                                                <span
                                                                    className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 mt-0.5 ${
                                                                        selected
                                                                            ? "border-purple-600 bg-purple-600 text-white"
                                                                            : "border-gray-300 dark:border-gray-600"
                                                                    }`}
                                                                >
                                                                    {selected && <CheckIcon size={11} />}
                                                                </span>
                                                            </div>
                                                            <p className="text-xs text-gray-600 dark:text-gray-300 leading-relaxed">
                                                                {platform.description}
                                                            </p>
                                                        </div>
                                                    </button>
                                                );
                                            })}
                                        </div>

                                        {/* Collapsible Stripe Registration & Setup Guide */}
                                        <div className="rounded-xl border border-indigo-200/80 dark:border-indigo-800/60 bg-indigo-50/40 dark:bg-indigo-950/20 overflow-hidden">
                                            <button
                                                type="button"
                                                onClick={() => setShowStripeGuide((prev) => !prev)}
                                                aria-expanded={showStripeGuide}
                                                className="w-full flex items-center justify-between gap-3 px-4 py-3 text-left cursor-pointer hover:bg-indigo-50/80 dark:hover:bg-indigo-950/40 transition"
                                            >
                                                <div className="flex items-center gap-2.5">
                                                    <InfoIcon
                                                        size={17}
                                                        className="text-indigo-600 dark:text-indigo-400 shrink-0"
                                                    />
                                                    <span className="text-xs sm:text-sm font-semibold text-indigo-950 dark:text-indigo-200">
                                                        Stripe Registration &amp; Setup Guide
                                                    </span>
                                                </div>
                                                <span className="inline-flex items-center gap-1 text-xs font-medium text-indigo-700 dark:text-indigo-300 shrink-0">
                                                    {showStripeGuide ? (
                                                        <>
                                                            <span>Hide Guide</span>
                                                            <ArrowUpIcon size={15} />
                                                        </>
                                                    ) : (
                                                        <>
                                                            <span>View Setup Steps</span>
                                                            <ArrowDownIcon size={15} />
                                                        </>
                                                    )}
                                                </span>
                                            </button>

                                            {showStripeGuide && (
                                                <div className="px-4 pb-4 pt-1 border-t border-indigo-200/60 dark:border-indigo-800/50 space-y-3 text-xs text-gray-700 dark:text-gray-300 leading-relaxed">
                                                    <div>
                                                        <p className="font-semibold text-gray-900 dark:text-gray-100">
                                                            1. Stripe India Invite-Only Status &amp; Global Option
                                                        </p>
                                                        <p className="mt-1">
                                                            Stripe onboarding in India is currently invite-only for new Indian entities. If you do not have an invite for an Indian Stripe account, you can incorporate a US LLC (e.g., via{" "}
                                                            <span className="font-semibold">Stripe Atlas</span>
                                                            ) to register a global Stripe account, or run{" "}
                                                            <span className="font-semibold">Razorpay</span>{" "}
                                                            for India and enable{" "}
                                                            <span className="font-semibold">Dual Gateway</span>{" "}
                                                            once Stripe credentials are ready.
                                                        </p>
                                                    </div>

                                                    <div>
                                                        <p className="font-semibold text-gray-900 dark:text-gray-100">
                                                            2. Required Server Environment Variables
                                                        </p>
                                                        <p className="mt-1 mb-2">
                                                            Add these keys to your server environment configuration (<code className="px-1 py-0.5 rounded bg-black/5 dark:bg-white/10 font-mono">server/.env</code>) and restart the API server:
                                                        </p>
                                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                                            {[
                                                                "STRIPE_TEST_SECRET_KEY",
                                                                "STRIPE_TEST_PUBLISHABLE_KEY",
                                                                "STRIPE_LIVE_SECRET_KEY",
                                                                "STRIPE_LIVE_PUBLISHABLE_KEY",
                                                            ].map((envKey) => (
                                                                <code
                                                                    key={envKey}
                                                                    className="block px-2.5 py-1.5 rounded-lg bg-white dark:bg-gray-900 border border-indigo-200/70 dark:border-indigo-800/60 font-mono text-[11px] text-indigo-900 dark:text-indigo-200"
                                                                >
                                                                    {envKey}
                                                                </code>
                                                            ))}
                                                        </div>
                                                    </div>
                                                </div>
                                            )}
                                        </div>
                                    </section>

                                    {/* 2. Gateway Mode Controls */}
                                    <section className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 p-6 space-y-6 shadow-xs">
                                        <div>
                                            <h2 className="text-base font-semibold text-gray-900 dark:text-gray-100">
                                                Gateway Mode Controls
                                            </h2>
                                            <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                                                Toggle each active gateway between Sandbox Test Mode and Production Live Mode. Live Mode requires configured server keys.
                                            </p>
                                        </div>

                                        {showRazorpayControls && (
                                            <div className="space-y-4">
                                                <div className="flex flex-wrap items-center justify-between gap-2">
                                                    <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100">
                                                        Razorpay Mode
                                                    </h3>
                                                    <span
                                                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border ${
                                                            razorpayMode === "live"
                                                                ? "bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800"
                                                                : "bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800"
                                                        }`}
                                                    >
                                                        <span
                                                            className={`w-2 h-2 rounded-full ${
                                                                razorpayMode === "live"
                                                                    ? "bg-emerald-500"
                                                                    : "bg-amber-500"
                                                            }`}
                                                        />
                                                        {razorpayMode === "live"
                                                            ? "Razorpay Live Mode Selected"
                                                            : "Razorpay Test Mode Selected"}
                                                    </span>
                                                </div>

                                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                                    <button
                                                        type="button"
                                                        disabled={!razorpayTestEnabled}
                                                        onClick={() =>
                                                            razorpayTestEnabled &&
                                                            setRazorpayMode("test")
                                                        }
                                                        aria-pressed={razorpayMode === "test"}
                                                        className={`text-left p-4 rounded-xl border-2 transition-all ${
                                                            !razorpayTestEnabled
                                                                ? "opacity-55 cursor-not-allowed border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900/30"
                                                                : razorpayMode === "test"
                                                                ? "border-amber-500 bg-amber-50/60 dark:bg-amber-950/30 ring-1 ring-amber-400/50 cursor-pointer"
                                                                : "border-gray-200 dark:border-gray-700 hover:border-amber-300 dark:hover:border-amber-700 cursor-pointer"
                                                        }`}
                                                    >
                                                        <div className="flex items-center justify-between gap-2 mb-2">
                                                            <span className="text-sm font-bold text-gray-900 dark:text-gray-100">
                                                                Test Mode (Sandbox / Demo)
                                                            </span>
                                                            <span
                                                                className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                                                                    razorpayTestEnabled
                                                                        ? "bg-emerald-100 dark:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300"
                                                                        : "bg-red-100 dark:bg-red-900/50 text-red-700 dark:text-red-300"
                                                                }`}
                                                            >
                                                                {razorpayTestEnabled
                                                                    ? "Keys Configured"
                                                                    : "Keys Missing"}
                                                            </span>
                                                        </div>
                                                        <p className="text-xs text-gray-600 dark:text-gray-300 leading-relaxed">
                                                            Uses Razorpay Test API keys. No real money is charged—ideal for QA and verifying test cards or UPI{" "}
                                                            <code className="px-1 py-0.5 rounded bg-black/5 dark:bg-white/10">
                                                                success@razorpay
                                                            </code>
                                                            .
                                                        </p>
                                                    </button>

                                                    <button
                                                        type="button"
                                                        disabled={!razorpayLiveEnabled}
                                                        onClick={() =>
                                                            razorpayLiveEnabled &&
                                                            setRazorpayMode("live")
                                                        }
                                                        aria-pressed={razorpayMode === "live"}
                                                        className={`text-left p-4 rounded-xl border-2 transition-all ${
                                                            !razorpayLiveEnabled
                                                                ? "opacity-60 cursor-not-allowed border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900/30"
                                                                : razorpayMode === "live"
                                                                ? "border-emerald-600 bg-emerald-50/60 dark:bg-emerald-950/30 ring-1 ring-emerald-500/50 cursor-pointer"
                                                                : "border-gray-200 dark:border-gray-700 hover:border-emerald-400 dark:hover:border-emerald-700 cursor-pointer"
                                                        }`}
                                                    >
                                                        <div className="flex items-center justify-between gap-2 mb-2">
                                                            <span className="text-sm font-bold text-gray-900 dark:text-gray-100">
                                                                Live Mode (Production)
                                                            </span>
                                                            <span
                                                                className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                                                                    razorpayLiveEnabled
                                                                        ? "bg-emerald-100 dark:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300"
                                                                        : "bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-300"
                                                                }`}
                                                            >
                                                                {razorpayLiveEnabled
                                                                    ? "Keys Configured"
                                                                    : "Keys Not Configured"}
                                                            </span>
                                                        </div>
                                                        <p className="text-xs text-gray-600 dark:text-gray-300 leading-relaxed">
                                                            Processes real transactions using production Razorpay Live keys. Enable only when ready to accept live payments.
                                                        </p>
                                                    </button>
                                                </div>

                                                {!razorpayLiveEnabled && (
                                                    <div className="p-3.5 rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 flex items-start gap-2.5 text-xs text-amber-800 dark:text-amber-200">
                                                        <InfoIcon size={16} className="shrink-0 mt-0.5" />
                                                        <span>
                                                            Razorpay Live Mode is disabled because{" "}
                                                            <code className="px-1 py-0.5 rounded bg-white/70 dark:bg-black/30 font-mono">
                                                                RAZORPAY_LIVE_KEY_ID
                                                            </code>{" "}
                                                            and{" "}
                                                            <code className="px-1 py-0.5 rounded bg-white/70 dark:bg-black/30 font-mono">
                                                                RAZORPAY_LIVE_KEY_SECRET
                                                            </code>{" "}
                                                            are not configured on the server.
                                                        </span>
                                                    </div>
                                                )}
                                            </div>
                                        )}

                                        {showStripeControls && (
                                            <div
                                                className={`space-y-4 ${
                                                    showRazorpayControls
                                                        ? "pt-5 border-t border-gray-100 dark:border-gray-700"
                                                        : ""
                                                }`}
                                            >
                                                <div className="flex flex-wrap items-center justify-between gap-2">
                                                    <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100">
                                                        Stripe Mode
                                                    </h3>
                                                    <span
                                                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border ${
                                                            stripeMode === "live"
                                                                ? "bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800"
                                                                : "bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800"
                                                        }`}
                                                    >
                                                        <span
                                                            className={`w-2 h-2 rounded-full ${
                                                                stripeMode === "live"
                                                                    ? "bg-emerald-500"
                                                                    : "bg-amber-500"
                                                            }`}
                                                        />
                                                        {stripeMode === "live"
                                                            ? "Stripe Live Mode Selected"
                                                            : "Stripe Test Mode Selected"}
                                                    </span>
                                                </div>

                                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                                    <button
                                                        type="button"
                                                        disabled={!stripeTestEnabled}
                                                        onClick={() =>
                                                            stripeTestEnabled &&
                                                            setStripeMode("test")
                                                        }
                                                        aria-pressed={stripeMode === "test"}
                                                        className={`text-left p-4 rounded-xl border-2 transition-all ${
                                                            !stripeTestEnabled
                                                                ? "opacity-55 cursor-not-allowed border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900/30"
                                                                : stripeMode === "test"
                                                                ? "border-amber-500 bg-amber-50/60 dark:bg-amber-950/30 ring-1 ring-amber-400/50 cursor-pointer"
                                                                : "border-gray-200 dark:border-gray-700 hover:border-amber-300 dark:hover:border-amber-700 cursor-pointer"
                                                        }`}
                                                    >
                                                        <div className="flex items-center justify-between gap-2 mb-2">
                                                            <span className="text-sm font-bold text-gray-900 dark:text-gray-100">
                                                                Stripe Test Mode
                                                            </span>
                                                            <span
                                                                className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                                                                    stripeTestEnabled
                                                                        ? "bg-emerald-100 dark:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300"
                                                                        : "bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-300"
                                                                }`}
                                                            >
                                                                {stripeTestEnabled
                                                                    ? "Keys Configured"
                                                                    : "Keys Not Configured"}
                                                            </span>
                                                        </div>
                                                        <p className="text-xs text-gray-600 dark:text-gray-300 leading-relaxed">
                                                            Uses{" "}
                                                            <code className="px-1 py-0.5 rounded bg-black/5 dark:bg-white/10 font-mono">
                                                                STRIPE_TEST_*
                                                            </code>{" "}
                                                            sandbox keys for global card and wallet checkout testing without real charges.
                                                        </p>
                                                    </button>

                                                    <button
                                                        type="button"
                                                        disabled={!stripeLiveEnabled}
                                                        onClick={() =>
                                                            stripeLiveEnabled &&
                                                            setStripeMode("live")
                                                        }
                                                        aria-pressed={stripeMode === "live"}
                                                        className={`text-left p-4 rounded-xl border-2 transition-all ${
                                                            !stripeLiveEnabled
                                                                ? "opacity-60 cursor-not-allowed border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900/30"
                                                                : stripeMode === "live"
                                                                ? "border-emerald-600 bg-emerald-50/60 dark:bg-emerald-950/30 ring-1 ring-emerald-500/50 cursor-pointer"
                                                                : "border-gray-200 dark:border-gray-700 hover:border-emerald-400 dark:hover:border-emerald-700 cursor-pointer"
                                                        }`}
                                                    >
                                                        <div className="flex items-center justify-between gap-2 mb-2">
                                                            <span className="text-sm font-bold text-gray-900 dark:text-gray-100">
                                                                Stripe Live Mode
                                                            </span>
                                                            <span
                                                                className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                                                                    stripeLiveEnabled
                                                                        ? "bg-emerald-100 dark:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300"
                                                                        : "bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-300"
                                                                }`}
                                                            >
                                                                {stripeLiveEnabled
                                                                    ? "Keys Configured"
                                                                    : "Keys Not Configured"}
                                                            </span>
                                                        </div>
                                                        <p className="text-xs text-gray-600 dark:text-gray-300 leading-relaxed">
                                                            Processes real global card and wallet charges using{" "}
                                                            <code className="px-1 py-0.5 rounded bg-black/5 dark:bg-white/10 font-mono">
                                                                STRIPE_LIVE_*
                                                            </code>{" "}
                                                            production keys.
                                                        </p>
                                                    </button>
                                                </div>

                                                {(!stripeTestEnabled || !stripeLiveEnabled) && (
                                                    <div className="p-3.5 rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 flex items-start gap-2.5 text-xs text-amber-800 dark:text-amber-200">
                                                        <InfoIcon size={16} className="shrink-0 mt-0.5" />
                                                        <span>
                                                            {!stripeTestEnabled && !stripeLiveEnabled
                                                                ? "Stripe Test and Live keys are not configured on the server yet. Add STRIPE_TEST_SECRET_KEY, STRIPE_TEST_PUBLISHABLE_KEY, STRIPE_LIVE_SECRET_KEY, and STRIPE_LIVE_PUBLISHABLE_KEY to enable Stripe modes."
                                                                : "Stripe Live Mode is disabled until STRIPE_LIVE_SECRET_KEY and STRIPE_LIVE_PUBLISHABLE_KEY are configured on the server."}
                                                        </span>
                                                    </div>
                                                )}
                                            </div>
                                        )}
                                    </section>

                                    {/* 3. Payment Method Availability Toggles */}
                                    <section className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 p-6 space-y-5 shadow-xs">
                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                            <div className="flex items-start gap-2.5">
                                                <CardIcon
                                                    size={20}
                                                    className="text-purple-600 dark:text-purple-400 shrink-0 mt-0.5"
                                                />
                                                <div>
                                                    <h2 className="text-base font-semibold text-gray-900 dark:text-gray-100">
                                                        Payment Method Availability
                                                    </h2>
                                                    <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                                                        Enable or disable individual payment instruments at checkout. At least one payment method must remain active.
                                                    </p>
                                                </div>
                                            </div>
                                            <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-200">
                                                {activeMethodCount} of {PAYMENT_METHOD_DEFINITIONS.length} Active
                                            </span>
                                        </div>

                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                            {PAYMENT_METHOD_DEFINITIONS.map((method) => {
                                                const isChecked = Boolean(
                                                    enabledPaymentMethods[method.key]
                                                );
                                                const isLastActive =
                                                    isChecked && activeMethodCount <= 1;

                                                return (
                                                    <div
                                                        key={method.key}
                                                        className="p-4 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50/60 dark:bg-gray-900/40"
                                                    >
                                                        <Toggle
                                                            label={method.label}
                                                            description={
                                                                isLastActive
                                                                    ? `${method.description} (Last active method cannot be disabled.)`
                                                                    : method.description
                                                            }
                                                            checked={isChecked}
                                                            disabled={isLastActive}
                                                            onChange={(nextVal) =>
                                                                handleTogglePaymentMethod(
                                                                    method.key,
                                                                    nextVal
                                                                )
                                                            }
                                                        />
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    </section>

                                    {/* 4. Authentication Methods */}
                                    <section className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 p-6 space-y-5 shadow-xs">
                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                            <div className="flex items-start gap-2.5">
                                                <GoogleIcon size={20} className="shrink-0 mt-0.5" />
                                                <div>
                                                    <h2 className="text-base font-semibold text-gray-900 dark:text-gray-100">
                                                        Authentication Methods
                                                    </h2>
                                                    <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                                                        Control third-party OAuth providers shown on the Sign-In and Sign-Up screens.
                                                    </p>
                                                </div>
                                            </div>

                                            {googleOAuthConfigured !== null && (
                                                <span
                                                    className={`px-2.5 py-1 rounded-full text-xs font-semibold border ${
                                                        googleOAuthConfigured
                                                            ? "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800"
                                                            : "bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800"
                                                    }`}
                                                >
                                                    {googleOAuthConfigured
                                                        ? "Server Credentials Configured"
                                                        : "Server Credentials Missing"}
                                                </span>
                                            )}
                                        </div>

                                        <div className="p-4 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50/70 dark:bg-gray-900/40">
                                            <Toggle
                                                label="Google Sign-In / Sign-Up (googleAuthEnabled)"
                                                description="When enabled, users can sign in or create an account with Google. Unlinked accounts must verify ownership via a 6-digit email OTP before Google is connected, or users can pre-link Google in Security Settings."
                                                checked={googleAuthEnabled}
                                                onChange={setGoogleAuthEnabled}
                                            />
                                        </div>

                                        {googleOAuthConfigured === false && (
                                            <div className="p-3.5 rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 flex items-start gap-2.5 text-xs text-amber-800 dark:text-amber-200">
                                                <InfoIcon size={16} className="shrink-0 mt-0.5" />
                                                <span>
                                                    Google OAuth server credentials (
                                                    <code className="px-1 py-0.5 rounded bg-white/70 dark:bg-black/30 font-mono">
                                                        GOOGLE_CLIENT_ID
                                                    </code>{" "}
                                                    /{" "}
                                                    <code className="px-1 py-0.5 rounded bg-white/70 dark:bg-black/30 font-mono">
                                                        GOOGLE_CLIENT_SECRET
                                                    </code>
                                                    ) are not configured on the server.
                                                </span>
                                            </div>
                                        )}
                                    </section>

                                    {/* 5. Log Storage & Automated Cleanup Policy */}
                                    <section className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 p-6 space-y-6 shadow-xs">
                                        <div>
                                            <h2 className="text-base font-semibold text-gray-900 dark:text-gray-100">
                                                Log Storage &amp; Automated Cleanup Policy
                                            </h2>
                                            <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                                                Control retention periods for Error Logs and Audit Logs. Logs marked as preserved/important are always protected from deletion.
                                            </p>
                                        </div>

                                        <div className="p-4 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50/70 dark:bg-gray-900/40">
                                            <Toggle
                                                label="Automatically clean unmarked Error Logs & Audit Logs on schedule"
                                                description="When enabled, unmarked logs older than their retention period are purged automatically. Marked / preserved logs are never removed."
                                                checked={autoCleanLogsEnabled}
                                                onChange={setAutoCleanLogsEnabled}
                                            />
                                        </div>

                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                            <Input
                                                label="Error Log Retention (Days)"
                                                name="errorLogRetentionDays"
                                                type="number"
                                                min={7}
                                                max={365}
                                                value={errorLogRetentionDays}
                                                onChange={(val) => setErrorLogRetentionDays(val)}
                                                onBlur={() =>
                                                    setErrorLogRetentionDays(
                                                        String(
                                                            clampRetentionDays(
                                                                errorLogRetentionDays,
                                                                30
                                                            )
                                                        )
                                                    )
                                                }
                                                error={
                                                    errorDaysInvalid
                                                        ? "Must be between 7 and 365 days."
                                                        : ""
                                                }
                                                helperText="Default: 30 days (min 7, max 365). Marked error logs are preserved."
                                            />

                                            <Input
                                                label="Audit Log Retention (Days)"
                                                name="auditLogRetentionDays"
                                                type="number"
                                                min={7}
                                                max={365}
                                                value={auditLogRetentionDays}
                                                onChange={(val) => setAuditLogRetentionDays(val)}
                                                onBlur={() =>
                                                    setAuditLogRetentionDays(
                                                        String(
                                                            clampRetentionDays(
                                                                auditLogRetentionDays,
                                                                30
                                                            )
                                                        )
                                                    )
                                                }
                                                error={
                                                    auditDaysInvalid
                                                        ? "Must be between 7 and 365 days."
                                                        : ""
                                                }
                                                helperText="Default: 30 days (min 7, max 365). Marked audit logs are preserved."
                                            />
                                        </div>

                                        {/* Manual Cleanup Summary & Trigger */}
                                        <div className="pt-5 border-t border-gray-100 dark:border-gray-700 space-y-4">
                                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                                                <div>
                                                    <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100">
                                                        Manual Log Cleanup
                                                    </h3>
                                                    <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                                                        Review eligible unmarked logs older than the configured retention period and run an immediate cleanup.
                                                    </p>
                                                </div>
                                                <Button
                                                    type="button"
                                                    variant="danger"
                                                    size="md"
                                                    loading={previewLoading}
                                                    loadingText="Checking Logs..."
                                                    onClick={handleOpenCleanupModal}
                                                    leftIcon={<DeleteIcon size={16} />}
                                                    className="shrink-0"
                                                >
                                                    Clean Unmarked Logs Now
                                                </Button>
                                            </div>

                                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                                <div className="p-3.5 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50/70 dark:bg-gray-900/40">
                                                    <span className="block text-[11px] uppercase tracking-wider text-gray-500 dark:text-gray-400">
                                                        Last Cleanup
                                                    </span>
                                                    <span className="mt-1 block text-xs font-semibold text-gray-900 dark:text-gray-100">
                                                        {formattedLastCleanup}
                                                    </span>
                                                    {lastCleanupSummary && (
                                                        <span className="mt-1 block text-[11px] text-gray-500 dark:text-gray-400">
                                                            {typeof lastCleanupSummary === "string"
                                                                ? lastCleanupSummary
                                                                : `Deleted ${
                                                                      lastCleanupSummary.errorLogsDeleted ??
                                                                      lastCleanupSummary.deletedErrorLogs ??
                                                                      0
                                                                  } error, ${
                                                                      lastCleanupSummary.auditLogsDeleted ??
                                                                      lastCleanupSummary.deletedAuditLogs ??
                                                                      0
                                                                  } audit logs`}
                                                        </span>
                                                    )}
                                                </div>

                                                <div className="p-3.5 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50/70 dark:bg-gray-900/40">
                                                    <span className="block text-[11px] uppercase tracking-wider text-gray-500 dark:text-gray-400">
                                                        Eligible for Deletion
                                                    </span>
                                                    <span className="mt-1 block text-sm font-bold text-rose-600 dark:text-rose-400">
                                                        {cleanupPreview
                                                            ? `${totalToDelete} unmarked log(s)`
                                                            : "—"}
                                                    </span>
                                                    {cleanupPreview && (
                                                        <span className="mt-0.5 block text-[11px] text-gray-500 dark:text-gray-400">
                                                            {cleanupPreview.errorLogs.toDelete} error •{" "}
                                                            {cleanupPreview.auditLogs.toDelete} audit
                                                        </span>
                                                    )}
                                                </div>

                                                <div className="p-3.5 rounded-xl border border-emerald-200/80 dark:border-emerald-800/60 bg-emerald-50/50 dark:bg-emerald-950/25">
                                                    <span className="block text-[11px] uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                                                        Marked / Preserved
                                                    </span>
                                                    <span className="mt-1 block text-sm font-bold text-emerald-700 dark:text-emerald-300">
                                                        {cleanupPreview
                                                            ? `${totalPreserved} log(s) kept`
                                                            : "—"}
                                                    </span>
                                                    {cleanupPreview && (
                                                        <span className="mt-0.5 block text-[11px] text-emerald-700/80 dark:text-emerald-300/80">
                                                            {cleanupPreview.errorLogs.preserved} error •{" "}
                                                            {cleanupPreview.auditLogs.preserved}{" "}
                                                            audit safely kept
                                                        </span>
                                                    )}
                                                </div>
                                            </div>
                                        </div>

                                        {/* Unified Save Action Bar */}
                                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-4 border-t border-gray-100 dark:border-gray-700">
                                            <p className="text-xs text-gray-500 dark:text-gray-400">
                                                Changes take effect platform-wide immediately after saving.
                                            </p>
                                            <SaveButton
                                                onClick={handleSaveSettings}
                                                loading={saving}
                                                disabled={
                                                    saving || errorDaysInvalid || auditDaysInvalid
                                                }
                                            >
                                                Save Website Settings
                                            </SaveButton>
                                        </div>
                                    </section>
                                </>
                            )}
                        </>
                    )}
                </div>
            </main>

            {/* Confirmation Modal for Manual Log Cleanup */}
            <Modal
                isOpen={cleanupModalOpen}
                onClose={() => !cleanupRunning && setCleanupModalOpen(false)}
                title="Confirm Unmarked Log Cleanup"
                subtitle="Marked / preserved logs are never deleted by cleanup operations."
                maxWidth="max-w-md"
                loading={cleanupRunning}
                footer={
                    <div className="w-full flex justify-end gap-2">
                        <Button
                            type="button"
                            variant="secondary"
                            disabled={cleanupRunning}
                            onClick={() => setCleanupModalOpen(false)}
                        >
                            Cancel
                        </Button>
                        <Button
                            type="button"
                            variant="danger"
                            loading={cleanupRunning}
                            loadingText="Cleaning..."
                            disabled={totalToDelete === 0}
                            onClick={handleConfirmCleanup}
                        >
                            Confirm Cleanup
                        </Button>
                    </div>
                }
            >
                <div className="space-y-4 text-sm">
                    <p className="text-xs text-gray-600 dark:text-gray-300 leading-relaxed">
                        Review the counts below before deleting expired unmarked logs. Any logs you marked for preservation will remain safely stored.
                    </p>

                    <div className="space-y-2.5">
                        <div className="p-3.5 rounded-xl border border-rose-200 dark:border-rose-800/70 bg-rose-50/60 dark:bg-rose-950/30">
                            <div className="text-xs font-bold uppercase tracking-wider text-rose-700 dark:text-rose-300 mb-2">
                                To Be Permanently Deleted (Unmarked)
                            </div>
                            <div className="space-y-1 text-xs text-gray-800 dark:text-gray-200">
                                <div className="flex justify-between gap-2">
                                    <span>
                                        Error Logs (&gt;{" "}
                                        {cleanupPreview?.errorLogs?.retentionDays ??
                                            errorLogRetentionDays}{" "}
                                        days)
                                    </span>
                                    <span className="font-bold text-rose-700 dark:text-rose-300">
                                        {cleanupPreview?.errorLogs?.toDelete ?? 0}
                                    </span>
                                </div>
                                <div className="flex justify-between gap-2">
                                    <span>
                                        Audit Logs (&gt;{" "}
                                        {cleanupPreview?.auditLogs?.retentionDays ??
                                            auditLogRetentionDays}{" "}
                                        days)
                                    </span>
                                    <span className="font-bold text-rose-700 dark:text-rose-300">
                                        {cleanupPreview?.auditLogs?.toDelete ?? 0}
                                    </span>
                                </div>
                            </div>
                        </div>

                        <div className="p-3.5 rounded-xl border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/60 dark:bg-emerald-950/30">
                            <div className="text-xs font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300 mb-2">
                                Marked / Preserved (Safely Kept)
                            </div>
                            <div className="space-y-1 text-xs text-gray-800 dark:text-gray-200">
                                <div className="flex justify-between gap-2">
                                    <span>Preserved Error Logs</span>
                                    <span className="font-bold text-emerald-700 dark:text-emerald-300">
                                        {cleanupPreview?.errorLogs?.preserved ?? 0}
                                    </span>
                                </div>
                                <div className="flex justify-between gap-2">
                                    <span>Preserved Audit Logs</span>
                                    <span className="font-bold text-emerald-700 dark:text-emerald-300">
                                        {cleanupPreview?.auditLogs?.preserved ?? 0}
                                    </span>
                                </div>
                            </div>
                        </div>
                    </div>

                    {totalToDelete === 0 && (
                        <p className="text-xs text-gray-500 dark:text-gray-400 text-center py-1">
                            No unmarked logs older than the configured retention period were found to delete.
                        </p>
                    )}
                </div>
            </Modal>

            <Toast
                message={toast?.message || toast}
                type={toast?.type || "success"}
                onClose={() => setToast(null)}
            />
        </AdminShell>
    );
}
