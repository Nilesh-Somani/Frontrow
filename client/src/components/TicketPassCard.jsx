import { useState } from "react";
import {
    BrandIcon,
    CalendarOutlineIcon,
    LocationIcon,
    TimeIcon,
    DownloadIcon,
    CopyIcon,
    CheckIcon,
    SecureIcon,
} from "./Icon";
import { Tooltip } from "../ui";
import { formatMoney } from "../utils/currency";
import { formatEventSchedule } from "../utils/timezone";
import { usePreferences } from "../hooks/usePreferences";

function resolvePassTheme(ticketName = "", mode = "physical") {
    const lower = String(ticketName).toLowerCase();
    if (lower.includes("vip") || lower.includes("platinum") || lower.includes("gold")) {
        return {
            banner: "bg-linear-to-r from-purple-950 via-purple-700 to-pink-600",
            tierBadge: "bg-amber-300/25 text-amber-100 border-amber-300/60",
            stubBg: "bg-linear-to-b from-purple-50 via-white to-pink-50 dark:from-purple-950/40 dark:via-gray-850 dark:to-pink-950/30",
            admitBadge: "bg-purple-700 dark:bg-purple-600 text-white",
        };
    }
    if (mode === "online") {
        return {
            banner: "bg-linear-to-r from-indigo-950 via-indigo-600 to-sky-500",
            tierBadge: "bg-white/20 text-white border-white/40",
            stubBg: "bg-linear-to-b from-indigo-50 via-white to-sky-50 dark:from-indigo-950/40 dark:via-gray-850 dark:to-sky-950/30",
            admitBadge: "bg-indigo-600 text-white",
        };
    }
    return {
        banner: "bg-linear-to-r from-purple-900 via-purple-600 to-pink-600",
        tierBadge: "bg-white/20 text-white border-white/40",
        stubBg: "bg-linear-to-b from-purple-50 via-white to-pink-50 dark:from-purple-950/40 dark:via-gray-850 dark:to-pink-950/30",
        admitBadge: "bg-purple-600 text-white",
    };
}

/**
 * Authentic two-part perforated Event Admission Ticket Pass matching Frontrow's theme
 * and the generated PDF ticket layout.
 */
