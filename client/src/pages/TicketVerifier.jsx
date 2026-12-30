import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { Link } from "react-router-dom";
import { useSelector } from "react-redux";
import jsQR from "jsqr";
import axios from "../api/axios";
import { usePageTitle } from "../hooks/usePageTitle";
import { usePreferences } from "../hooks/usePreferences";
import { Input, Modal, Select, Textarea, Toast, Tooltip } from "../ui";
import {
    QrScanIcon,
    CameraIcon,
    KeyIcon,
    SecureIcon,
    ConfirmedIcon,
    CancelledIcon,
    PendingIcon,
    CalendarOutlineIcon,
    LocationIcon,
    TimeIcon,
    AttendeesIcon,
    ImageIcon,
} from "../components/Icon";

const OUTCOME_STYLES = {
    CHECKED_IN: {
        box: "bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-700 text-emerald-900 dark:text-emerald-100",
        badge: "bg-emerald-600 text-white",
        label: "Verified & Checked In",
    },
    VALID_FOR_ENTRY: {
        box: "bg-blue-50 dark:bg-blue-950/40 border-blue-300 dark:border-blue-700 text-blue-900 dark:text-blue-100",
        badge: "bg-blue-600 text-white",
        label: "Valid Pass (Not Yet Checked In)",
    },
    ALREADY_CHECKED_IN: {
        box: "bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-100",
        badge: "bg-amber-600 text-white",
        label: "Already Checked In",
    },
    BOOKING_CANCELLED: {
        box: "bg-rose-50 dark:bg-rose-950/40 border-rose-300 dark:border-rose-700 text-rose-900 dark:text-rose-100",
        badge: "bg-rose-600 text-white",
        label: "Booking Cancelled",
    },
    NOT_EVENT_DAY: {
        box: "bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-100",
        badge: "bg-amber-600 text-white",
        label: "Not Event Day",
    },
    INVALID_QR_TOKEN: {
        box: "bg-rose-50 dark:bg-rose-950/40 border-rose-300 dark:border-rose-700 text-rose-900 dark:text-rose-100",
        badge: "bg-rose-600 text-white",
        label: "Invalid / Tampered QR",
    },
    WRONG_ORGANIZER: {
        box: "bg-rose-50 dark:bg-rose-950/40 border-rose-300 dark:border-rose-700 text-rose-900 dark:text-rose-100",
        badge: "bg-rose-600 text-white",
        label: "Unauthorized Event",
    },
    WRONG_EVENT: {
        box: "bg-rose-50 dark:bg-rose-950/40 border-rose-300 dark:border-rose-700 text-rose-900 dark:text-rose-100",
        badge: "bg-rose-600 text-white",
        label: "Wrong Event Pass",
    },
};

