import { useDispatch, useSelector } from "react-redux";
import {
    BookingsIcon,
    CalendarOutlineIcon,
    LocationIcon,
    MoneyIcon,
    DownloadIcon,
    TimeIcon,
    QrCodeIcon,
} from "../components/Icon";
import FilterBar from "../components/FilterBar";
import TicketPassCard from "../components/TicketPassCard";
import axios from "../api/axios";
import { useEffect, useMemo, useState } from "react";
import { fetchMyBookings, downloadTicket, cancelBooking } from "../store/booking/bookingSlice";
import { fetchCategories } from "../store/category/categorySlice";
import { SkeletonTable } from "../ui/Skeleton";
import { ConfirmDialog, DatePicker, Modal, Select, Toast, Tooltip } from "../ui";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { buildBookingUrl, parseBookingUrl, buildEventDetailUrl } from "../utils/routeUtils";
import { formatMoney } from "../utils/currency";
import { formatDateTimeInTimezone, formatEventSchedule } from "../utils/timezone";
import { usePreferences } from "../hooks/usePreferences";
import { usePageTitle } from "../hooks/usePageTitle";
import { hasPermission } from "../utils/permissions";

export default function MyBookings() {
    usePageTitle("My Bookings");
    const dispatch = useDispatch();
    const navigate = useNavigate();
    const location = useLocation();
    const { status: paramStatus } = useParams();

    const currentUser = useSelector((state) => state.auth.user);
    const canCancelBooking = hasPermission(currentUser, "bookings_cancel");

    const { currency, timezone, language, dateFormat, t } = usePreferences();

    const { bookings = [], loading, error } = useSelector(
        (state) => state.booking
    );
    const { categories = [] } = useSelector((state) => state.categories || {});

    // Parse semantic URL path
    const urlFilters = useMemo(() => {
        return parseBookingUrl(location.pathname, location.search);
    }, [location.pathname, location.search]);

    const activeStatus = (paramStatus || urlFilters.status || "all").toLowerCase();

    const [search, setSearch] = useState(urlFilters.search || "");
    const [sortBy, setSortBy] = useState(urlFilters.sortBy || "newest");
    const [eventMode, setEventMode] = useState(urlFilters.eventMode || "all");
    const [category, setCategory] = useState(urlFilters.category || "all");
    const [dateFrom, setDateFrom] = useState(urlFilters.dateFrom || "");
    const [dateTo, setDateTo] = useState(urlFilters.dateTo || "");
    const [cancellingId, setCancellingId] = useState(null);
    const [bookingToCancel, setBookingToCancel] = useState(null);
    const [activePassBooking, setActivePassBooking] = useState(null);
    const [passLoading, setPassLoading] = useState(false);
    const [cancelError, setCancelError] = useState("");
    const [cancelSuccess, setCancelSuccess] = useState("");

    useEffect(() => {
        dispatch(fetchCategories());
    }, [dispatch]);

    // Sync filter state when URL changes (e.g. back/forward navigation)
    const [prevUrlFilters, setPrevUrlFilters] = useState({
        search: urlFilters.search || "",
        sortBy: urlFilters.sortBy || "newest",
        eventMode: urlFilters.eventMode || "all",
        category: urlFilters.category || "all",
        dateFrom: urlFilters.dateFrom || "",
        dateTo: urlFilters.dateTo || "",
    });
    const nextUrlSearch = urlFilters.search || "";
    const nextUrlSortBy = urlFilters.sortBy || "newest";
    const nextUrlEventMode = urlFilters.eventMode || "all";
    const nextUrlCategory = urlFilters.category || "all";
    const nextUrlDateFrom = urlFilters.dateFrom || "";
    const nextUrlDateTo = urlFilters.dateTo || "";

    if (
        prevUrlFilters.search !== nextUrlSearch ||
        prevUrlFilters.sortBy !== nextUrlSortBy ||
        prevUrlFilters.eventMode !== nextUrlEventMode ||
        prevUrlFilters.category !== nextUrlCategory ||
        prevUrlFilters.dateFrom !== nextUrlDateFrom ||
        prevUrlFilters.dateTo !== nextUrlDateTo
    ) {
        setPrevUrlFilters({
            search: nextUrlSearch,
            sortBy: nextUrlSortBy,
            eventMode: nextUrlEventMode,
            category: nextUrlCategory,
            dateFrom: nextUrlDateFrom,
            dateTo: nextUrlDateTo,
        });
        setSearch(nextUrlSearch);
        setSortBy(nextUrlSortBy);
        setEventMode(nextUrlEventMode);
        setCategory(nextUrlCategory);
        setDateFrom(nextUrlDateFrom);
        setDateTo(nextUrlDateTo);
    }

    const currentUrlPayload = useMemo(
        () => ({ status: activeStatus, search, sortBy, eventMode, category, dateFrom, dateTo }),
        [activeStatus, search, sortBy, eventMode, category, dateFrom, dateTo]
    );

    // Backward compatibility redirect: remove query strings if present
    useEffect(() => {
        if (location.search) {
            navigate(buildBookingUrl(currentUrlPayload), {
                replace: true,
            });
        }
    }, [location.search, currentUrlPayload, navigate]);

    // Fetch bookings whenever status filter changes
    useEffect(() => {
        dispatch(fetchMyBookings({ status: activeStatus }));
    }, [dispatch, activeStatus]);

    const handleStatusChange = (newStatus) => {
        const nextStatus = newStatus === activeStatus ? "all" : newStatus;
        navigate(buildBookingUrl({ ...currentUrlPayload, status: nextStatus }));
    };

    const handleSearchChange = (newSearch) => {
        setSearch(newSearch);
        navigate(buildBookingUrl({ ...currentUrlPayload, search: newSearch }), {
            replace: true,
        });
    };

    const handleSortChange = (newSort) => {
        setSortBy(newSort);
        navigate(buildBookingUrl({ ...currentUrlPayload, sortBy: newSort }), {
            replace: true,
        });
    };

    const handleEventModeChange = (val) => {
        const next = val || "all";
        setEventMode(next);
        navigate(buildBookingUrl({ ...currentUrlPayload, eventMode: next }), { replace: true });
    };

    const handleCategoryChange = (val) => {
        const next = val || "all";
        setCategory(next);
        navigate(buildBookingUrl({ ...currentUrlPayload, category: next }), { replace: true });
    };

    const handleDateFromChange = (val) => {
        setDateFrom(val);
        navigate(buildBookingUrl({ ...currentUrlPayload, dateFrom: val }), { replace: true });
    };

    const handleDateToChange = (val) => {
        setDateTo(val);
        navigate(buildBookingUrl({ ...currentUrlPayload, dateTo: val }), { replace: true });
    };

    const hasActiveFilters =
        activeStatus !== "all" ||
        Boolean(search.trim()) ||
        eventMode !== "all" ||
        category !== "all" ||
        Boolean(dateFrom) ||
        Boolean(dateTo) ||
        sortBy !== "newest";

    const clearAllFilters = () => {
        setSearch("");
        setSortBy("newest");
        setEventMode("all");
        setCategory("all");
        setDateFrom("");
        setDateTo("");
        navigate("/mybookings");
    };

    const handleDownload = (bookingId) => {
        dispatch(downloadTicket(bookingId));
    };

    const handleViewPass = async (booking) => {
        setActivePassBooking(booking);
        if (!booking?.qrToken || !booking?.qrCode) {
            setPassLoading(true);
            try {
                const res = await axios.get(`/bookings/${booking._id}/pass`);
                if (res.data?.data?.booking) {
                    setActivePassBooking(res.data.data.booking);
                }
            } catch {
                // Keep existing booking info
            } finally {
                setPassLoading(false);
            }
        }
    };

    const handleConfirmCancel = async () => {
        if (!bookingToCancel || cancellingId) return;
        setCancellingId(bookingToCancel._id);
        try {
            await dispatch(cancelBooking(bookingToCancel._id)).unwrap();
            setCancelSuccess("Your booking has been cancelled successfully.");
            setBookingToCancel(null);
        } catch (err) {
            setCancelError(typeof err === "string" ? err : err?.message || "Failed to cancel booking. Please try again.");
            setBookingToCancel(null);
        } finally {
            setCancellingId(null);
        }
    };

    // Client-side filtering & sorting for instant responsiveness
    const filteredBookings = useMemo(() => {
        let data = [...bookings];

        // Status Filter: "all" displays everything; otherwise filter
        if (activeStatus && activeStatus !== "all") {
            data = data.filter((b) => b.status === activeStatus);
        }

        // Search Filter
        if (search.trim()) {
            const q = search.toLowerCase();
            data = data.filter((b) => {
                const title = b.resolvedEvent?.title || b.event?.title || "";
                const loc = b.resolvedEvent?.locationName || "";
                const refCode = b._id ? b._id.slice(-6).toUpperCase() : "";
                return (
                    title.toLowerCase().includes(q) ||
                    loc.toLowerCase().includes(q) ||
                    refCode.toLowerCase().includes(q)
                );
            });
        }

        // Event Mode Filter
        if (eventMode && eventMode !== "all") {
            data = data.filter((b) => {
                const mode = (b.resolvedEvent?.locationMode || b.event?.location?.mode || b.attendanceMode || "").toLowerCase();
                return mode === eventMode.toLowerCase();
            });
        }

        // Category Filter
        if (category && category !== "all") {
            const catTarget = category.toLowerCase();
            data = data.filter((b) =>
                (b.resolvedEvent?.categories || b.event?.categories || []).some((c) => {
                    const idStr = String(c?._id || c || "").toLowerCase();
                    const slugStr = String(c?.slug || "").toLowerCase();
                    const nameStr = String(c?.name || "").toLowerCase();
                    return idStr === catTarget || slugStr === catTarget || nameStr === catTarget;
                })
            );
        }

        // Date Range Filter (on event date, fallback to booking date)
        if (dateFrom || dateTo) {
            const fromTs = dateFrom ? new Date(`${dateFrom}T00:00:00`).getTime() : null;
            const toTs = dateTo ? new Date(`${dateTo}T23:59:59`).getTime() : null;
            data = data.filter((b) => {
                const rawDate = b.resolvedEvent?.date || b.event?.date || b.createdAt;
                const ts = rawDate ? new Date(rawDate).getTime() : NaN;
                if (isNaN(ts)) return false;
                if (fromTs && ts < fromTs) return false;
                if (toTs && ts > toTs) return false;
                return true;
            });
        }

        // Sort By
        if (sortBy === "newest") {
            data.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
        } else if (sortBy === "oldest") {
            data.sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
        } else if (sortBy === "amount") {
            data.sort((a, b) => (b.amountPaid || 0) - (a.amountPaid || 0));
        }

        return data;
    }, [bookings, activeStatus, search, sortBy, eventMode, category, dateFrom, dateTo]);

    const categoryOptions = useMemo(() => {
        const map = new Map();
        for (const c of categories) {
            if (c?.name) map.set(c.slug || c._id || c.name, { label: c.name, value: c.slug || c.name });
        }
        for (const b of bookings) {
            for (const c of b.resolvedEvent?.categories || b.event?.categories || []) {
                if (c && typeof c === "object" && c.name) {
                    const key = c.slug || c._id || c.name;
                    if (!map.has(key)) map.set(key, { label: c.name, value: c.slug || c.name });
                }
            }
        }
        return [{ label: "All Categories", value: "all" }, ...Array.from(map.values())];
    }, [categories, bookings]);

    return (
        <main className="py-8 pb-16 flex-1 bg-gray-50 dark:bg-gray-900 transition-colors">
            <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
                {/* Header */}
                <div className="flex flex-col gap-4 mb-8">
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                        <div>
                            <h1 className="text-3xl font-bold text-gray-900 dark:text-gray-100">
                                My Bookings
                            </h1>
                            <p className="text-gray-600 dark:text-gray-400 mt-1 text-sm">
                                View your booked events, download admission tickets, or manage reservations
                            </p>
                        </div>
                        {hasActiveFilters && (
                            <button
                                type="button"
                                onClick={clearAllFilters}
                                className="self-start sm:self-auto text-xs font-semibold text-purple-600 dark:text-purple-400 hover:underline px-3 py-1.5 rounded-lg border border-purple-200 dark:border-purple-800 bg-white dark:bg-gray-800 cursor-pointer"
                            >
                                Clear all
                            </button>
                        )}
                    </div>

                    <FilterBar
                        searchValue={search}
                        onSearchChange={handleSearchChange}
                        sortValue={sortBy}
                        onSortChange={handleSortChange}
                        sortOptions={[
                            { label: "Newest", value: "newest" },
                            { label: "Oldest", value: "oldest" },
                            { label: "Amount", value: "amount" },
                        ]}
                        statusValue={activeStatus}
                        onStatusChange={handleStatusChange}
                        statusTabs={[
                            { label: "All", value: "all" },
                            { label: "Confirmed", value: "confirmed" },
                            { label: "Cancelled", value: "cancelled" },
                        ]}
                    />

                    {/* Extended Filters: Date Range, Event Mode, Category */}
                    <div className="bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 shadow-xs">
                        <DatePicker
                            label="Event From Date"
                            placeholder="Start date"
                            value={dateFrom}
                            max={dateTo || undefined}
                            variant="filter"
                            showPresets={true}
                            onChange={handleDateFromChange}
                        />
                        <DatePicker
                            label="Event To Date"
                            placeholder="End date"
                            value={dateTo}
                            min={dateFrom || undefined}
                            variant="filter"
                            showPresets={true}
                            onChange={handleDateToChange}
                        />
                        <Select
                            label="Event Mode"
                            value={eventMode}
                            onChange={handleEventModeChange}
                            variant="filter"
                            options={[
                                { label: "All Modes", value: "all" },
                                { label: "Physical", value: "physical" },
                                { label: "Online", value: "online" },
                                { label: "Hybrid", value: "hybrid" },
                            ]}
                        />
                        <Select
                            label="Category"
                            value={category}
                            onChange={handleCategoryChange}
                            variant="filter"
                            options={categoryOptions}
                        />
                    </div>
                </div>

                {/* Loading State */}
                {loading && <SkeletonTable rows={4} />}

                {/* Error State */}
                {error && (
                    <div className="bg-red-50 dark:bg-red-900/30 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-300 px-4 py-3 rounded-xl text-center mb-6">
                        {error}
                    </div>
                )}

                {/* Empty State */}
                {!loading && filteredBookings.length === 0 && (
                    <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl p-12 text-center text-gray-500 dark:text-gray-400 shadow-xs">
                        <BookingsIcon size={40} className="mx-auto text-gray-300 dark:text-gray-600 mb-3" />
                        <h3 className="font-semibold text-lg text-gray-800 dark:text-gray-200">
                            {activeStatus === "confirmed"
                                ? "No confirmed bookings"
                                : activeStatus === "cancelled"
                                ? "No cancelled bookings"
                                : "No bookings found"}
                        </h3>
                        <p className="text-sm text-gray-400 dark:text-gray-500 mt-1">
                            Browse upcoming events and reserve your first experience.
                        </p>
                        <div className="mt-5">
                            <Link
                                to="/events"
                                className="inline-flex px-5 py-2.5 text-sm font-medium bg-purple-600 text-white rounded-lg hover:bg-purple-700 transition shadow-xs"
                            >
                                Browse Events
                            </Link>
                        </div>
                    </div>
                )}

                {/* Bookings List */}
                {!loading && filteredBookings.length > 0 && (
                    <div className="space-y-4">
                        {filteredBookings.map((b) => {
                            const ev = b.resolvedEvent || b.event || {};
                            const eventTitle = ev.title || "Event Booking";
                            const eventDetailUrl = (ev._id || ev.slug || b.event?._id)
                                ? buildEventDetailUrl({
                                    _id: ev._id || b.event?._id,
                                    slug: ev.slug || b.event?.slug,
                                    title: ev.title,
                                })
                                : null;
                            const isMissing = Boolean(ev.isMissing);

                            const evSchedule = formatEventSchedule(ev, timezone, language, false);
                            const eventDateFormatted = evSchedule.dateStr || "Date TBA";
                            const eventTime = evSchedule.timeStr || ev.startTime || "10:00 AM";
                            const locationDisplay = ev.locationName || "Venue TBA";

                            const isCancelled = b.status === "cancelled";
                            const isExpired = Boolean(b.isExpired);
                            const canCancel = Boolean(b.canCancel);

                            return (
                                <div
                                    key={b._id}
                                    className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl p-6 flex flex-col md:flex-row md:justify-between md:items-center gap-6 shadow-xs hover:shadow-md transition"
                                >
                                    {/* Left: Event & Ticket Details */}
                                    <div className="space-y-2 flex-1">
                                        <div className="flex flex-wrap items-center gap-2.5">
                                            <h2 className="font-bold text-lg text-gray-900 dark:text-gray-100">
                                                {eventTitle}
                                            </h2>

                                            {/* Status Badge */}
                                            {isCancelled ? (
                                                <span className="px-2.5 py-0.5 text-xs font-semibold rounded-full bg-red-100 dark:bg-red-900/40 text-red-700 dark:text-red-300">
                                                    Cancelled
                                                </span>
                                            ) : isExpired ? (
                                                <span className="px-2.5 py-0.5 text-xs font-semibold rounded-full bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-300">
                                                    Completed / Expired
                                                </span>
                                            ) : b.status === "confirmed" ? (
                                                <span className="px-2.5 py-0.5 text-xs font-semibold rounded-full bg-green-100 dark:bg-green-900/40 text-green-700 dark:text-green-300">
                                                    Confirmed
                                                </span>
                                            ) : (
                                                <span className="px-2.5 py-0.5 text-xs font-semibold rounded-full bg-yellow-100 dark:bg-yellow-900/40 text-yellow-700 dark:text-yellow-300 capitalize">
                                                    {b.status}
                                                </span>
                                            )}

                                            {/* Missing/Deleted Notice */}
                                            {isMissing && (
                                                <span className="px-2 py-0.5 text-xs font-medium rounded bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-300">
                                                    Archived Event
                                                </span>
                                            )}

                                            {/* Gate Check-In Badge */}
                                            {b.checkIn?.isCheckedIn && (
                                                <span className="px-2.5 py-0.5 text-xs font-semibold rounded-full bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300">
                                                    Checked In
                                                </span>
                                            )}
                                        </div>

                                        {/* Event Date & Location */}
                                        <div className="flex flex-wrap items-center gap-4 text-xs text-gray-600 dark:text-gray-400">
                                            <span className="flex items-center gap-1">
                                                <CalendarOutlineIcon size={14} className="text-purple-600 dark:text-purple-400" />
                                                {eventDateFormatted}
                                            </span>
                                            {eventTime && (
                                                <span className="flex items-center gap-1">
                                                    <TimeIcon size={14} className="text-purple-600 dark:text-purple-400" />
                                                    {eventTime}
                                                </span>
                                            )}
                                            <span className="flex items-center gap-1">
                                                <LocationIcon size={14} className="text-purple-600 dark:text-purple-400" />
                                                {locationDisplay}
                                            </span>
                                        </div>

                                        {/* Ticket Type & Reference */}
                                        <div className="flex flex-wrap items-center gap-3 text-xs text-gray-500 dark:text-gray-400 pt-1">
                                            <span>
                                                Ticket:{" "}
                                                <span className="font-semibold text-gray-700 dark:text-gray-300">
                                                    {b.ticket?.name || "Standard"}
                                                </span>{" "}
                                                × {b.ticket?.quantity || 1}
                                            </span>
                                            <span>•</span>
                                            <span>
                                                Booked on {formatDateTimeInTimezone(b.createdAt, timezone, { dateFormat }, language)}
                                            </span>
                                            <span>•</span>
                                            <span className="font-mono">
                                                Ref: #{b._id ? b._id.slice(-6).toUpperCase() : ""}
                                            </span>
                                        </div>
                                    </div>

                                    {/* Right: Payment, Refund & Action Buttons */}
                                    <div className="flex flex-row md:flex-col items-center md:items-end justify-between gap-3 pt-4 md:pt-0 border-t md:border-0 border-gray-100 dark:border-gray-700">
                                        <div className="text-left md:text-right">
                                            <p className="font-bold text-lg text-purple-600 dark:text-purple-400 flex items-center md:justify-end gap-1">
                                                <MoneyIcon size={18} />
                                                {b.amountPaid > 0
                                                    ? formatMoney({
                                                          amount: b.amountPaid,
                                                          fromCurrency: b.currency || ev.originalCurrency || ev.currency || "INR",
                                                          toCurrency: currency,
                                                          locale: language,
                                                          lockedRates: ev.currencyRateMode === "fixed" ? ev.lockedExchangeRates : null,
                                                      })
                                                    : (t("events.free") || "Free")}
                                            </p>

                                            {/* Refund Status */}
                                            {isCancelled && b.amountPaid > 0 && (
                                                <div className="mt-1">
                                                    {b.refundStatus === "processed" ? (
                                                        <span className="inline-block text-xs font-medium text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 px-2 py-0.5 rounded">
                                                            Refund Processed
                                                        </span>
                                                    ) : b.refundStatus === "pending" ? (
                                                        <span className="inline-block text-xs font-medium text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 px-2 py-0.5 rounded">
                                                            Refund Pending
                                                        </span>
                                                    ) : b.refundStatus === "failed" ? (
                                                        <span className="inline-block text-xs font-medium text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 px-2 py-0.5 rounded">
                                                            Refund Failed
                                                        </span>
                                                    ) : null}
                                                </div>
                                            )}
                                        </div>

                                        {/* Actions */}
                                        <div className="flex flex-wrap items-center gap-2">
                                            {/* Interactive Admission Pass + PDF Ticket */}
                                            {!isCancelled && (
                                                <>
                                                    <Tooltip content="View digital ticket pass & encrypted QR" variant="event" placement="top">
                                                        <button
                                                            type="button"
                                                            onClick={() => handleViewPass(b)}
                                                            className="px-3.5 py-1.5 bg-purple-600 hover:bg-purple-700 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer shadow-2xs"
                                                        >
                                                            <QrCodeIcon size={14} />
                                                            View Pass
                                                        </button>
                                                    </Tooltip>
                                                    <button
                                                        type="button"
                                                        onClick={() => handleDownload(b._id)}
                                                        className="px-3.5 py-1.5 border border-purple-600 dark:border-purple-500 text-purple-600 dark:text-purple-400 hover:bg-purple-50 dark:hover:bg-purple-950/40 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer"
                                                    >
                                                        <DownloadIcon size={14} />
                                                        PDF Ticket
                                                    </button>
                                                </>
                                            )}

                                            {/* Cancel Booking: only available if eligible, not expired, and permitted */}
                                            {canCancel && canCancelBooking && (
                                                <button
                                                    type="button"
                                                    onClick={() => setBookingToCancel(b)}
                                                    disabled={cancellingId === b._id}
                                                    className="px-3 py-1.5 border border-red-300 dark:border-red-700 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-lg text-xs font-medium transition cursor-pointer disabled:opacity-50"
                                                >
                                                    {cancellingId === b._id
                                                        ? "Cancelling..."
                                                        : "Cancel"}
                                                </button>
                                            )}

                                            {/* Event Details link */}
                                            {!isMissing && eventDetailUrl && (
                                                <Link
                                                    to={eventDetailUrl}
                                                    className="px-3 py-1.5 border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg text-xs font-medium transition"
                                                >
                                                    Event Info
                                                </Link>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                )}

                {/* Custom Confirmation Dialog for Booking Cancellation */}
                <ConfirmDialog
                    isOpen={Boolean(bookingToCancel)}
                    title="Cancel Booking?"
                    message="Are you sure you want to cancel this booking? Your ticket will be released back to the event inventory."
                    variant="danger"
                    confirmText="Cancel Booking"
                    cancelText="Keep Booking"
                    loading={cancellingId !== null}
                    onConfirm={handleConfirmCancel}
                    onCancel={() => {
                        if (!cancellingId) setBookingToCancel(null);
                    }}
                >
                    {bookingToCancel && (
                        <div className="bg-gray-50 dark:bg-gray-900/60 border border-gray-200 dark:border-gray-700 rounded-xl p-4 text-xs space-y-2.5">
                            <div className="flex justify-between items-start gap-2">
                                <span className="text-gray-500 dark:text-gray-400 font-medium">Event:</span>
                                <span className="font-semibold text-gray-900 dark:text-gray-100 text-right">
                                    {bookingToCancel.resolvedEvent?.title || bookingToCancel.event?.title || "Event Booking"}
                                </span>
                            </div>
                            <div className="flex justify-between items-center gap-2">
                                <span className="text-gray-500 dark:text-gray-400 font-medium">Ticket:</span>
                                <span className="text-gray-700 dark:text-gray-300">
                                    {bookingToCancel.ticket?.name || "Standard"} × {bookingToCancel.ticket?.quantity || 1}
                                </span>
                            </div>
                            <div className="flex justify-between items-center gap-2">
                                <span className="text-gray-500 dark:text-gray-400 font-medium">Amount:</span>
                                <span className="text-purple-600 dark:text-purple-400 font-bold">
                                    {bookingToCancel.amountPaid > 0
                                        ? formatMoney({
                                              amount: bookingToCancel.amountPaid,
                                              fromCurrency: bookingToCancel.currency || "INR",
                                              toCurrency: currency,
                                              locale: language,
                                          })
                                        : (t("events.free") || "Free")}
                                </span>
                            </div>
                            {bookingToCancel.amountPaid > 0 && (
                                <p className="pt-2 border-t border-gray-200 dark:border-gray-700 text-amber-700 dark:text-amber-400 font-medium">
                                    Note: A refund will be initiated to your original payment method.
                                </p>
                            )}
                        </div>
                    )}
                </ConfirmDialog>

                {/* Digital Admission Ticket Pass Modal */}
                <Modal
                    isOpen={Boolean(activePassBooking)}
                    onClose={() => setActivePassBooking(null)}
                    title="Official Admission Pass"
                    subtitle="Present this encrypted QR code at the event gate for verification."
                    maxWidth="max-w-4xl"
                >
                    {passLoading ? (
                        <div className="py-12 text-center text-sm text-gray-500 dark:text-gray-400">
                            Generating encrypted ticket pass...
                        </div>
                    ) : (
                        activePassBooking && (
                            <TicketPassCard
                                booking={activePassBooking}
                                onDownloadPdf={() => handleDownload(activePassBooking._id)}
                            />
                        )
                    )}
                </Modal>

                {/* Custom Feedback Toasts */}
                {cancelSuccess && (
                    <Toast
                        message={cancelSuccess}
                        type="success"
                        onClose={() => setCancelSuccess("")}
                    />
                )}
                {cancelError && (
                    <Toast
                        message={cancelError}
                        type="error"
                        onClose={() => setCancelError("")}
                    />
                )}
            </div>
        </main>
    );
}