export default function TicketPassCard({ booking, event, onDownloadPdf }) {
    const { currency: viewerCurrency, timezone, language } = usePreferences();
    const [copiedToken, setCopiedToken] = useState(false);

    if (!booking) return null;

    const resolvedEvent = booking.resolvedEvent || event || {};
    const eventTitle = resolvedEvent.title || "Event Pass";
    const coverUrl =
        resolvedEvent.coverImage ||
        event?.images?.cover?.url ||
        event?.images?.card?.url ||
        "";

    const mode = booking.attendanceMode || event?.location?.mode || "physical";
    const ticketName = booking.ticket?.name || "Standard";
    const qty = booking.ticket?.quantity || 1;
    const theme = resolvePassTheme(ticketName, mode);

    const schedule = formatEventSchedule(
        {
            date: resolvedEvent.date || event?.date,
            startTime: resolvedEvent.startTime || event?.startTime,
            timezone: event?.timezone || timezone,
        },
        timezone,
        language,
        false
    );

    const venueName =
        mode === "online"
            ? event?.location?.online?.platform || "Online Event"
            : resolvedEvent.locationName ||
              event?.location?.physical?.venueSnapshot?.name ||
              "Venue TBA";

    const attendeeName =
        `${booking.attendee?.first_name || ""} ${booking.attendee?.last_name || ""}`.trim() ||
        "Attendee";
    const attendeeEmail = booking.attendee?.email || "";

    const ticketCode =
        booking.ticketCode ||
        `EH-${String(booking._id || "").slice(-6).toUpperCase() || "PASS"}`;

    const amountNum = Number(booking.amountPaid || 0);
    const currencyCode = booking.currency || event?.currency || "INR";
    const amountLabel =
        amountNum > 0
            ? formatMoney({
                  amount: amountNum,
                  fromCurrency: currencyCode,
                  toCurrency: viewerCurrency,
                  locale: language,
              })
            : "FREE";

    const handleCopyToken = async () => {
        if (!booking.qrToken) return;
        try {
            await navigator.clipboard.writeText(booking.qrToken);
            setCopiedToken(true);
            setTimeout(() => setCopiedToken(false), 2000);
        } catch {
            // Clipboard unavailable
        }
    };

    const isCheckedIn = Boolean(booking.checkIn?.isCheckedIn);

    return (
        <div className="w-full text-left">
            <div className="relative flex flex-col md:flex-row rounded-2xl overflow-hidden border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-850 shadow-xl">
                {/* LEFT: MAIN TICKET PASS */}
                <div className="flex-1 flex flex-col justify-between min-w-0">
                    {/* Gradient + Cover Banner */}
                    <div className={`relative px-6 py-5 text-white overflow-hidden ${theme.banner}`}>
                        {coverUrl && (
                            <div
                                aria-hidden="true"
                                className="absolute inset-0 bg-cover bg-center opacity-20"
                                style={{ backgroundImage: `url(${coverUrl})` }}
                            />
                        )}
                        <div className="relative z-10">
                            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                                <div className="flex items-center gap-2 text-xs font-extrabold tracking-wider uppercase">
                                    <span className="w-6 h-6 rounded-md bg-white/20 border border-white/35 flex items-center justify-center">
                                        <BrandIcon size={14} className="text-white" />
                                    </span>
                                    <span>Frontrow Pass</span>
                                </div>
                                <div className="flex flex-wrap items-center gap-1.5">
                                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-white/20 border border-white/30">
                                        {mode === "online"
                                            ? "Virtual Pass"
                                            : mode === "hybrid"
                                            ? "Hybrid Pass"
                                            : "Physical Pass"}
                                    </span>
                                    <span
                                        className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border ${theme.tierBadge}`}
                                    >
                                        {ticketName}
                                    </span>
                                    <span
                                        className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                                            isCheckedIn
                                                ? "bg-emerald-400/30 border border-emerald-200/70 text-emerald-50"
                                                : "bg-white/20 border border-white/30 text-white"
                                        }`}
                                    >
                                        {isCheckedIn ? "Checked In" : (booking.status || "confirmed").toUpperCase()}
                                    </span>
                                </div>
                            </div>
                            <h3 className="text-xl sm:text-2xl font-extrabold leading-tight tracking-tight truncate">
                                {eventTitle}
                            </h3>
                        </div>
                    </div>

                    {/* Ticket Metadata */}
                    <div className="p-6 space-y-5">
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pb-4 border-b border-gray-200 dark:border-gray-700">
                            <div>
                                <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-1 flex items-center gap-1">
                                    <CalendarOutlineIcon size={12} className="text-purple-600 dark:text-purple-400" />
                                    Date &amp; Time
                                </p>
                                <p className="text-sm font-bold text-gray-900 dark:text-gray-100">
                                    {schedule.dateStr || "Date TBA"}
                                </p>
                                <p className="text-xs text-gray-500 dark:text-gray-400 flex items-center gap-1 mt-0.5">
                                    <TimeIcon size={11} />
                                    {schedule.timeStr || resolvedEvent.startTime || "10:00 AM"}
                                </p>
                            </div>

                            <div>
                                <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-1 flex items-center gap-1">
                                    <LocationIcon size={12} className="text-purple-600 dark:text-purple-400" />
                                    {mode === "online" ? "Platform" : "Venue"}
                                </p>
                                <p className="text-sm font-bold text-gray-900 dark:text-gray-100 truncate">
                                    {venueName}
                                </p>
                                <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                                    {mode === "online" ? "Online Stream Access" : "Present QR at gate"}
                                </p>
                            </div>

                            <div>
                                <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-1">
                                    Admission
                                </p>
                                <p className="text-sm font-bold text-gray-900 dark:text-gray-100">
                                    {qty} × {ticketName}
                                </p>
                                <p className="text-xs font-semibold text-purple-600 dark:text-purple-400 mt-0.5">
                                    {amountLabel}
                                </p>
                            </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-gray-50 dark:bg-gray-800/70 border border-gray-200 dark:border-gray-700 rounded-xl p-4">
                            <div className="min-w-0">
                                <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-0.5">
                                    Ticket Holder
                                </p>
                                <p className="text-sm font-bold text-gray-900 dark:text-gray-100 truncate">
                                    {attendeeName}
                                </p>
                                {attendeeEmail && (
                                    <p className="text-xs text-gray-500 dark:text-gray-400 truncate">
                                        {attendeeEmail}
                                    </p>
                                )}
                            </div>
                            <div>
                                <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-0.5">
                                    Ticket Serial
                                </p>
                                <p className="text-sm font-extrabold font-mono text-gray-900 dark:text-gray-100">
                                    {ticketCode}
                                </p>
                                <p className="text-[11px] font-mono text-gray-500 dark:text-gray-400 truncate">
                                    ID: {booking._id}
                                </p>
                            </div>
                        </div>
                    </div>

                    {/* Footer Strip with Decorative Micro-Barcode */}
                    <div className="px-6 py-3 bg-gray-50 dark:bg-gray-800/80 border-t border-gray-200 dark:border-gray-700 flex flex-wrap items-center justify-between gap-3 text-[11px] text-gray-500 dark:text-gray-400">
                        <div className="flex items-center gap-0.5 h-4" aria-hidden="true">
                            {[3, 1, 4, 2, 1, 3, 2, 4, 1, 3, 2, 1, 4, 2, 3].map((w, idx) => (
                                <span
                                    key={idx}
                                    className="h-full bg-gray-700 dark:bg-gray-300 rounded-[1px]"
                                    style={{ width: `${w}px` }}
                                />
                            ))}
                        </div>
                        <span className="flex items-center gap-1 font-medium">
                            <SecureIcon size={13} className="text-purple-600 dark:text-purple-400" />
                            AES-256-GCM Encrypted Entry Pass
                        </span>
                    </div>
                </div>

                {/* PERFORATION LINE + NOTCHES */}
                <div className="relative border-t-2 md:border-t-0 md:border-l-2 border-dashed border-gray-300 dark:border-gray-600 flex items-center justify-center">
                    <span
                        aria-hidden="true"
                        className="hidden md:block absolute -top-3 -left-3 w-6 h-6 rounded-full bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700"
                    />
                    <span
                        aria-hidden="true"
                        className="hidden md:block absolute -bottom-3 -left-3 w-6 h-6 rounded-full bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700"
                    />
                </div>

                {/* RIGHT: TEAR-OFF QR STUB */}
                <div className={`md:w-72 shrink-0 p-6 flex flex-col items-center justify-between text-center gap-4 ${theme.stubBg}`}>
                    <div>
                        <span
                            className={`inline-block px-3.5 py-1 rounded-full text-[11px] font-extrabold uppercase tracking-widest ${theme.admitBadge}`}
                        >
                            Admit {qty}
                        </span>
                        <p className="mt-2 text-sm font-bold text-gray-900 dark:text-gray-100">
                            {ticketName}
                        </p>
                    </div>

                    <div className="bg-white p-3 rounded-2xl border-2 border-purple-200 dark:border-purple-700/60 shadow-md">
                        {booking.qrCode ? (
                            <img
                                src={booking.qrCode}
                                alt={`Encrypted QR Code for ${ticketCode}`}
                                className="w-40 h-40 object-contain block"
                            />
                        ) : (
                            <div className="w-40 h-40 flex items-center justify-center text-xs text-gray-400">
                                QR Unavailable
                            </div>
                        )}
                        <p className="mt-2 text-[10px] font-bold uppercase tracking-wider text-purple-700">
                            Encrypted Gate QR
                        </p>
                    </div>

                    <div className="w-full space-y-2 border-t border-dashed border-gray-300 dark:border-gray-600 pt-3">
                        <p className="font-mono text-sm font-extrabold text-gray-900 dark:text-gray-100 tracking-wider">
                            {ticketCode}
                        </p>

                        {booking.qrToken && (
                            <Tooltip
                                content={copiedToken ? "Copied encrypted pass token!" : "Copy encrypted QR token for manual verification"}
                                variant="event"
                                placement="top"
                            >
                                <button
                                    type="button"
                                    onClick={handleCopyToken}
                                    className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg border border-purple-200 dark:border-purple-700 bg-white/80 dark:bg-gray-800 text-[11px] font-semibold text-purple-700 dark:text-purple-300 hover:bg-purple-50 dark:hover:bg-purple-900/40 transition cursor-pointer"
                                >
                                    {copiedToken ? <CheckIcon size={13} /> : <CopyIcon size={13} />}
                                    {copiedToken ? "Token Copied" : "Copy Encrypted Token"}
                                </button>
                            </Tooltip>
                        )}

                        {onDownloadPdf && (
                            <button
                                type="button"
                                onClick={onDownloadPdf}
                                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-linear-to-r from-purple-600 to-pink-600 text-white text-xs font-semibold hover:opacity-95 transition shadow-xs cursor-pointer"
                            >
                                <DownloadIcon size={14} />
                                Download PDF Ticket
                            </button>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
}