export default function TicketVerifier() {
    usePageTitle("Ticket Verifier");
    const { formatTime, formatDateTime } = usePreferences();
    const authUser = useSelector((state) => state.auth?.user);
    const isScannerStaff = Boolean(authUser?.isScannerAccount || authUser?.role === "scanner");

    const [events, setEvents] = useState([]);
    const [recentCheckIns, setRecentCheckIns] = useState([]);
    const [loadingEvents, setLoadingEvents] = useState(true);
    const [selectedEventId, setSelectedEventId] = useState("");
    const [activeTab, setActiveTab] = useState("camera"); // 'camera' | 'upload' | 'decrypt'
    const [scanMode, setScanMode] = useState("checkin"); // 'checkin' | 'inspect'

    // Camera state
    const videoRef = useRef(null);
    const canvasRef = useRef(null);
    const streamRef = useRef(null);
    const rafRef = useRef(null);
    const lastFrameScanRef = useRef(0);
    const lastScannedRef = useRef({ token: "", time: 0 });
    const [cameraActive, setCameraActive] = useState(false);
    const [cameraError, setCameraError] = useState("");
    const [facingMode, setFacingMode] = useState("environment");
    const [videoDevices, setVideoDevices] = useState([]);
    const [selectedDeviceId, setSelectedDeviceId] = useState("");
    const barcodeSupported = typeof window !== "undefined" && "BarcodeDetector" in window;

    // Gate Staff / Scanner Access Management state (Organizers only)
    const [staffModalOpen, setStaffModalOpen] = useState(false);
    const [scanners, setScanners] = useState([]);
    const [loadingScanners, setLoadingScanners] = useState(false);
    const [scannerScope, setScannerScope] = useState("temporary");
    const [scannerEventId, setScannerEventId] = useState("");
    const [scannerName, setScannerName] = useState("");
    const [scannerGatesInput, setScannerGatesInput] = useState("");
    const [scannerExpiryHours, setScannerExpiryHours] = useState("24");
    const [creatingScanner, setCreatingScanner] = useState(false);
    const [createdCredentials, setCreatedCredentials] = useState([]);

    // Manual Decrypter & Verification state
    const [tokenInput, setTokenInput] = useState("");
    const [verifying, setVerifying] = useState(false);
    const [verifyResult, setVerifyResult] = useState(null);
    const [sessionHistory, setSessionHistory] = useState([]);
    const [toast, setToast] = useState(null);

    const applyOrganizerEventsPayload = useCallback((payload = {}) => {
        const fetchedEvents = payload.events || [];
        setEvents(fetchedEvents);
        setRecentCheckIns(payload.recentCheckIns || []);

        setSelectedEventId((prev) => {
            if (prev && fetchedEvents.some((e) => e._id === prev)) return prev;
            const liveToday = fetchedEvents.find((e) => e.eventDayInfo?.isEventDay);
            return liveToday?._id || "";
        });
    }, []);

    const loadOrganizerEvents = useCallback(async () => {
        setLoadingEvents(true);
        try {
            const res = await axios.get("/bookings/organizer/verify-events");
            applyOrganizerEventsPayload(res.data?.data || {});
        } catch (err) {
            setToast({
                type: "error",
                message: err.response?.data?.message || "Failed to load organizer events",
            });
        } finally {
            setLoadingEvents(false);
        }
    }, [applyOrganizerEventsPayload]);

    useEffect(() => {
        let active = true;
        axios
            .get("/bookings/organizer/verify-events")
            .then((res) => {
                if (active) applyOrganizerEventsPayload(res.data?.data || {});
            })
            .catch((err) => {
                if (active) {
                    setToast({
                        type: "error",
                        message: err.response?.data?.message || "Failed to load organizer events",
                    });
                }
            })
            .finally(() => {
                if (active) setLoadingEvents(false);
            });
        return () => {
            active = false;
        };
    }, [applyOrganizerEventsPayload]);

    const loadScanners = useCallback(async () => {
        if (isScannerStaff) return;
        setLoadingScanners(true);
        try {
            const res = await axios.get("/scanners");
            setScanners(res.data?.data?.scanners || []);
        } catch {
            // Non-blocking
        } finally {
            setLoadingScanners(false);
        }
    }, [isScannerStaff]);

    useEffect(() => {
        if (!staffModalOpen || isScannerStaff) return;
        let active = true;
        axios
            .get("/scanners")
            .then((res) => {
                if (active) setScanners(res.data?.data?.scanners || []);
            })
            .catch(() => {
                // Non-blocking
            })
            .finally(() => {
                if (active) setLoadingScanners(false);
            });
        return () => {
            active = false;
        };
    }, [staffModalOpen, isScannerStaff]);

    const handleCreateScanners = async (e) => {
        e.preventDefault();
        if (scannerScope === "temporary" && !scannerEventId && !selectedEventId) {
            setToast({ type: "error", message: "Please select an event for temporary scanner access." });
            return;
        }
        const gateTokens = scannerGatesInput
            .split(",")
            .map((g) => g.trim())
            .filter(Boolean);

        if (gateTokens.length === 0 && !scannerName.trim()) {
            setToast({ type: "error", message: "Enter a staff name or comma-separated gate labels (e.g. North Exit, South Exit)." });
            return;
        }

        setCreatingScanner(true);
        try {
            const payload = {
                scope: scannerScope,
                ...(scannerScope === "temporary"
                    ? { eventId: scannerEventId || selectedEventId, expiresHours: Number(scannerExpiryHours) || 24 }
                    : {}),
                ...(gateTokens.length > 0
                    ? { gates: gateTokens }
                    : { name: scannerName.trim(), gateLabel: scannerName.trim() }),
            };
            const res = await axios.post("/scanners", payload);
            const createdList = res.data?.data?.scanners || [];
            setCreatedCredentials(createdList);
            setScannerName("");
            setScannerGatesInput("");
            await loadScanners();
            setToast({
                type: "success",
                message: `Created ${createdList.length} gate scanner credential${createdList.length > 1 ? "s" : ""}.`,
            });
        } catch (err) {
            setToast({
                type: "error",
                message: err.response?.data?.message || "Failed to create gate scanner access",
            });
        } finally {
            setCreatingScanner(false);
        }
    };

    const handleToggleScannerActive = async (scanner) => {
        try {
            await axios.patch(`/scanners/${scanner._id}`, { isActive: !scanner.isActive });
            await loadScanners();
        } catch (err) {
            setToast({ type: "error", message: err.response?.data?.message || "Failed to update scanner" });
        }
    };

    const handleRegeneratePasscode = async (scanner) => {
        try {
            const res = await axios.patch(`/scanners/${scanner._id}`, { regeneratePasscode: true });
            const updated = res.data?.data?.scanner;
            if (updated) {
                setCreatedCredentials([updated]);
            }
            await loadScanners();
            setToast({ type: "success", message: "Passcode regenerated. Share the updated credentials below." });
        } catch (err) {
            setToast({ type: "error", message: err.response?.data?.message || "Failed to regenerate passcode" });
        }
    };

    const handleDeleteScanner = async (scannerId) => {
        try {
            await axios.delete(`/scanners/${scannerId}`);
            await loadScanners();
            setToast({ type: "success", message: "Gate scanner access revoked." });
        } catch (err) {
            setToast({ type: "error", message: err.response?.data?.message || "Failed to revoke scanner" });
        }
    };

    const liveEvents = useMemo(
        () => events.filter((e) => e.eventDayInfo?.isEventDay),
        [events]
    );

    const selectedEvent = useMemo(
        () => events.find((e) => e._id === selectedEventId) || null,
        [events, selectedEventId]
    );

    const stopCamera = useCallback(() => {
        if (rafRef.current) {
            cancelAnimationFrame(rafRef.current);
            rafRef.current = null;
        }
        if (streamRef.current) {
            streamRef.current.getTracks().forEach((t) => t.stop());
            streamRef.current = null;
        }
        if (videoRef.current) {
            videoRef.current.srcObject = null;
        }
        setCameraActive(false);
    }, []);

    useEffect(() => {
        return () => stopCamera();
    }, [stopCamera]);

    const handleVerifyToken = useCallback(
        async (rawToken, modeOverride) => {
            const trimmed = String(rawToken || "").trim();
            if (!trimmed) {
                setToast({ type: "error", message: "Please provide an encrypted QR token to verify." });
                return;
            }

            const effectiveMode = modeOverride || scanMode;
            setVerifying(true);
            try {
                const res = await axios.post("/bookings/verify-ticket", {
                    token: trimmed,
                    mode: effectiveMode,
                    eventId: selectedEventId || undefined,
                });

                const resultData = {
                    ...(res.data?.data || {}),
                    message: res.data?.message || "",
                    token: trimmed,
                    scannedAt: new Date().toISOString(),
                };
                setVerifyResult(resultData);
                setSessionHistory((prev) => [resultData, ...prev].slice(0, 25));

                if (resultData.outcome === "CHECKED_IN") {
                    loadOrganizerEvents();
                }
            } catch (err) {
                const errPayload = err.response?.data?.data || {};
                const errMsg = err.response?.data?.message || "Ticket verification failed";
                const failureResult = {
                    verified: false,
                    outcome: errPayload.outcome || "INVALID_QR_TOKEN",
                    reason: errPayload.reason || errMsg,
                    eventDayInfo: errPayload.eventDayInfo,
                    decrypted: errPayload.decrypted,
                    eventTitle: errPayload.eventTitle || errPayload.actualEventTitle,
                    message: errMsg,
                    token: trimmed,
                    scannedAt: new Date().toISOString(),
                };
                setVerifyResult(failureResult);
                setSessionHistory((prev) => [failureResult, ...prev].slice(0, 25));
            } finally {
                setVerifying(false);
            }
        },
        [scanMode, selectedEventId, loadOrganizerEvents]
    );

    const decodeQrFromCanvas = useCallback((sourceEl, width, height) => {
        if (!width || !height) return null;
        if (!canvasRef.current && typeof document !== "undefined") {
            canvasRef.current = document.createElement("canvas");
        }
        const canvas = canvasRef.current;
        if (!canvas) return null;
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        if (!ctx) return null;
        ctx.drawImage(sourceEl, 0, 0, width, height);
        const imageData = ctx.getImageData(0, 0, width, height);
        const result = jsQR(imageData.data, imageData.width, imageData.height, {
            inversionAttempts: "attemptBoth",
        });
        return result?.data?.trim() || null;
    }, []);

    const startCamera = useCallback(async () => {
        setCameraError("");
        if (!navigator.mediaDevices?.getUserMedia) {
            setCameraError("Camera access is not supported in this browser/context (requires HTTPS or localhost).");
            return;
        }

        try {
            stopCamera();
            const constraints = selectedDeviceId
                ? { video: { deviceId: { exact: selectedDeviceId } }, audio: false }
                : { video: { facingMode: { ideal: facingMode }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false };

            let stream;
            try {
                stream = await navigator.mediaDevices.getUserMedia(constraints);
            } catch {
                // Fallback for desktop webcams that reject facingMode/resolution constraints
                stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
            }

            streamRef.current = stream;
            if (videoRef.current) {
                videoRef.current.srcObject = stream;
                await videoRef.current.play();
            }
            setCameraActive(true);

            // Populate available cameras (useful on desktop with multiple webcams)
            if (navigator.mediaDevices.enumerateDevices) {
                navigator.mediaDevices.enumerateDevices()
                    .then((devices) => {
                        const cams = devices.filter((d) => d.kind === "videoinput");
                        setVideoDevices(cams);
                    })
                    .catch(() => {});
            }

            const detector = barcodeSupported ? new window.BarcodeDetector({ formats: ["qr_code"] }) : null;
            const scanLoop = async () => {
                if (!videoRef.current || !streamRef.current) return;
                const nowMs = Date.now();
                if (videoRef.current.readyState >= 2 && nowMs - lastFrameScanRef.current >= 120) {
                    lastFrameScanRef.current = nowMs;
                    let rawValue = null;

                    if (detector) {
                        try {
                            const codes = await detector.detect(videoRef.current);
                            if (codes && codes.length > 0 && codes[0].rawValue) {
                                rawValue = codes[0].rawValue.trim();
                            }
                        } catch {
                            // Fall back to jsQR below
                        }
                    }

                    if (!rawValue && videoRef.current.videoWidth > 0 && videoRef.current.videoHeight > 0) {
                        try {
                            rawValue = decodeQrFromCanvas(
                                videoRef.current,
                                videoRef.current.videoWidth,
                                videoRef.current.videoHeight
                            );
                        } catch {
                            // Frame decode skipped
                        }
                    }

                    if (
                        rawValue &&
                        (rawValue !== lastScannedRef.current.token ||
                            nowMs - lastScannedRef.current.time > 3500)
                    ) {
                        lastScannedRef.current = { token: rawValue, time: nowMs };
                        setTokenInput(rawValue);
                        await handleVerifyToken(rawValue);
                    }
                }
                rafRef.current = requestAnimationFrame(scanLoop);
            };
            rafRef.current = requestAnimationFrame(scanLoop);
        } catch (err) {
            setCameraError(err?.message || "Unable to access camera. Check browser permissions.");
            stopCamera();
        }
    }, [barcodeSupported, decodeQrFromCanvas, facingMode, handleVerifyToken, selectedDeviceId, stopCamera]);

    const handleImageUpload = async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        e.target.value = "";

        try {
            const bitmap = await createImageBitmap(file);
            let decodedToken = null;

            if (barcodeSupported) {
                try {
                    const detector = new window.BarcodeDetector({ formats: ["qr_code"] });
                    const codes = await detector.detect(bitmap);
                    if (codes && codes.length > 0 && codes[0].rawValue) {
                        decodedToken = codes[0].rawValue.trim();
                    }
                } catch {
                    // Fall back to jsQR below
                }
            }

            if (!decodedToken) {
                decodedToken = decodeQrFromCanvas(bitmap, bitmap.width, bitmap.height);
            }
            bitmap.close?.();

            if (!decodedToken) {
                setToast({
                    type: "error",
                    message: "No QR code detected in the uploaded image. Try a clearer crop or paste the token manually.",
                });
                return;
            }

            setTokenInput(decodedToken);
            await handleVerifyToken(decodedToken);
        } catch {
            setToast({
                type: "error",
                message: "Could not scan QR from that image file.",
            });
        }
    };

    const eventSelectOptions = useMemo(() => {
        return [
            { label: "All My Event-Day Events", value: "" },
            ...events.map((ev) => ({
                label: `${ev.title} ${ev.eventDayInfo?.isEventDay ? "• LIVE TODAY" : `(${ev.eventDayInfo?.startLocal || "Scheduled"})`}`,
                value: ev._id,
            })),
        ];
    }, [events]);

    const outcomeMeta =
        OUTCOME_STYLES[verifyResult?.outcome] || OUTCOME_STYLES.INVALID_QR_TOKEN;

    return (
        <div className="py-8 pb-16 min-h-dvh bg-gray-50 dark:bg-gray-900 transition-colors">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
                {/* Header */}
                <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
                    <div>
                        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-purple-100 dark:bg-purple-900/40 text-purple-700 dark:text-purple-300 text-xs font-bold uppercase tracking-wider mb-2">
                            <SecureIcon size={14} />
                            Event-Day Gate Security • AES-256-GCM
                        </div>
                        <h1 className="text-3xl font-bold text-gray-900 dark:text-gray-100">
                            QR Ticket Scanner &amp; Decrypter
                        </h1>
                        <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">
                            Scan encrypted admission passes or decrypt pass tokens on active event days to verify authenticity and check in attendees.
                        </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                        {isScannerStaff ? (
                            <span className="px-3.5 py-2 rounded-xl bg-purple-50 dark:bg-purple-950/40 border border-purple-200 dark:border-purple-800 text-xs font-semibold text-purple-700 dark:text-purple-300">
                                Gate Staff ({authUser?.gateLabel || authUser?.profile?.firstName || "Scanner"}) • {authUser?.scope === "temporary" ? "Temporary Event Pass" : "Permanent Organizer Pass"}
                            </span>
                        ) : (
                            <>
                                <button
                                    type="button"
                                    onClick={() => {
                                        setLoadingScanners(true);
                                        setStaffModalOpen(true);
                                    }}
                                    className="px-4 py-2.5 rounded-lg bg-purple-600 hover:bg-purple-700 text-white text-sm font-semibold transition flex items-center gap-2 cursor-pointer shadow-xs"
                                >
                                    <KeyIcon size={16} />
                                    Manage Gate Scanners
                                </button>
                                <Link
                                    to="/attendees"
                                    className="px-4 py-2.5 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm font-medium text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-750 transition flex items-center gap-2"
                                >
                                    <AttendeesIcon size={16} />
                                    Attendees List
                                </Link>
                            </>
                        )}
                    </div>
                </div>

                {/* Event-Day Availability Banner */}
                <div
                    className={`rounded-2xl border p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 ${
                        liveEvents.length > 0
                            ? "bg-emerald-50/80 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800"
                            : "bg-amber-50/80 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800"
                    }`}
                >
                    <div className="space-y-1">
                        <div className="flex items-center gap-2">
                            <span
                                className={`w-2.5 h-2.5 rounded-full ${
                                    liveEvents.length > 0 ? "bg-emerald-500 animate-pulse" : "bg-amber-500"
                                }`}
                            />
                            <h2 className="text-sm font-bold text-gray-900 dark:text-gray-100">
                                {loadingEvents
                                    ? "Checking event-day schedule..."
                                    : liveEvents.length > 0
                                    ? `${liveEvents.length} Event${liveEvents.length > 1 ? "s" : ""} Active Today — Gate Verification Open`
                                    : "No Event Scheduled Today — Scanner Activates on Event Day"}
                            </h2>
                        </div>
                        <p className="text-xs text-gray-600 dark:text-gray-300">
                            {liveEvents.length > 0
                                ? `Active today: ${liveEvents.map((e) => e.title).join(", ")}. Ticket check-in is unlocked.`
                                : "For gate security, encrypted ticket decryption and check-in are strictly permitted on each event's scheduled calendar day."}
                        </p>
                    </div>

                    <div className="w-full lg:w-80 shrink-0">
                        <Select
                            label="Scope to Event"
                            value={selectedEventId}
                            onChange={setSelectedEventId}
                            options={eventSelectOptions}
                            size="sm"
                        />
                    </div>
                </div>

                {/* Selected Event Live Stats */}
                {selectedEvent && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                        <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl p-4">
                            <p className="text-xs text-gray-500 dark:text-gray-400 font-medium">Event Status</p>
                            <p className="mt-1 text-base font-bold text-gray-900 dark:text-gray-100 flex items-center gap-2">
                                {selectedEvent.eventDayInfo?.isEventDay ? (
                                    <span className="text-emerald-600 dark:text-emerald-400">Event Day Live</span>
                                ) : (
                                    <span className="text-amber-600 dark:text-amber-400">
                                        Opens {selectedEvent.eventDayInfo?.startLocal}
                                    </span>
                                )}
                            </p>
                        </div>
                        <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl p-4">
                            <p className="text-xs text-gray-500 dark:text-gray-400 font-medium">Checked-In Bookings</p>
                            <p className="mt-1 text-2xl font-bold text-purple-600 dark:text-purple-400">
                                {selectedEvent.checkInStats?.checkedInBookings || 0}{" "}
                                <span className="text-sm font-medium text-gray-400">
                                    / {selectedEvent.checkInStats?.totalBookings || 0}
                                </span>
                            </p>
                        </div>
                        <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl p-4">
                            <p className="text-xs text-gray-500 dark:text-gray-400 font-medium">Admitted Attendees</p>
                            <p className="mt-1 text-2xl font-bold text-emerald-600 dark:text-emerald-400">
                                {selectedEvent.checkInStats?.checkedInTickets || 0}{" "}
                                <span className="text-sm font-medium text-gray-400">
                                    / {selectedEvent.checkInStats?.totalTickets || 0}
                                </span>
                            </p>
                        </div>
                        <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl p-4">
                            <p className="text-xs text-gray-500 dark:text-gray-400 font-medium">Venue / Schedule</p>
                            <p className="mt-1 text-sm font-semibold text-gray-900 dark:text-gray-100 truncate">
                                {selectedEvent.locationName || "Venue TBA"}
                            </p>
                            <p className="text-xs text-gray-500 dark:text-gray-400">
                                {selectedEvent.startTime || "10:00 AM"} ({selectedEvent.timezone || "Asia/Kolkata"})
                            </p>
                        </div>
                    </div>
                )}

                {/* Main Two-Column Scanner + Result Inspector */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
                    {/* LEFT: Scanner & Decrypter Controls */}
                    <div className="lg:col-span-6 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-2xl shadow-xs overflow-hidden">
                        {/* Tabs + Mode Switch */}
                        <div className="p-4 sm:p-5 border-b border-gray-200 dark:border-gray-700 flex flex-wrap items-center justify-between gap-3">
                            <div className="flex items-center gap-1 bg-gray-100 dark:bg-gray-900 p-1 rounded-xl">
                                <button
                                    type="button"
                                    onClick={() => setActiveTab("camera")}
                                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer ${
                                        activeTab === "camera"
                                            ? "bg-white dark:bg-gray-800 text-purple-600 dark:text-purple-400 shadow-2xs"
                                            : "text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200"
                                    }`}
                                >
                                    <CameraIcon size={15} />
                                    Camera
                                </button>
                                <button
                                    type="button"
                                    onClick={() => {
                                        stopCamera();
                                        setActiveTab("upload");
                                    }}
                                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer ${
                                        activeTab === "upload"
                                            ? "bg-white dark:bg-gray-800 text-purple-600 dark:text-purple-400 shadow-2xs"
                                            : "text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200"
                                    }`}
                                >
                                    <ImageIcon size={15} />
                                    QR Image
                                </button>
                                <button
                                    type="button"
                                    onClick={() => {
                                        stopCamera();
                                        setActiveTab("decrypt");
                                    }}
                                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer ${
                                        activeTab === "decrypt"
                                            ? "bg-white dark:bg-gray-800 text-purple-600 dark:text-purple-400 shadow-2xs"
                                            : "text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200"
                                    }`}
                                >
                                    <KeyIcon size={15} />
                                    Decrypter
                                </button>
                            </div>

                            <div className="flex items-center gap-1 bg-purple-50 dark:bg-purple-950/40 p-1 rounded-xl border border-purple-200 dark:border-purple-800">
                                <Tooltip content="Automatically check in valid passes on scan" placement="top">
                                    <button
                                        type="button"
                                        onClick={() => setScanMode("checkin")}
                                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                                            scanMode === "checkin"
                                                ? "bg-purple-600 text-white"
                                                : "text-purple-700 dark:text-purple-300"
                                        }`}
                                    >
                                        Auto Check-In
                                    </button>
                                </Tooltip>
                                <Tooltip content="Decrypt & inspect ticket details without marking check-in" placement="top">
                                    <button
                                        type="button"
                                        onClick={() => setScanMode("inspect")}
                                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                                            scanMode === "inspect"
                                                ? "bg-purple-600 text-white"
                                                : "text-purple-700 dark:text-purple-300"
                                        }`}
                                    >
                                        Inspect Only
                                    </button>
                                </Tooltip>
                            </div>
                        </div>

                        <div className="p-6">
                            {/* TAB 1: CAMERA SCANNER */}
                            {activeTab === "camera" && (
                                <div className="space-y-4">
                                    <div className="relative aspect-video rounded-xl overflow-hidden bg-slate-950 border border-gray-200 dark:border-gray-700 flex items-center justify-center">
                                        <video
                                            ref={videoRef}
                                            playsInline
                                            muted
                                            className={`w-full h-full object-cover ${cameraActive ? "block" : "hidden"}`}
                                        />
                                        {!cameraActive && (
                                            <div className="text-center px-6 py-8">
                                                <QrScanIcon size={44} className="mx-auto text-purple-400 mb-3" />
                                                <p className="text-sm font-semibold text-white">
                                                    Gate Camera Scanner Ready
                                                </p>
                                                <p className="text-xs text-slate-400 mt-1 max-w-sm mx-auto">
                                                    Point your device camera at an attendee&apos;s encrypted Frontrow QR code to decrypt and verify entry.
                                                </p>
                                            </div>
                                        )}
                                        {cameraActive && (
                                            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                                                <div className="w-48 h-48 border-2 border-purple-400/90 rounded-2xl shadow-[0_0_0_9999px_rgba(15,23,42,0.38)]" />
                                            </div>
                                        )}
                                    </div>

                                    {cameraError && (
                                        <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-300">
                                            {cameraError}
                                        </div>
                                    )}

                                    <div className="flex flex-wrap items-center gap-3">
                                        {!cameraActive ? (
                                            <button
                                                type="button"
                                                onClick={startCamera}
                                                className="flex-1 px-5 py-2.5 rounded-xl bg-linear-to-r from-purple-600 to-pink-600 text-white text-sm font-semibold hover:opacity-95 transition cursor-pointer flex items-center justify-center gap-2"
                                            >
                                                <CameraIcon size={18} />
                                                Start Camera Scanner
                                            </button>
                                        ) : (
                                            <button
                                                type="button"
                                                onClick={stopCamera}
                                                className="flex-1 px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold transition cursor-pointer"
                                            >
                                                Stop Camera
                                            </button>
                                        )}

                                        <button
                                            type="button"
                                            onClick={() => {
                                                const next = facingMode === "environment" ? "user" : "environment";
                                                setFacingMode(next);
                                                if (cameraActive) {
                                                    stopCamera();
                                                }
                                            }}
                                            className="px-4 py-2.5 rounded-xl border border-gray-300 dark:border-gray-600 text-xs font-semibold text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-750 cursor-pointer"
                                        >
                                            Camera: {facingMode === "environment" ? "Rear" : "Front"}
                                        </button>
                                    </div>

                                    {videoDevices.length > 1 && (
                                        <Select
                                            label="Select Desktop / External Camera"
                                            value={selectedDeviceId}
                                            onChange={(val) => {
                                                setSelectedDeviceId(val);
                                                if (cameraActive) stopCamera();
                                            }}
                                            options={[
                                                { label: "Default System Camera", value: "" },
                                                ...videoDevices.map((d, idx) => ({
                                                    label: d.label || `Camera ${idx + 1}`,
                                                    value: d.deviceId,
                                                })),
                                            ]}
                                            size="sm"
                                        />
                                    )}
                                </div>
                            )}

                            {/* TAB 2: UPLOAD QR IMAGE */}
                            {activeTab === "upload" && (
                                <div className="space-y-4">
                                    <label className="flex flex-col items-center justify-center border-2 border-dashed border-purple-300 dark:border-purple-700 rounded-2xl p-10 text-center bg-purple-50/40 dark:bg-purple-950/20 hover:bg-purple-50 dark:hover:bg-purple-950/30 focus-within:ring-2 focus-within:ring-purple-500 focus-within:border-purple-500 transition cursor-pointer">
                                        <ImageIcon size={36} className="text-purple-600 dark:text-purple-400 mb-3" />
                                        <span className="text-sm font-semibold text-gray-900 dark:text-gray-100">
                                            Upload Ticket QR Screenshot or Photo
                                        </span>
                                        <span className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                                            PNG, JPG, or WebP containing the encrypted Frontrow QR code (works on Desktop &amp; Mobile)
                                        </span>
                                        <input
                                            type="file"
                                            accept="image/*"
                                            onChange={handleImageUpload}
                                            className="sr-only pointer-events-none"
                                        />
                                    </label>
                                </div>
                            )}

                            {/* TAB 3: ENCRYPTED TOKEN DECRYPTER */}
                            {activeTab === "decrypt" && (
                                <div className="space-y-4">
                                    <Textarea
                                        label="Encrypted Ticket QR Token"
                                        value={tokenInput}
                                        onChange={(val) => setTokenInput(val)}
                                        placeholder="Paste encrypted pass payload (e.g., EH1.xxxxxxxx.yyyyyyyy.zzzzzzzz)..."
                                        rows={4}
                                        helperText="Payloads are AES-256-GCM authenticated and decrypted exclusively on the server."
                                    />

                                    <div className="flex flex-wrap gap-3">
                                        <button
                                            type="button"
                                            disabled={verifying || !tokenInput.trim()}
                                            onClick={() => handleVerifyToken(tokenInput, "inspect")}
                                            className="flex-1 px-4 py-2.5 rounded-xl border border-purple-600 dark:border-purple-500 text-purple-700 dark:text-purple-300 font-semibold text-sm hover:bg-purple-50 dark:hover:bg-purple-950/40 transition cursor-pointer disabled:opacity-50"
                                        >
                                            {verifying ? "Decrypting..." : "Decrypt & Inspect"}
                                        </button>
                                        <button
                                            type="button"
                                            disabled={verifying || !tokenInput.trim()}
                                            onClick={() => handleVerifyToken(tokenInput, "checkin")}
                                            className="flex-1 px-4 py-2.5 rounded-xl bg-linear-to-r from-purple-600 to-pink-600 text-white font-semibold text-sm hover:opacity-95 transition cursor-pointer disabled:opacity-50"
                                        >
                                            {verifying ? "Verifying..." : "Decrypt & Check In"}
                                        </button>
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>

                    {/* RIGHT: DECRYPTED PASS & SECURITY OUTCOME */}
                    <div className="lg:col-span-6 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-2xl shadow-xs p-6 space-y-5">
                        <div className="flex items-center justify-between">
                            <h2 className="text-lg font-bold text-gray-900 dark:text-gray-100 flex items-center gap-2">
                                <KeyIcon size={20} className="text-purple-600 dark:text-purple-400" />
                                Decrypted Ticket Inspector
                            </h2>
                            {verifyResult && (
                                <button
                                    type="button"
                                    onClick={() => setVerifyResult(null)}
                                    className="text-xs font-medium text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-gray-200 cursor-pointer"
                                >
                                    Clear
                                </button>
                            )}
                        </div>

                        {!verifyResult ? (
                            <div className="py-14 text-center border border-dashed border-gray-200 dark:border-gray-700 rounded-xl">
                                <SecureIcon size={36} className="mx-auto text-gray-300 dark:text-gray-600 mb-3" />
                                <p className="text-sm font-medium text-gray-600 dark:text-gray-300">
                                    Awaiting QR Scan or Encrypted Token
                                </p>
                                <p className="text-xs text-gray-400 dark:text-gray-500 mt-1 max-w-xs mx-auto">
                                    Decrypted ticket claims, AES-256-GCM integrity status, and attendee details will appear here.
                                </p>
                            </div>
                        ) : (
                            <div className="space-y-4">
                                {/* Status Banner */}
                                <div className={`p-4 rounded-xl border ${outcomeMeta.box}`}>
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                        <span className={`px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider ${outcomeMeta.badge}`}>
                                            {outcomeMeta.label}
                                        </span>
                                        <span className="text-xs font-mono opacity-80">
                                            {formatTime(verifyResult.scannedAt)}
                                        </span>
                                    </div>
                                    <p className="mt-2 text-sm font-medium">
                                        {verifyResult.message || verifyResult.reason}
                                    </p>
                                </div>

                                {/* Database Verified Booking Info */}
                                {verifyResult.booking && (
                                    <div className="bg-gray-50 dark:bg-gray-900/60 border border-gray-200 dark:border-gray-700 rounded-xl p-4 space-y-3 text-sm">
                                        <div className="flex items-center justify-between border-b border-gray-200 dark:border-gray-700 pb-2.5">
                                            <div>
                                                <p className="text-xs text-gray-500 dark:text-gray-400">Ticket Serial</p>
                                                <p className="font-mono font-bold text-gray-900 dark:text-gray-100">
                                                    {verifyResult.booking.ticketCode}
                                                </p>
                                            </div>
                                            <div className="text-right">
                                                <p className="text-xs text-gray-500 dark:text-gray-400">Admission</p>
                                                <p className="font-bold text-purple-600 dark:text-purple-400">
                                                    {verifyResult.booking.ticket?.quantity || 1} × {verifyResult.booking.ticket?.name}
                                                </p>
                                            </div>
                                        </div>

                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                                            <div>
                                                <p className="text-gray-500 dark:text-gray-400">Attendee</p>
                                                <p className="font-semibold text-gray-900 dark:text-gray-100">
                                                    {verifyResult.booking.attendee?.name}
                                                </p>
                                                <p className="text-gray-500 dark:text-gray-400">
                                                    {verifyResult.booking.attendee?.email}
                                                </p>
                                            </div>
                                            <div>
                                                <p className="text-gray-500 dark:text-gray-400">Event</p>
                                                <p className="font-semibold text-gray-900 dark:text-gray-100">
                                                    {verifyResult.booking.event?.title}
                                                </p>
                                                <p className="text-gray-500 dark:text-gray-400 flex items-center gap-1">
                                                    <LocationIcon size={12} />
                                                    {verifyResult.booking.event?.locationName}
                                                </p>
                                            </div>
                                            <div>
                                                <p className="text-gray-500 dark:text-gray-400">Mode &amp; Status</p>
                                                <p className="font-semibold capitalize text-gray-900 dark:text-gray-100">
                                                    {verifyResult.booking.attendanceMode} • {verifyResult.booking.status}
                                                </p>
                                            </div>
                                            <div>
                                                <p className="text-gray-500 dark:text-gray-400">Check-In History</p>
                                                <p className="font-semibold text-gray-900 dark:text-gray-100">
                                                    {verifyResult.booking.checkIn?.isCheckedIn
                                                        ? `Checked in at ${formatTime(verifyResult.booking.checkIn.checkedInAt)}`
                                                        : "Not checked in yet"}
                                                </p>
                                            </div>
                                        </div>
                                    </div>
                                )}

                                {/* Raw Decrypted Claims */}
                                {verifyResult.decrypted && (
                                    <div className="bg-slate-900 text-slate-100 rounded-xl p-4 text-xs font-mono space-y-1 overflow-x-auto">
                                        <p className="text-[10px] uppercase tracking-wider text-purple-300 font-sans font-bold mb-1.5">
                                            Decrypted AES-256-GCM Payload Claims
                                        </p>
                                        <pre className="whitespace-pre-wrap break-all">
                                            {JSON.stringify(verifyResult.decrypted, null, 2)}
                                        </pre>
                                    </div>
                                )}

                                {/* One-Click Check-In button when inspected */}
                                {verifyResult.outcome === "VALID_FOR_ENTRY" && (
                                    <button
                                        type="button"
                                        disabled={verifying}
                                        onClick={() => handleVerifyToken(verifyResult.token, "checkin")}
                                        className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm transition cursor-pointer flex items-center justify-center gap-2"
                                    >
                                        <ConfirmedIcon size={18} />
                                        Confirm &amp; Mark Attendee Checked In
                                    </button>
                                )}
                            </div>
                        )}
                    </div>
                </div>

                {/* Live Gate Check-In Ledger */}
                <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-2xl shadow-xs overflow-hidden">
                    <div className="px-6 py-4 border-b border-gray-200 dark:border-gray-700 flex items-center justify-between">
                        <h2 className="text-base font-bold text-gray-900 dark:text-gray-100">
                            Recent Gate Check-Ins &amp; Session Scans
                        </h2>
                        <button
                            type="button"
                            onClick={loadOrganizerEvents}
                            className="text-xs font-semibold text-purple-600 dark:text-purple-400 hover:underline cursor-pointer"
                        >
                            Refresh
                        </button>
                    </div>

                    {sessionHistory.length === 0 && recentCheckIns.length === 0 ? (
                        <div className="p-8 text-center text-sm text-gray-500 dark:text-gray-400">
                            No gate check-ins recorded yet.
                        </div>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full text-sm">
                                <thead className="bg-gray-50 dark:bg-gray-750 text-xs uppercase text-gray-500 dark:text-gray-400">
                                    <tr>
                                        <th className="px-5 py-3 text-left">Ticket Code</th>
                                        <th className="px-5 py-3 text-left">Attendee</th>
                                        <th className="px-5 py-3 text-left">Event</th>
                                        <th className="px-5 py-3 text-left">Tier / Qty</th>
                                        <th className="px-5 py-3 text-left">Outcome</th>
                                        <th className="px-5 py-3 text-left">Time</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-gray-200 dark:divide-gray-700">
                                    {sessionHistory.map((item, idx) => {
                                        const meta = OUTCOME_STYLES[item.outcome] || OUTCOME_STYLES.INVALID_QR_TOKEN;
                                        return (
                                            <tr key={`sess-${idx}`} className="hover:bg-gray-50 dark:hover:bg-gray-750/50">
                                                <td className="px-5 py-3 font-mono font-semibold text-gray-900 dark:text-gray-100">
                                                    {item.booking?.ticketCode || item.decrypted?.code || "—"}
                                                </td>
                                                <td className="px-5 py-3 text-gray-800 dark:text-gray-200">
                                                    {item.booking?.attendee?.name || item.decrypted?.att || "Unknown"}
                                                </td>
                                                <td className="px-5 py-3 text-gray-600 dark:text-gray-300">
                                                    {item.booking?.event?.title || item.eventTitle || "—"}
                                                </td>
                                                <td className="px-5 py-3 text-gray-600 dark:text-gray-300">
                                                    {item.booking?.ticket
                                                        ? `${item.booking.ticket.quantity} × ${item.booking.ticket.name}`
                                                        : item.decrypted?.tkt
                                                        ? `${item.decrypted.qty || 1} × ${item.decrypted.tkt}`
                                                        : "—"}
                                                </td>
                                                <td className="px-5 py-3">
                                                    <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${meta.badge}`}>
                                                        {meta.label}
                                                    </span>
                                                </td>
                                                <td className="px-5 py-3 text-xs text-gray-500 dark:text-gray-400">
                                                    {formatTime(item.scannedAt)}
                                                </td>
                                            </tr>
                                        );
                                    })}
                                    {recentCheckIns.map((rec) => (
                                        <tr key={rec._id} className="hover:bg-gray-50 dark:hover:bg-gray-750/50">
                                            <td className="px-5 py-3 font-mono font-semibold text-gray-900 dark:text-gray-100">
                                                {rec.ticketCode || `EH-${String(rec._id).slice(-6).toUpperCase()}`}
                                            </td>
                                            <td className="px-5 py-3 text-gray-800 dark:text-gray-200">
                                                {`${rec.attendee?.first_name || ""} ${rec.attendee?.last_name || ""}`.trim() || "Attendee"}
                                            </td>
                                            <td className="px-5 py-3 text-gray-600 dark:text-gray-300">
                                                {rec.event?.title || "—"}
                                            </td>
                                            <td className="px-5 py-3 text-gray-600 dark:text-gray-300">
                                                {rec.ticket?.quantity || 1} × {rec.ticket?.name || "Standard"}
                                            </td>
                                            <td className="px-5 py-3">
                                                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-600 text-white">
                                                    Checked In
                                                </span>
                                            </td>
                                            <td className="px-5 py-3 text-xs text-gray-500 dark:text-gray-400">
                                                {rec.checkIn?.checkedInAt
                                                    ? formatDateTime(rec.checkIn.checkedInAt)
                                                    : "—"}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </div>
            </div>

            {/* Gate Staff / Scanner Access Manager Modal (Organizers only) */}
            {!isScannerStaff && (
                <Modal
                    isOpen={staffModalOpen}
                    onClose={() => setStaffModalOpen(false)}
                    title="Gate Scanner Staff Access"
                    subtitle="Create temporary event-scoped passes (e.g. 4 exits) or permanent passes for all your events. Staff passes are NOT counted as user accounts and only unlock Ticket Scanner."
                    maxWidth="max-w-3xl"
                >
                    <div className="space-y-6">
                        <form noValidate onSubmit={handleCreateScanners} className="bg-gray-50 dark:bg-gray-900/50 border border-gray-200 dark:border-gray-700 rounded-xl p-4 space-y-4">
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <Select
                                    label="Access Type"
                                    value={scannerScope}
                                    onChange={setScannerScope}
                                    options={[
                                        { label: "Temporary (Single Event, Auto-Expires)", value: "temporary" },
                                        { label: "Permanent (All Your Events)", value: "permanent" },
                                    ]}
                                    size="sm"
                                />

                                {scannerScope === "temporary" && (
                                    <Select
                                        label="Assigned Event *"
                                        value={scannerEventId || selectedEventId}
                                        onChange={setScannerEventId}
                                        options={events.map((ev) => ({
                                            label: ev.title,
                                            value: ev._id,
                                        }))}
                                        size="sm"
                                    />
                                )}
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <Input
                                    label="Single Staff / Gate Name"
                                    placeholder="e.g. North Exit Gate 1"
                                    value={scannerName}
                                    onChange={setScannerName}
                                />
                                {scannerScope === "temporary" && (
                                    <Input
                                        label="Expires After Event (Hours)"
                                        type="number"
                                        min={1}
                                        max={720}
                                        value={scannerExpiryHours}
                                        onChange={setScannerExpiryHours}
                                    />
                                )}
                            </div>

                            <Input
                                label="Or Batch Create Multiple Exits (comma-separated)"
                                placeholder="e.g. North Exit, South Exit, East Exit, West Exit"
                                value={scannerGatesInput}
                                onChange={setScannerGatesInput}
                                helperText="Quickly generate separate credentials for multiple gates/workers at once."
                            />

                            <div className="flex justify-end">
                                <button
                                    type="submit"
                                    disabled={creatingScanner}
                                    className="px-4 py-2 rounded-lg bg-purple-600 hover:bg-purple-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                                >
                                    {creatingScanner ? "Generating..." : "Create Scanner Credential(s)"}
                                </button>
                            </div>
                        </form>

                        {createdCredentials.length > 0 && (
                            <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 space-y-2">
                                <div className="flex items-center justify-between">
                                    <h4 className="text-xs font-bold uppercase tracking-wider text-emerald-800 dark:text-emerald-200">
                                        Generated Gate Login Credentials (Copy &amp; Share Now)
                                    </h4>
                                    <button
                                        type="button"
                                        onClick={() => setCreatedCredentials([])}
                                        className="text-xs text-emerald-700 dark:text-emerald-300 hover:underline cursor-pointer"
                                    >
                                        Dismiss
                                    </button>
                                </div>
                                <div className="space-y-2">
                                    {createdCredentials.map((cred) => (
                                        <div
                                            key={cred._id || cred.accessCode}
                                            className="flex flex-wrap items-center justify-between gap-2 bg-white dark:bg-gray-900 border border-emerald-200 dark:border-emerald-800 rounded-lg px-3 py-2 text-xs"
                                        >
                                            <div>
                                                <span className="font-semibold text-gray-900 dark:text-gray-100">{cred.name}</span>
                                                <span className="ml-2 font-mono text-purple-700 dark:text-purple-300">
                                                    ID: {cred.accessCode}
                                                </span>
                                                <span className="ml-2 font-mono text-emerald-700 dark:text-emerald-300">
                                                    Passcode: {cred.plainPasscode}
                                                </span>
                                            </div>
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    navigator.clipboard?.writeText(
                                                        `Gate: ${cred.name}\nSign In at /auth/signin\nAccess Code: ${cred.accessCode}\nPasscode: ${cred.plainPasscode}`
                                                    );
                                                    setToast({ type: "success", message: `Copied credentials for ${cred.name}` });
                                                }}
                                                className="px-2.5 py-1 rounded bg-emerald-600 text-white font-semibold cursor-pointer"
                                            >
                                                Copy
                                            </button>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}

                        <div className="space-y-2">
                            <h4 className="text-sm font-semibold text-gray-900 dark:text-gray-100">
                                Active &amp; Historical Gate Scanners ({scanners.length})
                            </h4>
                            {loadingScanners ? (
                                <p className="text-xs text-gray-500 py-4 text-center">Loading scanners...</p>
                            ) : scanners.length === 0 ? (
                                <p className="text-xs text-gray-500 py-4 text-center border border-dashed border-gray-200 dark:border-gray-700 rounded-xl">
                                    No gate scanner accounts created yet.
                                </p>
                            ) : (
                                <div className="divide-y divide-gray-200 dark:divide-gray-700 border border-gray-200 dark:border-gray-700 rounded-xl overflow-hidden">
                                    {scanners.map((sc) => (
                                        <div key={sc._id} className="p-3 bg-white dark:bg-gray-800 flex flex-wrap items-center justify-between gap-3 text-xs">
                                            <div>
                                                <div className="flex items-center gap-2">
                                                    <span className="font-semibold text-gray-900 dark:text-gray-100">{sc.name}</span>
                                                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                                                        sc.scope === "permanent"
                                                            ? "bg-blue-100 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300"
                                                            : "bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300"
                                                    }`}>
                                                        {sc.scope}
                                                    </span>
                                                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                                        sc.isActive && !sc.isExpired
                                                            ? "bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300"
                                                            : "bg-gray-100 dark:bg-gray-700 text-gray-500"
                                                    }`}>
                                                        {sc.isExpired ? "Expired" : sc.isActive ? "Active" : "Paused"}
                                                    </span>
                                                </div>
                                                <p className="text-gray-500 dark:text-gray-400 mt-0.5 font-mono">
                                                    {sc.accessCode} • Scans: {sc.scanCount || 0}
                                                    {sc.event?.title ? ` • Event: ${sc.event.title}` : " • All Events"}
                                                </p>
                                            </div>
                                            <div className="flex items-center gap-2">
                                                <button
                                                    type="button"
                                                    onClick={() => handleToggleScannerActive(sc)}
                                                    className="px-2.5 py-1 rounded border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700 cursor-pointer"
                                                >
                                                    {sc.isActive ? "Pause" : "Resume"}
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => handleRegeneratePasscode(sc)}
                                                    className="px-2.5 py-1 rounded border border-purple-300 dark:border-purple-700 text-purple-700 dark:text-purple-300 hover:bg-purple-50 dark:hover:bg-purple-950/40 cursor-pointer"
                                                >
                                                    New Passcode
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => handleDeleteScanner(sc._id)}
                                                    className="px-2.5 py-1 rounded border border-red-300 dark:border-red-700 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                                                >
                                                    Revoke
                                                </button>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    </div>
                </Modal>
            )}

            {toast && (
                <Toast
                    message={toast.message}
                    type={toast.type}
                    onClose={() => setToast(null)}
                />
            )}
        </div>
    );
}
