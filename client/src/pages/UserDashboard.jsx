import { useState, useEffect, useMemo } from "react";
import { useDispatch, useSelector } from "react-redux";
import { Link } from "react-router-dom";
import {
    AttendeesIcon,
    MoneyIcon,
    ViewIcon,
    AnalyticsIcon,
    SettingsIcon,
    EventsIcon,
    DownloadIcon,
    BookmarkFillIcon,
    QrCodeIcon,
    TimeIcon,
    ChartIcon,
} from "../components/Icon";
import TicketPassCard from "../components/TicketPassCard";
import { Modal, Tooltip } from "../ui";
import { fetchMyBookings, downloadTicket } from "../store/booking/bookingSlice";
import { fetchUpcomingEvents } from "../store/events/eventsSlice";
import {
    fetchSavedEvents,
    toggleSavedEvent,
    fetchUserActivity,
} from "../store/user/userSlice";
import { usePageTitle } from "../hooks/usePageTitle";
import { hasPermission } from "../utils/permissions";
import { usePreferences } from "../hooks/usePreferences";
import { buildEventDetailUrl } from "../utils/routeUtils";
import { convertCurrency, formatMoney } from "../utils/currency";
import { formatEventSchedule } from "../utils/timezone";
import axios from "../api/axios";

export default function UserDashboard() {
    usePageTitle("Dashboard");
    const dispatch = useDispatch();
    const { user } = useSelector((state) => state.auth);
    const { bookings = [], loading } = useSelector((state) => state.booking);
    const { upcomingEvents = [], loading: eventsLoading } = useSelector((state) => state.events);
    const { savedEvents = [], activities = [] } = useSelector((state) => state.user || {});

    const { formatDate, formatDateTime, currency, language, timezone, dateFormat } = usePreferences();
    const canViewBookings = hasPermission(user, "bookings_view");
    const canApplyOrganizer = hasPermission(user, "organizers_apply");

    const [activePassBooking, setActivePassBooking] = useState(null);
    const [passLoading, setPassLoading] = useState(false);
    const [chartMetric, setChartMetric] = useState("spending"); // "spending" | "bookings"

    useEffect(() => {
        if (canViewBookings) {
            dispatch(fetchMyBookings());
        }
        dispatch(fetchUpcomingEvents({ limit: 5 }));
        if (user?._id && !user?.isScannerAccount) {
            dispatch(fetchSavedEvents());
            dispatch(fetchUserActivity());
        }
    }, [dispatch, canViewBookings, user?._id, user?.isScannerAccount]);

    const activeTickets = useMemo(
        () => bookings.filter((b) => b.status === "confirmed" && !b.isExpired),
        [bookings]
    );

    const safeActivities = useMemo(
        () => (Array.isArray(activities) ? activities.slice(0, 30) : []),
        [activities]
    );

    const stats = useMemo(() => {
        const total = bookings.length;
        const upcoming = activeTickets.length;
        const totalSpentConverted = bookings
            .filter((b) => b.status === "confirmed")
            .reduce((sum, b) => {
                const fromCurr = b.currency || b.resolvedEvent?.originalCurrency || b.resolvedEvent?.currency || "INR";
                const locked = b.resolvedEvent?.currencyRateMode === "fixed" ? b.resolvedEvent?.lockedExchangeRates : null;
                const conv = convertCurrency(b.amountPaid || 0, fromCurr, currency, locked);
                return sum + (conv !== null ? conv : (b.amountPaid || 0));
            }, 0);
        const cancelled = bookings.filter((b) => b.status === "cancelled").length;
        const savedCount = savedEvents.length;

        return { total, upcoming, totalSpentConverted, cancelled, savedCount };
    }, [bookings, activeTickets.length, savedEvents.length, currency]);

    // Monthly chart data across last 6 months
    const monthlySeries = useMemo(() => {
        const now = new Date();
        const buckets = [];
        for (let i = 5; i >= 0; i--) {
            const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
            const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
            const label = d.toLocaleString(language || "en-US", { month: "short" });
            buckets.push({ key, label, bookings: 0, spending: 0 });
        }

        const bucketMap = new Map(buckets.map((b) => [b.key, b]));
        for (const b of bookings) {
            const dt = new Date(b.createdAt);
            if (isNaN(dt.getTime())) continue;
            const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}`;
            const bucket = bucketMap.get(key);
            if (!bucket) continue;
            bucket.bookings += 1;
            if (b.status === "confirmed") {
                const fromCurr = b.currency || b.resolvedEvent?.originalCurrency || "INR";
                const conv = convertCurrency(b.amountPaid || 0, fromCurr, currency);
                bucket.spending += conv !== null ? conv : (b.amountPaid || 0);
            }
        }
        return buckets;
    }, [bookings, currency, language]);

    const chartMax = useMemo(() => {
        const vals = monthlySeries.map((m) => (chartMetric === "spending" ? m.spending : m.bookings));
        return Math.max(...vals, 1);
    }, [monthlySeries, chartMetric]);

    const statusBreakdown = useMemo(() => {
        const confirmedActive = activeTickets.length;
        const completed = bookings.filter((b) => b.status === "confirmed" && b.isExpired).length;
        const cancelled = bookings.filter((b) => b.status === "cancelled").length;
        const total = Math.max(1, confirmedActive + completed + cancelled);
        return [
            { label: "Active Passes", count: confirmedActive, pct: Math.round((confirmedActive / total) * 100), color: "bg-emerald-500" },
            { label: "Completed Events", count: completed, pct: Math.round((completed / total) * 100), color: "bg-blue-500" },
            { label: "Cancelled", count: cancelled, pct: Math.round((cancelled / total) * 100), color: "bg-rose-500" },
        ];
    }, [bookings, activeTickets.length]);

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

    return (
        <main className="py-8">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                {/* ================= HEADER ================= */}
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between mb-8 gap-4">
                    <div>
                        <h1 className="text-3xl font-bold text-gray-900 dark:text-gray-100">
                            Welcome back, {user?.profile?.firstName || "Guest"}!
                        </h1>
                        <p className="text-gray-600 dark:text-gray-400 mt-1">
                            Manage your active tickets, saved events, spending overview, and recent activity
                        </p>
                    </div>

                    <div className="flex items-center gap-4">
                        {/* Browse Events */}
                        <Link to="/events">
                            <button type="button" className="flex items-center gap-2 bg-linear-to-r from-purple-600 to-pink-600 text-white px-5 py-2.5 rounded-lg shadow-md hover:shadow-lg transition font-medium cursor-pointer">
                                <EventsIcon size={18} />
                                Browse Events
                            </button>
                        </Link>
                    </div>
                </div>

                {/* ================= STATS (5 KPI CARDS) ================= */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-5 mb-8">
                    <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl p-5 shadow-xs flex items-center">
                        <div className="w-11 h-11 bg-blue-100 dark:bg-blue-900/40 rounded-lg flex items-center justify-center mr-3.5 text-blue-600 dark:text-blue-400 shrink-0">
                            <QrCodeIcon size={22} />
                        </div>
                        <div>
                            <p className="text-xs text-gray-500 dark:text-gray-400 font-medium">Active Tickets</p>
                            <p className="text-2xl font-bold text-gray-900 dark:text-gray-100">{stats.upcoming}</p>
                        </div>
                    </div>

                    <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl p-5 shadow-xs flex items-center">
                        <div className="w-11 h-11 bg-pink-100 dark:bg-pink-900/40 rounded-lg flex items-center justify-center mr-3.5 text-pink-600 dark:text-pink-400 shrink-0">
                            <BookmarkFillIcon size={22} />
                        </div>
                        <div>
                            <p className="text-xs text-gray-500 dark:text-gray-400 font-medium">Saved Events</p>
                            <p className="text-2xl font-bold text-gray-900 dark:text-gray-100">{stats.savedCount}</p>
                        </div>
                    </div>

                    <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl p-5 shadow-xs flex items-center">
                        <div className="w-11 h-11 bg-green-100 dark:bg-green-900/40 rounded-lg flex items-center justify-center mr-3.5 text-green-600 dark:text-green-400 shrink-0">
                            <AttendeesIcon size={22} />
                        </div>
                        <div>
                            <p className="text-xs text-gray-500 dark:text-gray-400 font-medium">Total Bookings</p>
                            <p className="text-2xl font-bold text-gray-900 dark:text-gray-100">{stats.total}</p>
                        </div>
                    </div>

                    <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl p-5 shadow-xs flex items-center">
                        <div className="w-11 h-11 bg-purple-100 dark:bg-purple-900/40 rounded-lg flex items-center justify-center mr-3.5 text-purple-600 dark:text-purple-400 shrink-0">
                            <MoneyIcon size={22} />
                        </div>
                        <div className="min-w-0">
                            <p className="text-xs text-gray-500 dark:text-gray-400 font-medium">Total Spent</p>
                            <p className="text-xl font-bold text-gray-900 dark:text-gray-100 truncate">
                                {formatMoney({
                                    amount: stats.totalSpentConverted,
                                    fromCurrency: currency,
                                    toCurrency: currency,
                                    locale: language,
                                    allowZero: true,
                                })}
                            </p>
                        </div>
                    </div>

                    <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl p-5 shadow-xs flex items-center">
                        <div className="w-11 h-11 bg-red-100 dark:bg-red-900/40 rounded-lg flex items-center justify-center mr-3.5 text-red-600 dark:text-red-400 shrink-0">
                            <ViewIcon size={22} />
                        </div>
                        <div>
                            <p className="text-xs text-gray-500 dark:text-gray-400 font-medium">Cancelled</p>
                            <p className="text-2xl font-bold text-gray-900 dark:text-gray-100">{stats.cancelled}</p>
                        </div>
                    </div>
                </div>

                {/* ================= MAIN CONTENT ================= */}
                <div className="space-y-8">
                    {/* Row 1: Quick Actions & Profile */}
                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 items-stretch">
                        <div className="lg:col-span-2 flex flex-col">
                            {/* Quick Actions */}
                            <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl p-6 shadow-xs flex flex-col justify-between h-full">
                                <div>
                                    <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100 mb-4">
                                        Quick Actions
                                    </h2>

                                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                                        {canViewBookings && (
                                            <Link
                                                to="/mybookings"
                                                className="flex flex-col items-center p-4 bg-purple-50 dark:bg-purple-950/40 hover:bg-purple-100 dark:hover:bg-purple-900/40 rounded-xl transition text-purple-700 dark:text-purple-300"
                                            >
                                                <AttendeesIcon size={24} className="mb-2" />
                                                <span className="text-sm font-medium">My Bookings</span>
                                            </Link>
                                        )}

                                        <Link
                                            to="/events"
                                            className="flex flex-col items-center p-4 bg-blue-50 dark:bg-blue-950/40 hover:bg-blue-100 dark:hover:bg-blue-900/40 rounded-xl transition text-blue-700 dark:text-blue-300"
                                        >
                                            <EventsIcon size={24} className="mb-2" />
                                            <span className="text-sm font-medium">Browse Events</span>
                                        </Link>

                                        {canApplyOrganizer && (
                                            <Link
                                                to="/organizer-application"
                                                className="flex flex-col items-center p-4 bg-green-50 dark:bg-green-950/40 hover:bg-green-100 dark:hover:bg-green-900/40 rounded-xl transition text-green-700 dark:text-green-300"
                                            >
                                                <AnalyticsIcon size={24} className="mb-2" />
                                                <span className="text-sm font-medium">Become Organizer</span>
                                            </Link>
                                        )}

                                        <Link
                                            to="/settings"
                                            className="flex flex-col items-center p-4 bg-gray-50 dark:bg-gray-750 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-xl transition text-gray-700 dark:text-gray-300"
                                        >
                                            <SettingsIcon size={24} className="mb-2" />
                                            <span className="text-sm font-medium">Settings</span>
                                        </Link>
                                    </div>
                                </div>
                            </div>
                        </div>

                        <div className="lg:col-span-1 flex flex-col">
                            {/* Account Summary Card */}
                            <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl p-6 shadow-xs flex flex-col justify-between h-full">
                                <div>
                                    <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100 mb-4">
                                        My Profile
                                    </h3>
                                    <div className="flex items-center gap-3 mb-4">
                                        <div className="w-12 h-12 rounded-full bg-purple-100 dark:bg-purple-900/40 flex items-center justify-center font-bold text-purple-700 dark:text-purple-300 text-lg">
                                            {user?.profile?.firstName?.charAt(0) || "U"}
                                        </div>
                                        <div>
                                            <p className="font-semibold text-gray-900 dark:text-gray-100">
                                                {user?.profile?.firstName} {user?.profile?.lastName}
                                            </p>
                                            <p className="text-xs text-gray-500 dark:text-gray-400">{user?.email}</p>
                                        </div>
                                    </div>
                                    <div className="text-xs text-gray-500 dark:text-gray-400 space-y-1">
                                        <p>Role: <span className="font-medium capitalize text-gray-800 dark:text-gray-200">{user?.role}</span></p>
                                        <p>Member Since: {user?.createdAt ? formatDate(user.createdAt) : "Active Member"}</p>
                                    </div>
                                </div>
                                <div className="mt-4 pt-2">
                                    <Link
                                        to="/settings"
                                        className="block text-center py-2 px-4 border border-purple-600 dark:border-purple-500 rounded-lg text-xs font-medium text-purple-600 dark:text-purple-400 hover:bg-purple-50 dark:hover:bg-purple-950/40 transition"
                                    >
                                        Edit Profile
                                    </Link>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Row 2: Active Tickets Card & Charts */}
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
                        {/* Active Tickets Card */}
                        <div className="lg:col-span-5 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl shadow-xs overflow-hidden flex flex-col">
                            <div className="p-6 border-b border-gray-200 dark:border-gray-700 flex items-center justify-between">
                                <div className="flex items-center gap-2">
                                    <QrCodeIcon size={20} className="text-purple-600 dark:text-purple-400" />
                                    <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100">
                                        Active Tickets ({activeTickets.length})
                                    </h2>
                                </div>
                                <Link
                                    to="/mybookings/status/confirmed"
                                    className="text-xs text-purple-600 dark:text-purple-400 hover:underline font-medium"
                                >
                                    Manage All
                                </Link>
                            </div>
                            <div className="p-5 space-y-3 flex-1">
                                {activeTickets.length === 0 ? (
                                    <div className="py-10 text-center text-sm text-gray-500 dark:text-gray-400">
                                        No active upcoming tickets right now.
                                    </div>
                                ) : (
                                    activeTickets.slice(0, 4).map((b) => {
                                        const ev = b.resolvedEvent || b.event || {};
                                        const sched = formatEventSchedule(ev, timezone, language, false, dateFormat);
                                        return (
                                            <div
                                                key={b._id}
                                                className="p-4 rounded-xl border border-purple-100 dark:border-purple-900/50 bg-purple-50/40 dark:bg-purple-950/20 flex flex-col gap-2.5"
                                            >
                                                <div className="flex items-start justify-between gap-2">
                                                    <div>
                                                        <h3 className="font-semibold text-sm text-gray-900 dark:text-gray-100">
                                                            {ev.title || "Upcoming Event"}
                                                        </h3>
                                                        <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                                                            {sched.dateStr} • {b.ticket?.name || "Standard"} × {b.ticket?.quantity || 1}
                                                        </p>
                                                    </div>
                                                    {b.ticketCode && (
                                                        <span className="font-mono text-[11px] font-bold px-2 py-0.5 rounded bg-white dark:bg-gray-800 border border-purple-200 dark:border-purple-800 text-purple-700 dark:text-purple-300">
                                                            {b.ticketCode}
                                                        </span>
                                                    )}
                                                </div>
                                                <div className="flex items-center gap-2">
                                                    <button
                                                        type="button"
                                                        onClick={() => handleViewPass(b)}
                                                        className="px-3 py-1.5 rounded-lg bg-purple-600 hover:bg-purple-700 text-white text-xs font-semibold flex items-center gap-1 cursor-pointer transition"
                                                    >
                                                        <QrCodeIcon size={13} />
                                                        View Pass
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => handleDownload(b._id)}
                                                        className="px-3 py-1.5 rounded-lg border border-purple-300 dark:border-purple-700 text-purple-700 dark:text-purple-300 text-xs font-semibold hover:bg-purple-50 dark:hover:bg-purple-950/40 flex items-center gap-1 cursor-pointer transition"
                                                    >
                                                        <DownloadIcon size={13} />
                                                        PDF
                                                    </button>
                                                </div>
                                            </div>
                                        );
                                    })
                                )}
                            </div>
                        </div>

                        {/* Interactive Charts & Graphs */}
                        <div className="lg:col-span-7 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl shadow-xs p-6 flex flex-col justify-between space-y-6">
                            <div className="flex flex-wrap items-center justify-between gap-3">
                                <div className="flex items-center gap-2">
                                    <ChartIcon size={20} className="text-purple-600 dark:text-purple-400" />
                                    <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100">
                                        6-Month Activity &amp; Spending Overview
                                    </h2>
                                </div>
                                <div className="flex items-center gap-1 bg-gray-100 dark:bg-gray-900 p-1 rounded-lg">
                                    <button
                                        type="button"
                                        onClick={() => setChartMetric("spending")}
                                        className={`px-3 py-1 rounded-md text-xs font-semibold cursor-pointer transition ${
                                            chartMetric === "spending"
                                                ? "bg-white dark:bg-gray-800 text-purple-600 dark:text-purple-400 shadow-2xs"
                                                : "text-gray-600 dark:text-gray-400"
                                        }`}
                                    >
                                        Spending ({currency})
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setChartMetric("bookings")}
                                        className={`px-3 py-1 rounded-md text-xs font-semibold cursor-pointer transition ${
                                            chartMetric === "bookings"
                                                ? "bg-white dark:bg-gray-800 text-purple-600 dark:text-purple-400 shadow-2xs"
                                                : "text-gray-600 dark:text-gray-400"
                                        }`}
                                    >
                                        Bookings
                                    </button>
                                </div>
                            </div>

                            {/* Bar Chart */}
                            <div className="h-44 flex items-end justify-between gap-3 pt-4 border-b border-gray-200 dark:border-gray-700 pb-2">
                                {monthlySeries.map((m) => {
                                    const rawVal = chartMetric === "spending" ? m.spending : m.bookings;
                                    const heightPct = Math.max(6, Math.round((rawVal / chartMax) * 100));
                                    const displayVal =
                                        chartMetric === "spending"
                                            ? formatMoney({
                                                  amount: rawVal,
                                                  fromCurrency: currency,
                                                  toCurrency: currency,
                                                  locale: language,
                                                  allowZero: true,
                                                  compact: true,
                                              })
                                            : `${rawVal} booking${rawVal === 1 ? "" : "s"}`;

                                    return (
                                        <Tooltip key={m.key} content={`${m.label}: ${displayVal}`} placement="top">
                                            <div className="flex-1 flex flex-col items-center justify-end h-full group cursor-pointer">
                                                <div className="w-full max-w-[44px] flex items-end justify-center h-32">
                                                    <div
                                                        style={{ height: `${rawVal === 0 ? 4 : heightPct}%` }}
                                                        className={`w-full rounded-t-lg transition-all duration-300 ${
                                                            rawVal > 0
                                                                ? "bg-linear-to-t from-purple-600 to-pink-500 group-hover:opacity-90"
                                                                : "bg-gray-200 dark:bg-gray-700"
                                                        }`}
                                                    />
                                                </div>
                                                <span className="mt-2 text-xs font-medium text-gray-500 dark:text-gray-400">
                                                    {m.label}
                                                </span>
                                            </div>
                                        </Tooltip>
                                    );
                                })}
                            </div>

                            {/* Booking Status Breakdown */}
                            <div className="space-y-2.5">
                                <p className="text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                                    Ticket Lifecycle Breakdown
                                </p>
                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                    {statusBreakdown.map((item) => (
                                        <div key={item.label} className="p-3 rounded-lg bg-gray-50 dark:bg-gray-900/50 border border-gray-200 dark:border-gray-700">
                                            <div className="flex items-center justify-between text-xs mb-1.5">
                                                <span className="font-medium text-gray-700 dark:text-gray-300">{item.label}</span>
                                                <span className="font-bold text-gray-900 dark:text-gray-100">{item.count}</span>
                                            </div>
                                            <div className="w-full h-1.5 rounded-full bg-gray-200 dark:bg-gray-700 overflow-hidden">
                                                <div className={`h-full rounded-full ${item.color}`} style={{ width: `${item.pct}%` }} />
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Row 3: Saved Events & Recent Activities Feed */}
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-stretch">
                        {/* Saved Events */}
                        <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl shadow-xs overflow-hidden flex flex-col">
                            <div className="p-6 border-b border-gray-200 dark:border-gray-700 flex items-center justify-between">
                                <div className="flex items-center gap-2">
                                    <BookmarkFillIcon size={18} className="text-pink-600 dark:text-pink-400" />
                                    <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100">
                                        Saved Events ({savedEvents.length})
                                    </h2>
                                </div>
                                <Link
                                    to="/events"
                                    className="text-sm text-purple-600 dark:text-purple-400 hover:underline font-medium"
                                >
                                    Discover More
                                </Link>
                            </div>
                            <div className="flex-1">
                                {savedEvents.length === 0 ? (
                                    <div className="p-8 text-center text-sm text-gray-500 dark:text-gray-400">
                                        No saved events yet. Bookmark events while browsing to track them here!
                                    </div>
                                ) : (
                                    <div className="divide-y divide-gray-100 dark:divide-gray-700">
                                        {savedEvents.slice(0, 5).map((ev) => {
                                            const minPrice = ev.tickets?.length
                                                ? Math.min(...ev.tickets.map((t) => t.price || 0))
                                                : 0;
                                            const evCurr = ev.originalCurrency || ev.currency || "INR";
                                            return (
                                                <div key={ev._id} className="p-4 flex items-center justify-between gap-4 hover:bg-gray-50 dark:hover:bg-gray-750/50 transition">
                                                    <div className="min-w-0">
                                                        <Link
                                                            to={buildEventDetailUrl(ev)}
                                                            className="font-semibold text-sm text-gray-900 dark:text-gray-100 hover:text-purple-600 truncate block"
                                                        >
                                                            {ev.title}
                                                        </Link>
                                                        <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                                                            {formatDate(ev.date)} •{" "}
                                                            {minPrice === 0
                                                                ? "Free"
                                                                : formatMoney({
                                                                      amount: minPrice,
                                                                      fromCurrency: evCurr,
                                                                      toCurrency: currency,
                                                                      locale: language,
                                                                      lockedRates: ev.currencyRateMode === "fixed" ? ev.lockedExchangeRates : null,
                                                                  })}
                                                        </p>
                                                    </div>
                                                    <div className="flex items-center gap-2 shrink-0">
                                                        <Link
                                                            to={buildEventDetailUrl(ev)}
                                                            className="px-3 py-1.5 rounded-lg border border-purple-500 text-purple-600 dark:text-purple-400 text-xs font-medium hover:bg-purple-50 dark:hover:bg-purple-950/40"
                                                        >
                                                            View
                                                        </Link>
                                                        <button
                                                            type="button"
                                                            onClick={() => dispatch(toggleSavedEvent(ev._id))}
                                                            className="px-2.5 py-1.5 rounded-lg border border-gray-300 dark:border-gray-600 text-gray-500 hover:text-red-600 text-xs cursor-pointer"
                                                        >
                                                            Remove
                                                        </button>
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                )}
                            </div>
                        </div>

                        {/* Recent Activities Feed */}
                        <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl shadow-xs overflow-hidden flex flex-col">
                            <div className="p-6 border-b border-gray-200 dark:border-gray-700 flex flex-wrap items-center justify-between gap-2">
                                <div>
                                    <div className="flex items-center gap-2">
                                        <TimeIcon size={18} className="text-purple-600 dark:text-purple-400" />
                                        <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100">
                                            Recent Activity
                                        </h2>
                                    </div>
                                    <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                                        Remembered for the last 30 days (up to 30 recent items)
                                    </p>
                                </div>
                                <span className="text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800/60">
                                    Last 30 days • Max 30
                                </span>
                            </div>
                            <div className="flex-1">
                                {safeActivities.length === 0 ? (
                                    <div className="p-8 text-center text-sm text-gray-500 dark:text-gray-400">
                                        No activity recorded in the last 30 days. Your bookings, check-ins, and saved events will appear here (up to 30 recent items).
                                    </div>
                                ) : (
                                    <div className="divide-y divide-gray-100 dark:divide-gray-700 max-h-96 overflow-y-auto">
                                        {safeActivities.map((act, idx) => (
                                            <div key={act?.id || `activity-${idx}`} className="p-4 flex items-start gap-3 hover:bg-gray-50 dark:hover:bg-gray-750/50 transition">
                                                <span className="mt-1 w-2.5 h-2.5 rounded-full bg-purple-600 shrink-0" />
                                                <div className="min-w-0 flex-1">
                                                    <div className="flex items-center justify-between gap-2">
                                                        <p className="text-sm font-semibold text-gray-900 dark:text-gray-100 truncate">
                                                            {act?.title || "Activity"}
                                                        </p>
                                                        {act?.timestamp && (
                                                            <span className="text-[11px] text-gray-400 shrink-0">
                                                                {formatDateTime(act.timestamp)}
                                                            </span>
                                                        )}
                                                    </div>
                                                    {act?.description && (
                                                        <p className="text-xs text-gray-600 dark:text-gray-400 mt-0.5">
                                                            {act.description}
                                                        </p>
                                                    )}
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>

                    {/* Row 4: Recent Bookings & Upcoming Events */}
                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 items-stretch">
                        <div className="lg:col-span-2 flex flex-col">
                            {/* Recent Bookings */}
                            <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl shadow-xs overflow-hidden flex flex-col h-full">
                                <div className="p-6 border-b border-gray-200 dark:border-gray-700 flex items-center justify-between">
                                    <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100">
                                        Recent Bookings
                                    </h2>
                                    <Link
                                        to="/mybookings"
                                        className="text-sm text-purple-600 dark:text-purple-400 hover:text-purple-800 dark:hover:text-purple-300 font-medium"
                                    >
                                        View All
                                    </Link>
                                </div>

                                <div className="flex-1 flex flex-col justify-start">
                                    {loading ? (
                                        <p className="p-8 text-center text-gray-500 dark:text-gray-400">Loading bookings...</p>
                                    ) : bookings.length === 0 ? (
                                        <div className="p-8 text-center text-gray-500 dark:text-gray-400 my-auto">
                                            You have not booked any events yet.
                                            <div className="mt-3">
                                                <Link
                                                    to="/events"
                                                    className="text-sm text-purple-600 dark:text-purple-400 font-medium hover:underline"
                                                >
                                                    Explore events now →
                                                </Link>
                                            </div>
                                        </div>
                                    ) : (
                                        <div className="divide-y divide-gray-100 dark:divide-gray-700 flex-1">
                                            {bookings.slice(0, 5).map((b) => {
                                                const ev = b.resolvedEvent || b.event || {};
                                                const bCurr = b.currency || ev.originalCurrency || ev.currency || "INR";
                                                return (
                                                    <div
                                                        key={b._id}
                                                        className="p-5 hover:bg-gray-50 dark:hover:bg-gray-750/50 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 transition"
                                                    >
                                                        <div>
                                                            <h3 className="font-semibold text-gray-900 dark:text-gray-100 text-base">
                                                                {ev.title || "Event Booking"}
                                                            </h3>
                                                            <div className="flex items-center gap-3 mt-1 text-xs text-gray-500 dark:text-gray-400">
                                                                <span>{b.ticket?.name} × {b.ticket?.quantity}</span>
                                                                <span>•</span>
                                                                <span>{formatDate(b.createdAt)}</span>
                                                                <span>•</span>
                                                                <span
                                                                    className={`px-2 py-0.5 rounded-full capitalize font-medium ${
                                                                        b.status === "confirmed"
                                                                            ? "bg-green-100 dark:bg-green-900/40 text-green-700 dark:text-green-300"
                                                                            : b.status === "cancelled"
                                                                            ? "bg-red-100 dark:bg-red-900/40 text-red-700 dark:text-red-300"
                                                                            : "bg-yellow-100 dark:bg-yellow-900/40 text-yellow-700 dark:text-yellow-300"
                                                                    }`}
                                                                >
                                                                    {b.status}
                                                                </span>
                                                            </div>
                                                        </div>

                                                        <div className="flex items-center gap-3">
                                                            <span className="font-bold text-gray-900 dark:text-gray-100 text-sm">
                                                                {b.amountPaid > 0
                                                                    ? formatMoney({
                                                                          amount: b.amountPaid,
                                                                          fromCurrency: bCurr,
                                                                          toCurrency: currency,
                                                                          locale: language,
                                                                          lockedRates: ev.currencyRateMode === "fixed" ? ev.lockedExchangeRates : null,
                                                                      })
                                                                    : "Free"}
                                                            </span>
                                                            {b.status === "confirmed" && (
                                                                <button
                                                                    onClick={() => handleDownload(b._id)}
                                                                    className="px-3 py-1.5 border border-purple-600 dark:border-purple-500 text-purple-600 dark:text-purple-400 rounded-lg text-xs font-medium hover:bg-purple-50 dark:hover:bg-purple-950/40 flex items-center gap-1 cursor-pointer transition"
                                                                >
                                                                    <DownloadIcon size={14} />
                                                                    Ticket
                                                                </button>
                                                            )}
                                                            {b.event && (
                                                                <Link
                                                                    to={buildEventDetailUrl(ev)}
                                                                    className="px-3 py-1.5 border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-300 rounded-lg text-xs font-medium hover:bg-gray-50 dark:hover:bg-gray-700 transition"
                                                                >
                                                                    Details
                                                                </Link>
                                                            )}
                                                        </div>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    )}
                                </div>
                            </div>
                        </div>

                        <div className="lg:col-span-1 flex flex-col">
                            {/* Upcoming Events */}
                            <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl shadow-xs overflow-hidden flex flex-col h-full">
                                <div className="p-6 border-b border-gray-200 dark:border-gray-700 flex items-center justify-between">
                                    <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100">
                                        Upcoming Events
                                    </h2>
                                    <Link
                                        to="/events"
                                        className="text-sm text-purple-600 dark:text-purple-400 hover:text-purple-800 dark:hover:text-purple-300 font-medium"
                                    >
                                        Explore All
                                    </Link>
                                </div>

                                <div className="flex-1 flex flex-col justify-start">
                                    {eventsLoading ? (
                                        <p className="p-8 text-center text-gray-500 dark:text-gray-400">Loading events...</p>
                                    ) : upcomingEvents.length === 0 ? (
                                        <div className="p-8 text-center text-gray-500 dark:text-gray-400 my-auto">
                                            No upcoming events scheduled right now.
                                            <div className="mt-3">
                                                <Link
                                                    to="/events"
                                                    className="text-sm text-purple-600 dark:text-purple-400 font-medium hover:underline"
                                                >
                                                    Browse all events →
                                                </Link>
                                            </div>
                                        </div>
                                    ) : (
                                        <div className="divide-y divide-gray-100 dark:divide-gray-700 flex-1">
                                            {upcomingEvents.slice(0, 5).map((e) => (
                                                <div
                                                    key={e._id}
                                                    className="p-5 hover:bg-gray-50 dark:hover:bg-gray-750/50 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 transition"
                                                >
                                                    <div>
                                                        <h3 className="font-semibold text-gray-900 dark:text-gray-100 text-base">
                                                            {e.title}
                                                        </h3>
                                                        <div className="flex items-center gap-3 mt-1 text-xs text-gray-500 dark:text-gray-400">
                                                            <span>{formatDate(e.date)}</span>
                                                            {e.categories?.[0]?.name && (
                                                                <>
                                                                    <span>•</span>
                                                                    <span className="capitalize">{e.categories[0].name}</span>
                                                                </>
                                                            )}
                                                            {e.location?.city && (
                                                                <>
                                                                    <span>•</span>
                                                                    <span>{e.location.city}</span>
                                                                </>
                                                            )}
                                                        </div>
                                                    </div>

                                                    <div className="flex items-center gap-3">
                                                        <Link
                                                            to={buildEventDetailUrl(e)}
                                                            className="px-3 py-1.5 border border-purple-600 dark:border-purple-500 text-purple-600 dark:text-purple-400 rounded-lg text-xs font-medium hover:bg-purple-50 dark:hover:bg-purple-950/40 transition"
                                                        >
                                                            Details
                                                        </Link>
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            {/* Ticket Pass Modal */}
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
        </main>
    );
}
